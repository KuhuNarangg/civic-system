const request = require('supertest');
const app = require('../app');
const Complaint = require('../models/Complaint');
const AuditLog = require('../models/AuditLog');
const { uploadImage } = require('../config/cloudinary');
const { makeUser, authHeader } = require('./helpers');

const seedAssigned = async (officer, overrides = {}) => {
  const reporter = await makeUser();
  return Complaint.create({
    title: 'Pothole',
    description: 'desc',
    category: 'pothole',
    severity: 4,
    status: 'in_review',
    location: { type: 'Point', coordinates: [77.59, 12.97] },
    reportedBy: reporter._id,
    assignedTo: officer._id,
    ...overrides
  });
};

describe('Officer routes', () => {
  it('blocks citizens (403) and unauthenticated users (401)', async () => {
    const citizen = await makeUser();
    expect((await request(app).get('/api/officer/queue')).status).toBe(401);
    expect(
      (await request(app).get('/api/officer/queue').set('Authorization', authHeader(citizen))).status
    ).toBe(403);
  });

  it('returns the officer queue with an overdue flag', async () => {
    const officer = await makeUser({ role: 'officer' });
    await seedAssigned(officer, { deadlineAt: new Date(Date.now() - 1000) }); // overdue
    await seedAssigned(officer, { deadlineAt: new Date(Date.now() + 3600_000) }); // on time

    const res = await request(app).get('/api/officer/queue').set('Authorization', authHeader(officer));
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2);
    const overdue = res.body.complaints.filter((c) => c.overdue);
    expect(overdue).toHaveLength(1);
  });

  it('only shows complaints assigned to the officer', async () => {
    const officer = await makeUser({ role: 'officer' });
    const otherOfficer = await makeUser({ role: 'officer' });
    await seedAssigned(officer);
    await seedAssigned(otherOfficer);

    const res = await request(app).get('/api/officer/queue').set('Authorization', authHeader(officer));
    expect(res.body.total).toBe(1);
  });

  describe('status transitions', () => {
    it('allows a valid transition (in_review → in_progress) and writes an audit row', async () => {
      const officer = await makeUser({ role: 'officer' });
      const complaint = await seedAssigned(officer);

      const res = await request(app)
        .patch(`/api/officer/complaints/${complaint._id}/status`)
        .set('Authorization', authHeader(officer))
        .send({ status: 'in_progress', note: 'On it' });

      expect(res.status).toBe(200);
      expect(res.body.complaint.status).toBe('in_progress');
      const audit = await AuditLog.findOne({ complaint: complaint._id, action: 'status_change' });
      expect(audit).not.toBeNull();
    });

    it('rejects an illegal transition (in_review → resolved) with 400', async () => {
      const officer = await makeUser({ role: 'officer' });
      const complaint = await seedAssigned(officer);
      const res = await request(app)
        .patch(`/api/officer/complaints/${complaint._id}/status`)
        .set('Authorization', authHeader(officer))
        .send({ status: 'resolved' });
      expect(res.status).toBe(400);
    });

    it("blocks an officer from acting on another officer's complaint (403)", async () => {
      const officer = await makeUser({ role: 'officer' });
      const other = await makeUser({ role: 'officer' });
      const complaint = await seedAssigned(other);
      const res = await request(app)
        .patch(`/api/officer/complaints/${complaint._id}/status`)
        .set('Authorization', authHeader(officer))
        .send({ status: 'in_progress' });
      expect(res.status).toBe(403);
    });

    it('rejects moving to pending_verification without the proof endpoint', async () => {
      const officer = await makeUser({ role: 'officer' });
      const complaint = await seedAssigned(officer, { status: 'in_progress' });
      const res = await request(app)
        .patch(`/api/officer/complaints/${complaint._id}/status`)
        .set('Authorization', authHeader(officer))
        .send({ status: 'pending_verification' });
      expect(res.status).toBe(400);
    });
  });

  describe('proof upload', () => {
    it('uploads an after-photo and moves in_progress → pending_verification', async () => {
      const officer = await makeUser({ role: 'officer' });
      const complaint = await seedAssigned(officer, { status: 'in_progress' });

      const res = await request(app)
        .post(`/api/officer/complaints/${complaint._id}/proof`)
        .set('Authorization', authHeader(officer))
        .attach('image', Buffer.from('after-photo'), 'after.jpg');

      expect(res.status).toBe(200);
      expect(res.body.complaint.status).toBe('pending_verification');
      expect(res.body.complaint.proofImageUrl).toBe('https://cdn.test/image.jpg');
      expect(res.body.complaint.verificationDueAt).toBeDefined();
      expect(uploadImage).toHaveBeenCalledTimes(1);
    });

    it('requires a photo and does not upload when one is missing', async () => {
      const officer = await makeUser({ role: 'officer' });
      const complaint = await seedAssigned(officer, { status: 'in_progress' });

      const res = await request(app)
        .post(`/api/officer/complaints/${complaint._id}/proof`)
        .set('Authorization', authHeader(officer));

      expect(res.status).toBe(400);
      expect(uploadImage).not.toHaveBeenCalled();
    });

    it('rejects proof upload when the complaint is not in_progress', async () => {
      const officer = await makeUser({ role: 'officer' });
      const complaint = await seedAssigned(officer, { status: 'in_review' });
      const res = await request(app)
        .post(`/api/officer/complaints/${complaint._id}/proof`)
        .set('Authorization', authHeader(officer))
        .attach('image', Buffer.from('after-photo'), 'after.jpg');
      expect(res.status).toBe(400);
      expect(uploadImage).not.toHaveBeenCalled();
    });
  });
});
