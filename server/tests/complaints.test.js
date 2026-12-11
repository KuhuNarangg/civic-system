const request = require('supertest');
const app = require('../app');
const Complaint = require('../models/Complaint');
const { uploadImage } = require('../config/cloudinary');
const { processComplaint } = require('../services/aiWorker');
const { makeUser, authHeader } = require('./helpers');

const seedComplaint = async (reporter, overrides = {}) =>
  Complaint.create({
    title: 'Pothole on Main St',
    description: 'A large pothole',
    category: 'pothole',
    location: { type: 'Point', coordinates: [77.2, 28.6] },
    reportedBy: reporter._id,
    ...overrides
  });

describe('Complaint routes', () => {
  describe('POST /api/complaints', () => {
    it('requires authentication', async () => {
      const res = await request(app)
        .post('/api/complaints')
        .field('title', 'x')
        .field('description', 'y')
        .field('latitude', '28.6')
        .field('longitude', '77.2');
      expect(res.status).toBe(401);
    });

    it('returns immediately with aiStatus=queued, then the worker classifies it', async () => {
      const user = await makeUser();
      const res = await request(app)
        .post('/api/complaints')
        .set('Authorization', authHeader(user))
        .field('title', 'Broken road')
        .field('description', 'Dangerous pothole near the park')
        .field('category', 'auto')
        .field('latitude', '28.6139')
        .field('longitude', '77.209');

      // Submit returns before AI runs.
      expect(res.status).toBe(201);
      expect(res.body.complaint.aiStatus).toBe('queued');
      // Public-safe populate: reporter name only, never email.
      expect(res.body.complaint.reportedBy.name).toBeDefined();
      expect(res.body.complaint.reportedBy.email).toBeUndefined();

      // Run the background worker directly.
      await processComplaint(res.body.complaint._id);
      const processed = await Complaint.findById(res.body.complaint._id);
      expect(processed.aiStatus).toBe('done');
      expect(processed.category).toBe('pothole'); // mocked classifier
      expect(processed.severity).toBe(4);
      expect(processed.aiProcessed).toBe(true);
    });

    it('validates the body BEFORE uploading to Cloudinary (no orphaned image)', async () => {
      const user = await makeUser();
      const res = await request(app)
        .post('/api/complaints')
        .set('Authorization', authHeader(user))
        // title is missing → validation must fail
        .field('description', 'No title provided')
        .field('latitude', '28.6')
        .field('longitude', '77.2')
        .attach('image', Buffer.from('fake-image-bytes'), 'photo.jpg');

      expect(res.status).toBe(400);
      expect(uploadImage).not.toHaveBeenCalled();
    });

    it('rejects out-of-range coordinates', async () => {
      const user = await makeUser();
      const res = await request(app)
        .post('/api/complaints')
        .set('Authorization', authHeader(user))
        .field('title', 'Bad coords')
        .field('description', 'Latitude is impossible')
        .field('latitude', '999')
        .field('longitude', '77.2');
      expect(res.status).toBe(400);
    });

    it('flags a nearby same-category report as a duplicate (after worker runs) and keeps counts consistent', async () => {
      const first = await makeUser();
      const second = await makeUser();
      await Complaint.create({
        title: 'Original pothole',
        description: 'desc',
        category: 'pothole',
        status: 'in_review',
        aiStatus: 'done',
        location: { type: 'Point', coordinates: [77.209, 28.6139] },
        reportedBy: first._id
      });

      const res = await request(app)
        .post('/api/complaints')
        .set('Authorization', authHeader(second))
        .field('title', 'Same pothole again')
        .field('description', 'Still there')
        .field('category', 'pothole')
        .field('latitude', '28.6139')
        .field('longitude', '77.209');

      expect(res.status).toBe(201);
      // Duplicate detection runs in the background worker, not at submit.
      expect(res.body.complaint.isDuplicate).toBe(false);

      await processComplaint(res.body.complaint._id);
      const processed = await Complaint.findById(res.body.complaint._id);
      expect(processed.isDuplicate).toBe(true);

      const parent = await Complaint.findOne({ title: 'Original pothole' });
      expect(parent.upvotes).toBe(parent.upvotedBy.length);
      expect(parent.upvotes).toBe(1);
    });
  });

  describe('GET /api/complaints/my', () => {
    it("returns the current user's complaints", async () => {
      const user = await makeUser();
      const other = await makeUser();
      await seedComplaint(user);
      await seedComplaint(other);

      const res = await request(app).get('/api/complaints/my').set('Authorization', authHeader(user));
      expect(res.status).toBe(200);
      expect(res.body.complaints).toHaveLength(1);
    });

    it('requires authentication', async () => {
      const res = await request(app).get('/api/complaints/my');
      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/complaints', () => {
    it('returns a paginated list exposing only the reporter name', async () => {
      const user = await makeUser();
      await seedComplaint(user);
      await seedComplaint(user, { title: 'Second' });

      const res = await request(app).get('/api/complaints');
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ page: 1, limit: 50 });
      expect(res.body.total).toBe(2);
      expect(res.body.complaints[0].reportedBy.email).toBeUndefined();
      expect(res.body.complaints[0].reportedBy.name).toBeDefined();
    });

    it('honours page and limit', async () => {
      const user = await makeUser();
      await seedComplaint(user);
      await seedComplaint(user, { title: 'Second' });
      await seedComplaint(user, { title: 'Third' });

      const res = await request(app).get('/api/complaints?page=1&limit=2');
      expect(res.status).toBe(200);
      expect(res.body.complaints).toHaveLength(2);
      expect(res.body.total).toBe(3);
      expect(res.body.pages).toBe(2);
    });
  });

  describe('GET /api/complaints/:id', () => {
    it('returns a single complaint without the reporter email', async () => {
      const user = await makeUser();
      const complaint = await seedComplaint(user);
      const res = await request(app).get(`/api/complaints/${complaint._id}`);
      expect(res.status).toBe(200);
      expect(res.body.complaint.reportedBy.email).toBeUndefined();
    });

    it('returns 400 for an invalid id', async () => {
      const res = await request(app).get('/api/complaints/not-an-id');
      expect(res.status).toBe(400);
    });

    it('returns 404 for a missing complaint', async () => {
      const res = await request(app).get('/api/complaints/5f9f1b9b9b9b9b9b9b9b9b9b');
      expect(res.status).toBe(404);
    });
  });

  describe('PATCH /api/complaints/:id/upvote', () => {
    it('toggles the upvote atomically and keeps counts consistent', async () => {
      const owner = await makeUser();
      const voter = await makeUser();
      const complaint = await seedComplaint(owner);

      const up = await request(app)
        .patch(`/api/complaints/${complaint._id}/upvote`)
        .set('Authorization', authHeader(voter));
      expect(up.status).toBe(200);
      expect(up.body).toEqual({ upvoted: true, upvotes: 1 });

      const down = await request(app)
        .patch(`/api/complaints/${complaint._id}/upvote`)
        .set('Authorization', authHeader(voter));
      expect(down.body).toEqual({ upvoted: false, upvotes: 0 });

      const fresh = await Complaint.findById(complaint._id);
      expect(fresh.upvotes).toBe(fresh.upvotedBy.length);
    });

    it('requires authentication', async () => {
      const user = await makeUser();
      const complaint = await seedComplaint(user);
      const res = await request(app).patch(`/api/complaints/${complaint._id}/upvote`);
      expect(res.status).toBe(401);
    });
  });
});
