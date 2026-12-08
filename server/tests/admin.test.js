const request = require('supertest');
const app = require('../app');
const Complaint = require('../models/Complaint');
const { sendStatusUpdateEmail } = require('../services/emailService');
const { makeUser, makeAdmin, authHeader } = require('./helpers');

const seedComplaint = async (reporter, overrides = {}) =>
  Complaint.create({
    title: 'Pothole',
    description: 'desc',
    category: 'pothole',
    location: { type: 'Point', coordinates: [77.2, 28.6] },
    reportedBy: reporter._id,
    ...overrides
  });

describe('Admin routes (RBAC)', () => {
  it('blocks unauthenticated access with 401', async () => {
    const res = await request(app).get('/api/admin/stats');
    expect(res.status).toBe(401);
  });

  it('blocks a citizen with 403', async () => {
    const citizen = await makeUser();
    const res = await request(app).get('/api/admin/stats').set('Authorization', authHeader(citizen));
    expect(res.status).toBe(403);
  });

  it('allows an admin', async () => {
    const admin = await makeAdmin();
    const res = await request(app).get('/api/admin/stats').set('Authorization', authHeader(admin));
    expect(res.status).toBe(200);
  });

  describe('GET /api/admin/stats', () => {
    it('computes totals and category counts via aggregation', async () => {
      const admin = await makeAdmin();
      const reporter = await makeUser();
      await seedComplaint(reporter, { category: 'pothole', status: 'pending' });
      await seedComplaint(reporter, { category: 'garbage', status: 'pending' });

      const res = await request(app).get('/api/admin/stats').set('Authorization', authHeader(admin));
      expect(res.status).toBe(200);
      expect(res.body.total).toBe(2);
      expect(res.body.pending).toBe(2);
      expect(res.body.byCategory.pothole).toBe(1);
      expect(res.body.byCategory.garbage).toBe(1);
      expect(res.body).toHaveProperty('avgResolutionDays');
      expect(res.body).toHaveProperty('resolvedThisWeek');
    });

    it('reports average resolution days for resolved complaints', async () => {
      const admin = await makeAdmin();
      const reporter = await makeUser();
      const created = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
      await Complaint.create({
        title: 'Resolved one',
        description: 'desc',
        category: 'pothole',
        status: 'resolved',
        location: { type: 'Point', coordinates: [77.2, 28.6] },
        reportedBy: reporter._id,
        createdAt: created,
        statusHistory: [{ status: 'resolved', changedAt: new Date() }]
      });

      const res = await request(app).get('/api/admin/stats').set('Authorization', authHeader(admin));
      expect(res.body.resolved).toBe(1);
      expect(res.body.avgResolutionDays).toBeGreaterThanOrEqual(1);
    });
  });

  describe('GET /api/admin/complaints', () => {
    it('returns a paginated list for an admin', async () => {
      const admin = await makeAdmin();
      const reporter = await makeUser();
      await seedComplaint(reporter);
      const res = await request(app)
        .get('/api/admin/complaints?page=1&limit=10')
        .set('Authorization', authHeader(admin));
      expect(res.status).toBe(200);
      expect(res.body.total).toBe(1);
      expect(res.body.page).toBe(1);
    });
  });

  describe('PATCH /api/admin/complaints/:id/status', () => {
    it('updates status and triggers a notification email', async () => {
      const admin = await makeAdmin();
      const reporter = await makeUser();
      const complaint = await seedComplaint(reporter);

      const res = await request(app)
        .patch(`/api/admin/complaints/${complaint._id}/status`)
        .set('Authorization', authHeader(admin))
        .send({ status: 'in_progress', note: 'Crew dispatched' });

      expect(res.status).toBe(200);
      expect(res.body.complaint.status).toBe('in_progress');
      expect(sendStatusUpdateEmail).toHaveBeenCalledTimes(1);
    });

    it('requires a note when rejecting (validation)', async () => {
      const admin = await makeAdmin();
      const reporter = await makeUser();
      const complaint = await seedComplaint(reporter);

      const res = await request(app)
        .patch(`/api/admin/complaints/${complaint._id}/status`)
        .set('Authorization', authHeader(admin))
        .send({ status: 'rejected' });

      expect(res.status).toBe(400);
    });

    it('forbids a citizen from updating status', async () => {
      const citizen = await makeUser();
      const reporter = await makeUser();
      const complaint = await seedComplaint(reporter);
      const res = await request(app)
        .patch(`/api/admin/complaints/${complaint._id}/status`)
        .set('Authorization', authHeader(citizen))
        .send({ status: 'in_progress' });
      expect(res.status).toBe(403);
    });
  });

  describe('PATCH /api/admin/complaints/:id/duplicate', () => {
    it('marks a duplicate and keeps the parent upvote count consistent', async () => {
      const admin = await makeAdmin();
      const reporter = await makeUser();
      const parent = await seedComplaint(reporter, { title: 'Parent' });
      const child = await seedComplaint(reporter, { title: 'Child' });

      const res = await request(app)
        .patch(`/api/admin/complaints/${child._id}/duplicate`)
        .set('Authorization', authHeader(admin))
        .send({ parentComplaintId: parent._id.toString() });

      expect(res.status).toBe(200);
      expect(res.body.complaint.isDuplicate).toBe(true);

      const fresh = await Complaint.findById(parent._id);
      expect(fresh.upvotes).toBe(fresh.upvotedBy.length);
      expect(fresh.upvotes).toBe(1);
    });

    it('unmarks a duplicate when parentComplaintId is null', async () => {
      const admin = await makeAdmin();
      const reporter = await makeUser();
      const parent = await seedComplaint(reporter);
      const child = await seedComplaint(reporter, { isDuplicate: true, parentComplaintId: parent._id });

      const res = await request(app)
        .patch(`/api/admin/complaints/${child._id}/duplicate`)
        .set('Authorization', authHeader(admin))
        .send({ parentComplaintId: null });

      expect(res.status).toBe(200);
      expect(res.body.complaint.isDuplicate).toBe(false);
    });
  });

  describe('GET /api/admin/export', () => {
    it('returns a CSV with the reporter columns', async () => {
      const admin = await makeAdmin();
      const reporter = await makeUser();
      await seedComplaint(reporter);

      const res = await request(app).get('/api/admin/export').set('Authorization', authHeader(admin));
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/text\/csv/);
      expect(res.text).toContain('Reporter Email');
      expect(res.text.split('\n').length).toBeGreaterThan(1);
    });
  });
});
