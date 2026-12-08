const request = require('supertest');
const app = require('../app');
const { makeUser, makeAdmin, authHeader } = require('./helpers');
const Complaint = require('../models/Complaint');

describe('Validation errors', () => {
  it('rejects registration with an invalid email', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Al', email: 'not-an-email', password: 'secret123' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
    expect(Array.isArray(res.body.details)).toBe(true);
  });

  it('rejects registration with a short password', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Alice', email: 'a@test.com', password: '123' });
    expect(res.status).toBe(400);
  });

  it('rejects login without a password', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'a@test.com' });
    expect(res.status).toBe(400);
  });

  it('rejects a complaint missing its description', async () => {
    const user = await makeUser();
    const res = await request(app)
      .post('/api/complaints')
      .set('Authorization', authHeader(user))
      .field('title', 'Only a title')
      .field('latitude', '28.6')
      .field('longitude', '77.2');
    expect(res.status).toBe(400);
  });

  it('rejects an invalid admin status value', async () => {
    const admin = await makeAdmin();
    const reporter = await makeUser();
    const complaint = await Complaint.create({
      title: 'x',
      description: 'y',
      category: 'pothole',
      location: { type: 'Point', coordinates: [77.2, 28.6] },
      reportedBy: reporter._id
    });

    const res = await request(app)
      .patch(`/api/admin/complaints/${complaint._id}/status`)
      .set('Authorization', authHeader(admin))
      .send({ status: 'not-a-real-status' });
    expect(res.status).toBe(400);
  });

  it('returns 404 for an unknown route', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
  });
});
