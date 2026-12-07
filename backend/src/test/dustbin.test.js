const request = require('supertest');
const app = require('../app');
const prisma = require('../config/db');

describe('Dustbin (Recycle Bin) — Soft Delete, Deleted-By Tracking, Restore & Permanent Delete', () => {
  let adminToken;
  let managerToken;
  let rep1Token;
  let rep1User;
  let managerUser;
  let createdLeadId;
  let trashLeadItemId;
  let createdTaskId;
  let trashTaskItemId;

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
  });

  afterAll(async () => {
    if (createdLeadId) {
      await prisma.lead.deleteMany({ where: { id: createdLeadId } });
      await prisma.trashItem.deleteMany({ where: { entityId: createdLeadId } });
    }
    if (createdTaskId) {
      await prisma.task.deleteMany({ where: { id: createdTaskId } });
      await prisma.trashItem.deleteMany({ where: { entityId: createdTaskId } });
    }
    await prisma.$disconnect();
  });

  it('Deleting a Lead moves it to Dustbin with Deleted-By user details, and Restore recovers it intact', async () => {
    // 1. Create Lead
    const createRes = await request(app)
      .post('/leads')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        name: 'Dustbin Test Lead',
        phone: '+91 98199 44556',
        email: 'dustbin.lead@example.com',
        source: 'BRANCH',
        productInterest: 'Business Loan',
        status: 'QUALIFIED',
        assignedToId: rep1User.id,
      });
    expect(createRes.statusCode).toBe(201);
    createdLeadId = createRes.body.lead.id;

    // 2. Manager deletes Lead -> should move to Dustbin (NOT permanently erased!)
    const delRes = await request(app)
      .delete(`/leads/${createdLeadId}`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(delRes.statusCode).toBe(200);
    expect(delRes.body.message).toContain('Dustbin');

    // Verify removed from live Lead table
    const liveLead = await prisma.lead.findUnique({ where: { id: createdLeadId } });
    expect(liveLead).toBeNull();

    // 3. Verify visible inside Dustbin with exact Deleted-By (Manager name & role)
    const trashRes = await request(app)
      .get('/trash?entityType=LEAD')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(trashRes.statusCode).toBe(200);
    const trashItem = trashRes.body.items.find((i) => i.entityId === createdLeadId);
    expect(trashItem).toBeDefined();
    expect(trashItem.title).toBe('Dustbin Test Lead');
    expect(trashItem.deletedByName).toBe(managerUser.name);
    expect(trashItem.deletedByRole).toBe('MANAGER');
    trashLeadItemId = trashItem.id;

    // 4. Restore from Dustbin -> Lead comes back into live table!
    const restoreRes = await request(app)
      .post(`/trash/${trashLeadItemId}/restore`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(restoreRes.statusCode).toBe(200);
    expect(restoreRes.body.restored.name).toBe('Dustbin Test Lead');

    const restoredLead = await prisma.lead.findUnique({ where: { id: createdLeadId } });
    expect(restoredLead).not.toBeNull();
    expect(restoredLead.email).toBe('dustbin.lead@example.com');
  });

  it('Only Admin can permanently delete from Dustbin (Manager & Sales Rep blocked with 403)', async () => {
    // 1. Rep 1 creates & deletes a Task -> moves to Dustbin
    const taskRes = await request(app)
      .post('/tasks')
      .set('Authorization', `Bearer ${rep1Token}`)
      .send({
        title: 'Dustbin Purge Test Task',
        type: 'CALL',
        dueDate: new Date().toISOString(),
        relatedType: 'CUSTOMER',
        relatedId: 'general',
      });
    expect(taskRes.statusCode).toBe(201);
    createdTaskId = taskRes.body.task.id;

    const delRes = await request(app)
      .delete(`/tasks/${createdTaskId}`)
      .set('Authorization', `Bearer ${rep1Token}`);
    expect(delRes.statusCode).toBe(200);

    // Verify Rep 1 sees their own deleted task in Dustbin
    const repTrashRes = await request(app)
      .get('/trash')
      .set('Authorization', `Bearer ${rep1Token}`);
    const item = repTrashRes.body.items.find((i) => i.entityId === createdTaskId);
    expect(item).toBeDefined();
    expect(item.deletedByName).toBe(rep1User.name);
    expect(item.deletedByRole).toBe('SALES_REP');
    trashTaskItemId = item.id;

    // 2. Sales Rep cannot permanently delete from Dustbin (403)
    const repPurge = await request(app)
      .delete(`/trash/${trashTaskItemId}`)
      .set('Authorization', `Bearer ${rep1Token}`);
    expect(repPurge.statusCode).toBe(403);

    // 3. Manager cannot permanently delete from Dustbin (403)
    const mgrPurge = await request(app)
      .delete(`/trash/${trashTaskItemId}`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(mgrPurge.statusCode).toBe(403);

    // 4. Admin permanently deletes from Dustbin (200) -> gone forever!
    const adminPurge = await request(app)
      .delete(`/trash/${trashTaskItemId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminPurge.statusCode).toBe(200);

    const checkGone = await prisma.trashItem.findUnique({ where: { id: trashTaskItemId } });
    expect(checkGone).toBeNull();
  });
});
