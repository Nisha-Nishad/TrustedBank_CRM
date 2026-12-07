const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../app');
const prisma = require('../config/db');
const { isEncrypted, decrypt } = require('../utils/cryptoUtil');

describe('Production Engineering Hardening Suite (Pillars 1-5)', () => {
  let adminToken;
  let repToken;
  let lockoutUser;
  let testCustomer;
  let uploadedDocId;

  beforeAll(async () => {
    const adminRes = await request(app).post('/auth/login').send({
      email: 'admin@trustbank.in',
      password: 'Password@123',
    });
    adminToken = adminRes.body.token;

    const repRes = await request(app).post('/auth/login').send({
      email: 'rep1@trustbank.in',
      password: 'Password@123',
    });
    repToken = repRes.body.token;

    // Dedicated test user for Account Lockout test
    const passwordHash = await bcrypt.hash('SecretPass@123', 10);
    await prisma.user.deleteMany({ where: { email: 'lockout.test@trustbank.in' } });
    lockoutUser = await prisma.user.create({
      data: {
        name: 'Lockout Test User',
        email: 'lockout.test@trustbank.in',
        passwordHash,
        role: 'SALES_REP',
        isActive: true,
      },
    });

    testCustomer = await prisma.customer.create({
      data: {
        name: 'Prod Security Customer',
        email: 'prod.sec@banktest.com',
        phone: '+91 98111 22334',
        type: 'INDIVIDUAL',
        kycStatus: 'PENDING',
        createdById: repRes.body.user.id,
      },
    });
  });

  afterAll(async () => {
    if (testCustomer) {
      await prisma.kycDocument.deleteMany({ where: { customerId: testCustomer.id } });
      await prisma.customer.deleteMany({ where: { id: testCustomer.id } });
    }
    if (lockoutUser) {
      await prisma.activityLog.deleteMany({ where: { userId: lockoutUser.id } });
      await prisma.refreshToken.deleteMany({ where: { userId: lockoutUser.id } });
      await prisma.user.deleteMany({ where: { id: lockoutUser.id } });
    }
    await prisma.$disconnect();
  });

  describe('Pillar 2 & 3A: AES-256-GCM PII Encryption & Signed KYC File Storage', () => {
    it('Encrypts PAN number with AES-256-GCM at rest in DB and returns masked output', async () => {
      const res = await request(app)
        .post(`/kyc/customers/${testCustomer.id}/documents`)
        .set('Authorization', `Bearer ${repToken}`)
        .field('documentType', 'PAN')
        .field('documentNumber', 'ZXCVB9876K')
        .attach('file', Buffer.from('%PDF-1.4 fake-pan-pdf-content'), {
          filename: 'pan_card.pdf',
          contentType: 'application/pdf',
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.document.maskedNumber).toBe('ZX****76K');
      expect(res.body.document.documentNumber).toBe('ZX****76K'); // Raw plaintext never exposed!
      expect(res.body.document.hasFile).toBe(true);
      uploadedDocId = res.body.document.id;

      // Verify raw database record is encrypted with AES-256-GCM
      const dbRow = await prisma.kycDocument.findUnique({ where: { id: uploadedDocId } });
      expect(isEncrypted(dbRow.documentNumber)).toBe(true);
      expect(dbRow.documentNumber).not.toContain('ZXCVB9876K');
      expect(decrypt(dbRow.documentNumber)).toBe('ZXCVB9876K');
    });

    it('Rejects dangerous executable/script file uploads with 400', async () => {
      const res = await request(app)
        .post(`/kyc/customers/${testCustomer.id}/documents`)
        .set('Authorization', `Bearer ${repToken}`)
        .field('documentType', 'ITR')
        .field('documentNumber', 'ITR2026999')
        .attach('file', Buffer.from('alert("xss")'), {
          filename: 'malicious.js',
          contentType: 'application/javascript',
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toContain('Invalid file type');
    });

    it('Issues 5-minute expiring signed download URL and serves verified file securely', async () => {
      const urlRes = await request(app)
        .get(`/kyc/documents/${uploadedDocId}/download-url`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(urlRes.statusCode).toBe(200);
      expect(urlRes.body.downloadUrl).toBeDefined();
      expect(urlRes.body.expiresInSeconds).toBe(300);

      // Extract relative signed path and verify file downloads cleanly
      const parsed = new URL(urlRes.body.downloadUrl);
      const fileRes = await request(app).get(parsed.pathname);
      expect(fileRes.statusCode).toBe(200);

      // Tampered token is rejected with 403
      const badRes = await request(app).get('/kyc/files/invalid.tamperedtoken');
      expect(badRes.statusCode).toBe(403);
    });
  });

  describe('Pillar 3B: Account Lockout & HttpOnly Refresh Token Rotation', () => {
    it('Locks account (423 Locked) after 5 consecutive failed password attempts', async () => {
      for (let i = 1; i <= 4; i++) {
        const res = await request(app).post('/auth/login').send({
          email: 'lockout.test@trustbank.in',
          password: 'WrongPassword!',
        });
        expect(res.statusCode).toBe(401);
      }

      // 5th failed attempt triggers lockout
      const fifthRes = await request(app).post('/auth/login').send({
        email: 'lockout.test@trustbank.in',
        password: 'WrongPassword!',
      });
      expect(fifthRes.statusCode).toBe(423);
      expect(fifthRes.body.error).toContain('Account locked');

      // Even correct password is blocked while locked
      const lockedRes = await request(app).post('/auth/login').send({
        email: 'lockout.test@trustbank.in',
        password: 'SecretPass@123',
      });
      expect(lockedRes.statusCode).toBe(423);
    });

    it('Issues HttpOnly refresh cookie, rotates on /auth/refresh, and revokes on /auth/logout', async () => {
      const loginRes = await request(app).post('/auth/login').send({
        email: 'admin@trustbank.in',
        password: 'Password@123',
      });
      expect(loginRes.statusCode).toBe(200);
      expect(loginRes.body.token).toBeDefined();

      const setCookies = loginRes.headers['set-cookie'] || [];
      const refreshCookie = setCookies.find((c) => c.startsWith('crm_refresh_token='));
      expect(refreshCookie).toBeDefined();
      expect(refreshCookie.toLowerCase()).toContain('httponly');

      // Rotate token via /auth/refresh
      const refreshRes = await request(app)
        .post('/auth/refresh')
        .set('Cookie', refreshCookie);
      expect(refreshRes.statusCode).toBe(200);
      expect(refreshRes.body.token).toBeDefined();

      const newCookies = refreshRes.headers['set-cookie'] || [];
      const rotatedCookie = newCookies.find((c) => c.startsWith('crm_refresh_token='));
      expect(rotatedCookie).toBeDefined();

      // Old refresh cookie can NO LONGER be reused (rotation enforced)
      const replayRes = await request(app)
        .post('/auth/refresh')
        .set('Cookie', refreshCookie);
      expect(replayRes.statusCode).toBe(401);

      // Logout revokes the rotated refresh cookie
      const logoutRes = await request(app)
        .post('/auth/logout')
        .set('Cookie', rotatedCookie);
      expect(logoutRes.statusCode).toBe(200);

      const postLogoutRefresh = await request(app)
        .post('/auth/refresh')
        .set('Cookie', rotatedCookie);
      expect(postLogoutRefresh.statusCode).toBe(401);
    });
  });

  describe('Pillar 3C & 4: Strict CORS Whitelist, Request-Id & Readiness Probe', () => {
    it('Blocks unauthorized browser origin via CORS whitelist (403)', async () => {
      const res = await request(app)
        .get('/health')
        .set('Origin', 'https://evil-phishing-site.example.com');
      expect(res.statusCode).toBe(403);
      expect(res.body.error).toContain('CORS policy blocked');
    });

    it('Allows whitelisted production Vercel origin', async () => {
      const res = await request(app)
        .get('/health')
        .set('Origin', 'https://trusted-bank-crm.vercel.app');
      expect(res.statusCode).toBe(200);
      expect(res.headers['access-control-allow-origin']).toBe('https://trusted-bank-crm.vercel.app');
    });

    it('GET /health/ready verifies live DB connectivity and attaches X-Request-Id header', async () => {
      const res = await request(app).get('/health/ready');
      expect(res.statusCode).toBe(200);
      expect(res.body.status).toBe('ready');
      expect(res.body.database).toBe('connected');
      expect(res.headers['x-request-id']).toBeDefined();
    });
  });
});
