const request = require('supertest');
const app = require('../app');
const Complaint = require('../models/Complaint');
const AuditLog = require('../models/AuditLog');
const { makeUser, authHeader } = require('./helpers');

const seedPendingVerification = async (owner) =>
  Complaint.create({
    title: 'Pothole',
    description: 'desc',
    category: 'pothole',
    status: 'pending_verification',
    location: { type: 'Point', coordinates: [77.59, 12.97] },
    reportedBy: owner._id,
    verificationDueAt: new Date(Date.now() + 72 * 3600 * 1000)
  });

describe('POST /api/complaints/:id/verify', () => {
  it('lets the reporter confirm → resolved', async () => {
    const owner = await makeUser();
    const complaint = await seedPendingVerification(owner);

    const res = await request(app)
      .post(`/api/complaints/${complaint._id}/verify`)
      .set('Authorization', authHeader(owner))
      .send({ action: 'confirm' });

    expect(res.status).toBe(200);
    expect(res.body.complaint.status).toBe('resolved');
    const audit = await AuditLog.findOne({ complaint: complaint._id, action: 'citizen_verify' });
    expect(audit).not.toBeNull();
  });

  it('lets the reporter reopen → reopened', async () => {
    const owner = await makeUser();
    const complaint = await seedPendingVerification(owner);

    const res = await request(app)
      .post(`/api/complaints/${complaint._id}/verify`)
      .set('Authorization', authHeader(owner))
      .send({ action: 'reopen', note: 'Still broken' });

    expect(res.status).toBe(200);
    expect(res.body.complaint.status).toBe('reopened');
  });

  it('forbids a non-owner (403)', async () => {
    const owner = await makeUser();
    const stranger = await makeUser();
    const complaint = await seedPendingVerification(owner);

    const res = await request(app)
      .post(`/api/complaints/${complaint._id}/verify`)
      .set('Authorization', authHeader(stranger))
      .send({ action: 'confirm' });

    expect(res.status).toBe(403);
  });

  it('rejects verifying a complaint that is not pending_verification (400)', async () => {
    const owner = await makeUser();
    const complaint = await Complaint.create({
      title: 'x',
      description: 'y',
      category: 'pothole',
      status: 'in_progress',
      location: { type: 'Point', coordinates: [77.59, 12.97] },
      reportedBy: owner._id
    });

    const res = await request(app)
      .post(`/api/complaints/${complaint._id}/verify`)
      .set('Authorization', authHeader(owner))
      .send({ action: 'confirm' });

    expect(res.status).toBe(400);
  });

  it('rejects an invalid action (validation)', async () => {
    const owner = await makeUser();
    const complaint = await seedPendingVerification(owner);
    const res = await request(app)
      .post(`/api/complaints/${complaint._id}/verify`)
      .set('Authorization', authHeader(owner))
      .send({ action: 'maybe' });
    expect(res.status).toBe(400);
  });
});
