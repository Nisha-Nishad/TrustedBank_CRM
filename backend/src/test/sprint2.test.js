const request = require('supertest');
const app = require('../app');
const prisma = require('../config/db');

describe('Sprint 2: Commercial Features (Bulk CSV Import, Sanction PDF & Notifications)', () => {
  let adminToken;
  let managerToken;
  let rep1Token;
  let rep1User;
  let managerUser;
  let testCustomer;
  let draftDeal;
  let approvedDeal;
  const createdLeadIds = [];

  beforeAll(async () => {
    const [adminRes, mgrRes, repRes] = await Promise.all([
      request(app).post('/auth/login').send({ email: 'admin@trustbank.in', password: 'Password@123' }),
      request(app).post('/auth/login').send({ email: 'manager@trustbank.in', password: 'Password@123' }),
      request(app).post('/auth/login').send({ email: 'rep1@trustbank.in', password: 'Password@123' }),
    ]);

    adminToken = adminRes.body.token;
    managerToken = mgrRes.body.token;
    managerUser = mgrRes.body.user;
    rep1Token = repRes.body.token;
    rep1User = repRes.body.user;

    testCustomer = await prisma.customer.create({
      data: {
        name: 'Sprint2 Sanction Applicant',
        email: 'sprint2.applicant@example.com',
        phone: '+91 98760 11223',
        city: 'Mumbai',
        type: 'INDIVIDUAL',
        kycStatus: 'VERIFIED',
        cibilScore: 790,
        monthlyIncome: 180000,
        createdById: rep1User.id,
      },
    });

    draftDeal = await prisma.deal.create({
      data: {
        title: 'Sprint2 Draft Personal Loan',
        amount: 500000,
        stage: 'NEW',
        loanType: 'PERSONAL_LOAN',
        tenureMonths: 48,
        interestRate: 11.5,
        approvalStatus: 'DRAFT',
        customerId: testCustomer.id,
        ownerId: rep1User.id,
      },
    });

    approvedDeal = await prisma.deal.create({
      data: {
        title: 'Sprint2 Sanctioned Home Loan',
        amount: 4500000,
        stage: 'DOCUMENTS',
        loanType: 'HOME_LOAN',
        tenureMonths: 240,
        interestRate: 8.5,
        monthlyIncome: 180000,
        eligibilityStatus: 'ELIGIBLE',
        approvalStatus: 'DRAFT',
        customerId: testCustomer.id,
        ownerId: rep1User.id,
      },
    });
  });

  afterAll(async () => {
    if (createdLeadIds.length > 0) {
      await prisma.lead.deleteMany({ where: { id: { in: createdLeadIds } } });
    }
    if (draftDeal) await prisma.deal.deleteMany({ where: { id: draftDeal.id } });
    if (approvedDeal) await prisma.deal.deleteMany({ where: { id: approvedDeal.id } });
    if (testCustomer) await prisma.customer.deleteMany({ where: { id: testCustomer.id } });
    await prisma.$disconnect();
  });

  describe('1. Bulk Lead CSV Import with Duplicate Protection', () => {
    it('Imports valid CSV rows, skips duplicate email/phone rows, and reports invalid rows', async () => {
      const csvContent = [
        'Name,Phone,Email,Source,Product Interest,Status,Assigned RM Email',
        'Sprint2 Lead Alpha,+91 98221 77001,sprint2.alpha@example.com,WEBSITE,Home Loan (₹55 Lakh),NEW,rep1@trustbank.in',
        'Sprint2 Lead Beta,+91 98221 77002,sprint2.beta@example.com,BRANCH,Auto Loan (₹14 Lakh),CONTACTED,rep1@trustbank.in',
        'Duplicate Email Row,+91 98221 77099,sprint2.alpha@example.com,CALL,Personal Loan,NEW,rep1@trustbank.in',
        'Duplicate Phone Row,+91 98221 77002,unique.email@example.com,REFERRAL,Gold Loan,NEW,rep1@trustbank.in',
        'Bad Row,123,not-an-email,WEBSITE,Loan,NEW,',
      ].join('\n');

      const res = await request(app)
        .post('/leads/bulk-import')
        .set('Authorization', `Bearer ${adminToken}`)
        .attach('file', Buffer.from(csvContent, 'utf8'), {
          filename: 'leads_batch.csv',
          contentType: 'text/csv',
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.importedCount).toBe(2);
      expect(res.body.duplicateCount).toBe(2);
      expect(res.body.errorCount).toBe(1);

      for (const lead of res.body.importedLeads || []) {
        createdLeadIds.push(lead.id);
      }

      // Re-uploading the exact same CSV should skip ALL valid rows as duplicates
      const replayRes = await request(app)
        .post('/leads/bulk-import')
        .set('Authorization', `Bearer ${adminToken}`)
        .attach('file', Buffer.from(csvContent, 'utf8'), {
          filename: 'leads_batch.csv',
          contentType: 'text/csv',
        });

      expect(replayRes.statusCode).toBe(201);
      expect(replayRes.body.importedCount).toBe(0);
      expect(replayRes.body.duplicateCount).toBe(4);
    });
  });

  describe('2. In-App Notifications & Official Sanction Letter PDF', () => {
    it('Blocks Sanction Letter PDF download for unapproved DRAFT deals (400)', async () => {
      const res = await request(app)
        .get(`/deals/${draftDeal.id}/sanction-letter`)
        .set('Authorization', `Bearer ${rep1Token}`);

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toContain('only available for APPROVED or WON');
    });

    it('Triggers notifications on Submit & Approve, then downloads valid %PDF-1.4 Sanction Letter', async () => {
      // 1. Rep 1 submits deal for approval -> notifies Manager
      const subRes = await request(app)
        .patch(`/deals/${approvedDeal.id}/submit-approval`)
        .set('Authorization', `Bearer ${rep1Token}`);
      expect(subRes.statusCode).toBe(200);

      // Verify Manager received a DEAL_SUBMITTED notification
      const mgrNotifRes = await request(app)
        .get('/notifications')
        .set('Authorization', `Bearer ${managerToken}`);
      expect(mgrNotifRes.statusCode).toBe(200);
      expect(mgrNotifRes.body.unreadCount).toBeGreaterThanOrEqual(1);
      expect(mgrNotifRes.body.notifications.some((n) => n.entityId === approvedDeal.id && n.type === 'DEAL_SUBMITTED')).toBe(true);

      // 2. Manager approves deal -> notifies Rep 1
      const appRes = await request(app)
        .patch(`/deals/${approvedDeal.id}/approve`)
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ approvalNotes: 'Approved for Sprint 2 PDF sanction test' });
      expect(appRes.statusCode).toBe(200);

      // Verify Rep 1 received a DEAL_APPROVED notification
      const repNotifRes = await request(app)
        .get('/notifications')
        .set('Authorization', `Bearer ${rep1Token}`);
      expect(repNotifRes.statusCode).toBe(200);
      const approvedNotif = repNotifRes.body.notifications.find(
        (n) => n.entityId === approvedDeal.id && n.type === 'DEAL_APPROVED'
      );
      expect(approvedNotif).toBeDefined();

      // Mark single notification read
      const readRes = await request(app)
        .patch(`/notifications/${approvedNotif.id}/read`)
        .set('Authorization', `Bearer ${rep1Token}`);
      expect(readRes.statusCode).toBe(200);
      expect(readRes.body.notification.isRead).toBe(true);

      // Mark all notifications read
      const readAllRes = await request(app)
        .patch('/notifications/read-all')
        .set('Authorization', `Bearer ${rep1Token}`);
      expect(readAllRes.statusCode).toBe(200);

      // 3. Download official Sanction Letter PDF binary
      const pdfRes = await request(app)
        .get(`/deals/${approvedDeal.id}/sanction-letter`)
        .set('Authorization', `Bearer ${rep1Token}`)
        .buffer(true)
        .parse((res, cb) => {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => cb(null, Buffer.concat(chunks)));
        });

      expect(pdfRes.statusCode).toBe(200);
      expect(pdfRes.headers['content-type']).toContain('application/pdf');
      expect(pdfRes.headers['content-disposition']).toContain('TrustBank_Sanction_Letter_');
      const pdfText = pdfRes.body.toString('utf8');
      expect(pdfText.startsWith('%PDF-1.4')).toBe(true);
      expect(pdfText).toContain('LOAN SANCTION LETTER');
      expect(pdfText).toContain('Sprint2 Sanction Applicant');
    });
  });
});
