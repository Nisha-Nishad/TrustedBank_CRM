require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const prisma = require('./config/db');
const { logger, requestLogger } = require('./utils/logger');
const { captureException, initProcessMonitoring } = require('./utils/monitoring');
const { getStorageProvider } = require('./services/storageService');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const customerRoutes = require('./routes/customerRoutes');
const leadRoutes = require('./routes/leadRoutes');
const dealRoutes = require('./routes/dealRoutes');
const taskRoutes = require('./routes/taskRoutes');
const noteRoutes = require('./routes/noteRoutes');
const activityLogRoutes = require('./routes/activityLogRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const reportRoutes = require('./routes/reportRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const searchRoutes = require('./routes/searchRoutes');

// Banking & Operations Routes
const kycRoutes = require('./routes/kycRoutes');
const ticketRoutes = require('./routes/ticketRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const trashRoutes = require('./routes/trashRoutes');

initProcessMonitoring();

const app = express();
app.set('trust proxy', 1);

// Strict CORS Whitelist (Supports HttpOnly Refresh Token cookies)
const DEFAULT_CORS_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:3000',
  'https://trusted-bank-crm.vercel.app',
];

function getAllowedOrigins() {
  const envOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  return new Set([...DEFAULT_CORS_ORIGINS, ...envOrigins]);
}

// Security Hardening with Helmet, Strict CORS & Structured Request Logger
app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser clients (Supertest, curl, health probes, server-to-server)
      if (!origin) return callback(null, true);
      const allowed = getAllowedOrigins();
      if (allowed.has(origin) || origin.endsWith('.vercel.app')) {
        return callback(null, true);
      }
      const corsErr = new Error(`CORS policy blocked origin: ${origin}`);
      corsErr.status = 403;
      return callback(corsErr);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(requestLogger);

// Liveness Health Check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Custom Bank CRM API',
    version: '2.1.0',
    storageProvider: getStorageProvider(),
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Readiness Check (Verifies Live Database Connectivity)
app.get('/health/ready', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    const mem = process.memoryUsage();
    return res.json({
      status: 'ready',
      database: 'connected',
      storageProvider: getStorageProvider(),
      uptimeSeconds: Math.round(process.uptime()),
      memoryMB: Math.round(mem.rss / 1024 / 1024),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    captureException(err, { requestId: req.requestId, endpoint: '/health/ready' });
    return res.status(503).json({
      status: 'not_ready',
      database: 'disconnected',
      timestamp: new Date().toISOString(),
    });
  }
});

// Mount Routes
app.use('/auth', authRoutes);
app.use('/users', userRoutes);
app.use('/customers', customerRoutes);
app.use('/leads', leadRoutes);
app.use('/deals', dealRoutes);
app.use('/tasks', taskRoutes);
app.use('/notes', noteRoutes);
app.use('/activity-logs', activityLogRoutes);
app.use('/dashboard', dashboardRoutes);
app.use('/reports', reportRoutes);
app.use('/settings', settingsRoutes);
app.use('/search', searchRoutes);

// Banking & Operations Routes
app.use('/kyc', kycRoutes);
app.use('/tickets', ticketRoutes);
app.use('/notifications', notificationRoutes);
app.use('/trash', trashRoutes);

// Global 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found', path: req.originalUrl });
});

// Centralized error handler + Sentry Error Capture
app.use((err, req, res, next) => {
  const status = err.status || (err.name === 'MulterError' ? 400 : 500);
  if (status >= 500) {
    captureException(err, {
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
      userId: req.user?.id || null,
    });
  } else {
    logger.warn('Client Error Response', {
      requestId: req.requestId,
      status,
      error: err.message,
      path: req.originalUrl,
    });
  }

  res.status(status).json({
    error: err.message || 'Internal Server Error',
    requestId: req.requestId,
    ...(process.env.NODE_ENV === 'development' ? { stack: err.stack } : {}),
  });
});

if (process.env.NODE_ENV !== 'test') {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    logger.info(`TrustBank CRM Backend running on http://localhost:${PORT}`, {
      port: PORT,
      env: process.env.NODE_ENV || 'development',
      storageProvider: getStorageProvider(),
    });
  });
}

module.exports = app;
