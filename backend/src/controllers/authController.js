const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const prisma = require('../config/db');
const {
  generateToken,
  generateRefreshToken,
  parseCookies,
  setRefreshTokenCookie,
  clearRefreshTokenCookie,
  JWT_SECRET,
  JWT_EXPIRES_IN,
  REFRESH_TOKEN_TTL_DAYS,
  REFRESH_COOKIE_NAME,
} = require('../middleware/auth');
const { sha256 } = require('../utils/cryptoUtil');
const { logger } = require('../utils/logger');
const { isProtectedDemoEmail } = require('../utils/demoGuard');
const { sendPasswordResetEmail } = require('../services/emailService');

const MAX_FAILED_LOGINS = parseInt(process.env.MAX_FAILED_LOGINS || '5', 10);
const LOCKOUT_MINUTES = parseInt(process.env.LOCKOUT_MINUTES || '15', 10);

const loginSchema = z.object({
  email: z.string().email('Invalid email address format'),
  password: z.string().min(1, 'Password is required'),
});

const forgotPasswordSchema = z.object({
  email: z.string().email('Invalid email address format'),
});

const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Reset token is required'),
  newPassword: z.string().min(6, 'New password must have at least 6 characters'),
});

async function issueSessionTokens(user, req, res) {
  const accessToken = generateToken(user);
  const rawRefreshToken = generateRefreshToken();
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

  await prisma.refreshToken.create({
    data: {
      tokenHash: sha256(rawRefreshToken),
      userId: user.id,
      expiresAt,
      userAgent: (req.headers['user-agent'] || '').slice(0, 255),
      ipAddress: req.ip || null,
    },
  });

  setRefreshTokenCookie(res, rawRefreshToken);
  return { accessToken, rawRefreshToken, expiresAt };
}

async function login(req, res, next) {
  try {
    const parseResult = loginSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: 'Validation Error',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const { email, password } = parseResult.data;

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (!user.isActive) {
      return res.status(403).json({ error: 'Account is deactivated. Contact Admin.' });
    }

    // Account Lockout Check
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const minutesLeft = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
      return res.status(423).json({
        error: `Account temporarily locked due to multiple failed login attempts. Try again in ${minutesLeft} minute(s).`,
        lockedUntil: user.lockedUntil,
      });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      // Do not lock out shared public demo accounts on visitor typos
      if (isProtectedDemoEmail(user.email)) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }

      const nextAttempts = (user.failedLoginAttempts || 0) + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_LOGINS;
      const lockUntil = shouldLock ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000) : null;

      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: shouldLock ? 0 : nextAttempts,
          lockedUntil: lockUntil,
        },
      });

      if (shouldLock) {
        await prisma.activityLog.create({
          data: {
            userId: user.id,
            action: 'ACCOUNT_LOCKED',
            entityType: 'USER',
            entityId: user.id,
            details: `Account locked for ${LOCKOUT_MINUTES} minutes after ${MAX_FAILED_LOGINS} failed login attempts`,
          },
        }).catch(() => {});

        return res.status(423).json({
          error: `Too many failed login attempts (${MAX_FAILED_LOGINS}). Account locked for ${LOCKOUT_MINUTES} minutes.`,
          lockedUntil: lockUntil,
        });
      }

      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Reset lockout counters on successful login
    if (user.failedLoginAttempts > 0 || user.lockedUntil) {
      await prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    }

    const { accessToken } = await issueSessionTokens(user, req, res);

    // Auto log login activity
    try {
      await prisma.activityLog.create({
        data: {
          userId: user.id,
          action: 'LOGIN',
          entityType: 'USER',
          entityId: user.id,
          details: `User ${user.email} logged in successfully`,
        },
      });
    } catch (logErr) {
      logger.warn('Could not log login activity', { error: logErr.message });
    }

    return res.json({
      message: 'Login successful',
      token: accessToken,
      expiresIn: JWT_EXPIRES_IN,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function refreshSession(req, res, next) {
  try {
    const cookies = parseCookies(req);
    const rawToken = cookies[REFRESH_COOKIE_NAME] || req.body?.refreshToken;

    if (!rawToken) {
      return res.status(401).json({ error: 'Unauthorized: Refresh token missing' });
    }

    const tokenHash = sha256(rawToken);
    const storedToken = await prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: { id: true, name: true, email: true, role: true, isActive: true },
        },
      },
    });

    if (!storedToken || storedToken.revokedAt || storedToken.expiresAt < new Date()) {
      clearRefreshTokenCookie(res);
      return res.status(401).json({ error: 'Unauthorized: Invalid or expired refresh token' });
    }

    if (!storedToken.user || !storedToken.user.isActive) {
      clearRefreshTokenCookie(res);
      return res.status(403).json({ error: 'Forbidden: Account has been deactivated' });
    }

    // Token Rotation: revoke current refresh token and issue a fresh pair
    await prisma.refreshToken.update({
      where: { id: storedToken.id },
      data: { revokedAt: new Date() },
    });

    const { accessToken } = await issueSessionTokens(storedToken.user, req, res);

    return res.json({
      message: 'Session refreshed successfully',
      token: accessToken,
      expiresIn: JWT_EXPIRES_IN,
      user: storedToken.user,
    });
  } catch (err) {
    next(err);
  }
}

async function forgotPassword(req, res, next) {
  try {
    const parseResult = forgotPasswordSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: 'Validation Error',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const { email } = parseResult.data;
    if (isProtectedDemoEmail(email)) {
      return res.status(403).json({
        error: 'Password reset is disabled for the public demo account.',
      });
    }

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (!user) {
      return res.json({
        message: 'If an account exists with this email, password reset instructions have been dispatched to your inbox.',
      });
    }

    if (!user.isActive) {
      return res.status(403).json({ error: 'This account has been deactivated. Contact Admin.' });
    }

    const resetToken = jwt.sign(
      { userId: user.id, email: user.email, purpose: 'PASSWORD_RESET' },
      JWT_SECRET,
      { expiresIn: '1h' }
    );

    const clientBaseUrl = process.env.CLIENT_URL || 'http://localhost:5173';
    const resetUrl = `${clientBaseUrl}?resetToken=${resetToken}&email=${encodeURIComponent(user.email)}`;

    await sendPasswordResetEmail(user.email, user.name, resetUrl, resetToken);

    await prisma.activityLog.create({
      data: {
        userId: user.id,
        action: 'PASSWORD_RESET_REQUEST',
        entityType: 'USER',
        entityId: user.id,
        details: `Password reset link dispatched to ${user.email}`,
      },
    });

    return res.json({
      message: `Password reset link has been dispatched to your email address (${user.email}). Please check your email inbox and click the link to reset your password.`,
      email: user.email,
      ...(process.env.NODE_ENV === 'test' ? { token: resetToken } : {}),
    });
  } catch (err) {
    next(err);
  }
}

async function resetPassword(req, res, next) {
  try {
    const parseResult = resetPasswordSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: 'Validation Error',
        details: parseResult.error.flatten().fieldErrors,
      });
    }

    const { token, newPassword } = parseResult.data;

    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (tokenErr) {
      return res.status(400).json({ error: 'Invalid or expired password reset link' });
    }

    if (decoded.purpose !== 'PASSWORD_RESET' || !decoded.userId) {
      return res.status(400).json({ error: 'Invalid reset token' });
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
    });

    if (!user) {
      return res.status(404).json({ error: 'User account no longer exists' });
    }

    if (isProtectedDemoEmail(user.email)) {
      return res.status(403).json({
        error: 'Password reset is disabled for the public demo account.',
      });
    }

    const newPasswordHash = await bcrypt.hash(newPassword, 10);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: newPasswordHash,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    // Revoke all existing refresh tokens on password reset for security
    await prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await prisma.activityLog.create({
      data: {
        userId: user.id,
        action: 'PASSWORD_RESET_SUCCESS',
        entityType: 'USER',
        entityId: user.id,
        details: `Password successfully updated for ${user.email}`,
      },
    });

    return res.json({
      message: 'Password has been successfully updated. You can now login with your new credentials.',
    });
  } catch (err) {
    next(err);
  }
}

async function logout(req, res, next) {
  try {
    const cookies = parseCookies(req);
    const rawToken = cookies[REFRESH_COOKIE_NAME] || req.body?.refreshToken;

    if (rawToken) {
      await prisma.refreshToken.updateMany({
        where: { tokenHash: sha256(rawToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    clearRefreshTokenCookie(res);
    return res.json({ message: 'Logout successful' });
  } catch (err) {
    next(err);
  }
}

async function getMe(req, res) {
  return res.json({ user: req.user });
}

module.exports = {
  login,
  refreshSession,
  forgotPassword,
  resetPassword,
  logout,
  getMe,
};
