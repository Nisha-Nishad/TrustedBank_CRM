const request = require('supertest');
const app = require('../app');
const prisma = require('../config/db');

describe('Module 1: Authentication & Role-Based Access Control', () => {
  let adminToken;
  let managerToken;
  let repToken;
  let createdUserId;

  beforeAll(async () => {
    const bcrypt = require('bcryptjs');
    const defaultHash = await bcrypt.hash('Password@123', 10);
    await prisma.user.updateMany({
      where: { email: 'admin@trustbank.in' },
      data: { passwordHash: defaultHash, isActive: true },
    });

    // Ensure demo users exist
    const adminRes = await request(app).post('/auth/login').send({
      email: 'admin@trustbank.in',
      password: 'Password@123',
    });
    adminToken = adminRes.body.token;

    const managerRes = await request(app).post('/auth/login').send({
      email: 'manager@trustbank.in',
      password: 'Password@123',
    });
    managerToken = managerRes.body.token;

    const repRes = await request(app).post('/auth/login').send({
      email: 'rep1@trustbank.in',
      password: 'Password@123',
    });
    repToken = repRes.body.token;
  });

  afterAll(async () => {
    if (createdUserId) {
      await prisma.activityLog.deleteMany({ where: { entityId: createdUserId } });
      await prisma.user.deleteMany({ where: { id: createdUserId } });
    }
    await prisma.$disconnect();
  });

  describe('POST /auth/login', () => {
    it('Happy path: Admin logs in successfully', async () => {
      const res = await request(app).post('/auth/login').send({
        email: 'admin@trustbank.in',
        password: 'Password@123',
      });
      expect(res.statusCode).toBe(200);
      expect(res.body.token).toBeDefined();
      expect(res.body.user.role).toBe('ADMIN');
      expect(res.body.user.email).toBe('admin@trustbank.in');
    });

    it('Happy path: Manager logs in successfully', async () => {
      const res = await request(app).post('/auth/login').send({
        email: 'manager@trustbank.in',
        password: 'Password@123',
      });
      expect(res.statusCode).toBe(200);
      expect(res.body.token).toBeDefined();
      expect(res.body.user.role).toBe('MANAGER');
    });

    it('Happy path: Sales Rep logs in successfully', async () => {
      const res = await request(app).post('/auth/login').send({
        email: 'rep1@trustbank.in',
        password: 'Password@123',
      });
      expect(res.statusCode).toBe(200);
      expect(res.body.token).toBeDefined();
      expect(res.body.user.role).toBe('SALES_REP');
    });

    it('Validation error: missing email & password returns 400', async () => {
      const res = await request(app).post('/auth/login').send({});
      expect(res.statusCode).toBe(400);
      expect(res.body.error).toBe('Validation Error');
      expect(res.body.details).toHaveProperty('email');
    });

    it('Unauthorized: wrong password returns 401', async () => {
      const res = await request(app).post('/auth/login').send({
        email: 'admin@trustbank.in',
        password: 'WrongPassword!',
      });
      expect(res.statusCode).toBe(401);
      expect(res.body.error).toBe('Invalid email or password');
    });

    it('Unauthorized: non-existent email returns 401', async () => {
      const res = await request(app).post('/auth/login').send({
        email: 'ghost@trustbank.in',
        password: 'Password@123',
      });
      expect(res.statusCode).toBe(401);
      expect(res.body.error).toBe('Invalid email or password');
    });
  });

  describe('GET /auth/me', () => {
    it('Happy path: Returns authenticated user profile', async () => {
      const res = await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.statusCode).toBe(200);
      expect(res.body.user.role).toBe('ADMIN');
      expect(res.body.user.email).toBe('admin@trustbank.in');
    });

    it('Unauthorized: Request without token returns 401', async () => {
      const res = await request(app).get('/auth/me');
      expect(res.statusCode).toBe(401);
      expect(res.body.error).toContain('Unauthorized');
    });

    it('Unauthorized: Request with corrupted token returns 401', async () => {
      const res = await request(app)
        .get('/auth/me')
        .set('Authorization', 'Bearer invalid_garbage_token');
      expect(res.statusCode).toBe(401);
    });
  });

  describe('User Management (Admin & Manager Role Guards)', () => {
    let managerCreatedUserId;

    it('Forbidden: Sales Rep cannot list users (403)', async () => {
      const res = await request(app)
        .get('/users')
        .set('Authorization', `Bearer ${repToken}`);
      expect(res.statusCode).toBe(403);
      expect(res.body.error).toContain('Forbidden');
    });

    it('Happy path: Manager can list users (200)', async () => {
      const res = await request(app)
        .get('/users')
        .set('Authorization', `Bearer ${managerToken}`);
      expect(res.statusCode).toBe(200);
      expect(Array.isArray(res.body.users)).toBe(true);
    });

    it('Happy path: Manager can create a Sales Rep and disable them, but cannot delete (403)', async () => {
      await prisma.user.deleteMany({ where: { email: 'mgr.created.rm@trustbank.in' } });
      const createRes = await request(app)
        .post('/users')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          name: 'Manager Created RM',
          email: 'mgr.created.rm@trustbank.in',
          password: 'Password@123',
          role: 'SALES_REP',
        });
      expect(createRes.statusCode).toBe(201);
      managerCreatedUserId = createRes.body.user.id;

      // Manager can disable user
      const disableRes = await request(app)
        .put(`/users/${managerCreatedUserId}`)
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ isActive: false });
      expect(disableRes.statusCode).toBe(200);
      expect(disableRes.body.user.isActive).toBe(false);

      // Manager cannot delete user (Admin only)
      const deleteRes = await request(app)
        .delete(`/users/${managerCreatedUserId}`)
        .set('Authorization', `Bearer ${managerToken}`);
      expect(deleteRes.statusCode).toBe(403);

      // Manager cannot create Admin account
      const adminCreateRes = await request(app)
        .post('/users')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          name: 'Sneaky Admin',
          email: 'sneaky.admin@trustbank.in',
          password: 'Password@123',
          role: 'ADMIN',
        });
      expect(adminCreateRes.statusCode).toBe(403);
    });

    it('Happy path: Admin can list all users (200)', async () => {
      const res = await request(app)
        .get('/users')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.statusCode).toBe(200);
      expect(Array.isArray(res.body.users)).toBe(true);
      expect(res.body.users.length).toBeGreaterThanOrEqual(4);
    });

    it('Happy path: Admin can create a new user (201)', async () => {
      const res = await request(app)
        .post('/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Sunil Gavaskar',
          email: 'sunil.g@trustbank.in',
          password: 'Password@123',
          role: 'SALES_REP',
        });
      expect(res.statusCode).toBe(201);
      expect(res.body.user.email).toBe('sunil.g@trustbank.in');
      expect(res.body.user.role).toBe('SALES_REP');
      createdUserId = res.body.user.id;
    });

    it('Validation error: invalid role returns 400', async () => {
      const res = await request(app)
        .post('/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Invalid Role Guy',
          email: 'invalid.role@trustbank.in',
          password: 'Password@123',
          role: 'SUPER_HERO',
        });
      expect(res.statusCode).toBe(400);
      expect(res.body.error).toBe('Validation Error');
    });

    it('Happy path: Admin can disable a user and disabled user cannot login (403)', async () => {
      // Disable the created user
      const updateRes = await request(app)
        .put(`/users/${createdUserId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ isActive: false });
      expect(updateRes.statusCode).toBe(200);
      expect(updateRes.body.user.isActive).toBe(false);

      // Attempt login with deactivated user
      const loginRes = await request(app).post('/auth/login').send({
        email: 'sunil.g@trustbank.in',
        password: 'Password@123',
      });
      expect(loginRes.statusCode).toBe(403);
      expect(loginRes.body.error).toContain('deactivated');
    });

    it('Happy path: Admin can permanently delete users (200)', async () => {
      if (managerCreatedUserId) {
        const delRes = await request(app)
          .delete(`/users/${managerCreatedUserId}`)
          .set('Authorization', `Bearer ${adminToken}`);
        expect(delRes.statusCode).toBe(200);

        const deletedCheck = await prisma.user.findUnique({ where: { id: managerCreatedUserId } });
        expect(deletedCheck).toBeNull();
      }
    });

    it('Happy path: Authenticated user can fetch active RMs list for dropdowns (200)', async () => {
      const res = await request(app)
        .get('/users/rms')
        .set('Authorization', `Bearer ${repToken}`);
      expect(res.statusCode).toBe(200);
      expect(Array.isArray(res.body.rms)).toBe(true);
      expect(res.body.rms.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Password Reset Flow (Forgot & Reset Password)', () => {
    let capturedResetToken;

    it('Happy path: POST /auth/forgot-password sends reset instructions to email', async () => {
      const res = await request(app).post('/auth/forgot-password').send({
        email: 'admin@trustbank.in',
      });
      expect(res.statusCode).toBe(200);
      expect(res.body.message).toContain('dispatched to your email');
      expect(res.body.token).toBeDefined();
      capturedResetToken = res.body.token;
    });

    it('Validation error: invalid email format returns 400', async () => {
      const res = await request(app).post('/auth/forgot-password').send({
        email: 'bad-email-format',
      });
      expect(res.statusCode).toBe(400);
      expect(res.body.error).toBe('Validation Error');
    });

    it('Happy path: POST /auth/reset-password updates user password with token', async () => {
      const res = await request(app).post('/auth/reset-password').send({
        token: capturedResetToken,
        newPassword: 'BrandNewPassword@2026',
      });
      expect(res.statusCode).toBe(200);
      expect(res.body.message).toContain('successfully updated');

      // Verify user can login with new password
      const loginRes = await request(app).post('/auth/login').send({
        email: 'admin@trustbank.in',
        password: 'BrandNewPassword@2026',
      });
      expect(loginRes.statusCode).toBe(200);

      // Restore password back to Password@123
      const forgotAgain = await request(app).post('/auth/forgot-password').send({
        email: 'admin@trustbank.in',
      });
      await request(app).post('/auth/reset-password').send({
        token: forgotAgain.body.token,
        newPassword: 'Password@123',
      });
    });

    it('Security check: invalid or tampered token returns 400', async () => {
      const res = await request(app).post('/auth/reset-password').send({
        token: 'invalid_tampered_token_string',
        newPassword: 'AnotherPassword@123',
      });
      expect(res.statusCode).toBe(400);
      expect(res.body.error).toContain('Invalid or expired');
    });

    it('Security check: protected demo account blocks password change and forgot-password (403)', async () => {
      const bcrypt = require('bcryptjs');
      const demoHash = await bcrypt.hash('Demo@2026', 10);
      const demoUser = await prisma.user.upsert({
        where: { email: 'demo.rm@trustbank.in' },
        update: { passwordHash: demoHash, isActive: true },
        create: {
          name: 'Demo RM',
          email: 'demo.rm@trustbank.in',
          passwordHash: demoHash,
          role: 'SALES_REP',
          isActive: true,
        },
      });

      try {
        const forgotRes = await request(app).post('/auth/forgot-password').send({
          email: 'demo.rm@trustbank.in',
        });
        expect(forgotRes.statusCode).toBe(403);

        const loginRes = await request(app).post('/auth/login').send({
          email: 'demo.rm@trustbank.in',
          password: 'Demo@2026',
        });
        expect(loginRes.statusCode).toBe(200);

        const changeRes = await request(app)
          .post('/settings/change-password')
          .set('Authorization', `Bearer ${loginRes.body.token}`)
          .send({
            currentPassword: 'Demo@2026',
            newPassword: 'HackedPassword@123',
          });
        expect(changeRes.statusCode).toBe(403);
      } finally {
        await prisma.refreshToken.deleteMany({ where: { userId: demoUser.id } });
        await prisma.activityLog.deleteMany({ where: { userId: demoUser.id } });
        await prisma.user.deleteMany({ where: { id: demoUser.id } });
      }
    });
  });
});
