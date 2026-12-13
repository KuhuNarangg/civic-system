const request = require('supertest');
const app = require('../app');
const Complaint = require('../models/Complaint');
const Department = require('../models/Department');
const { dbscan, haversine } = require('../services/analyticsService');
const { makeUser, makeAdmin, authHeader } = require('./helpers');

describe('analyticsService.dbscan (pure)', () => {
  it('groups nearby points into a cluster and drops outliers', () => {
    const tight = [
      { lng: 77.59, lat: 12.97 },
      { lng: 77.5901, lat: 12.9701 },
      { lng: 77.5902, lat: 12.9699 }
    ];
    const outlier = [{ lng: 78.5, lat: 13.9 }];
    const clusters = dbscan([...tight, ...outlier], 200, 3);
    expect(clusters).toHaveLength(1);
    expect(clusters[0]).toHaveLength(3);
  });

  it('haversine returns ~0 for identical points', () => {
    expect(haversine(77.59, 12.97, 77.59, 12.97)).toBeCloseTo(0);
  });
});

describe('Analytics routes', () => {
  const near = (i) => ({
    type: 'Point',
    coordinates: [77.59 + i * 0.0001, 12.97 + i * 0.0001]
  });

  const seed = (reporter, overrides = {}) =>
    Complaint.create({
      title: 'c',
      description: 'd',
      category: 'pothole',
      location: near(0),
      reportedBy: reporter._id,
      ...overrides
    });

  it('GET /api/analytics/hotspots is public and returns a FeatureCollection', async () => {
    const reporter = await makeUser();
    await Promise.all([0, 1, 2].map((i) => seed(reporter, { location: near(i) })));

    const res = await request(app).get('/api/analytics/hotspots?eps=200&minPts=3');
    expect(res.status).toBe(200);
    expect(res.body.type).toBe('FeatureCollection');
    expect(res.body.features.length).toBeGreaterThanOrEqual(1);
    expect(res.body.features[0].properties.count).toBeGreaterThanOrEqual(3);
  });

  it('GET /api/analytics/public returns a resolution summary without auth', async () => {
    const reporter = await makeUser();
    await seed(reporter, { status: 'resolved' });
    await seed(reporter, { status: 'pending' });

    const res = await request(app).get('/api/analytics/public');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2);
    expect(res.body.resolved).toBe(1);
    expect(res.body.resolutionRate).toBe(50);
  });

  describe('GET /api/analytics/departments', () => {
    it('computes per-department totals and SLA compliance for staff', async () => {
      const admin = await makeAdmin();
      const reporter = await makeUser();
      const dept = await Department.create({ name: 'Roads', code: 'ROADS', categories: ['pothole'] });
      await seed(reporter, { department: dept._id, status: 'resolved', statusHistory: [{ status: 'resolved', changedAt: new Date() }] });
      await seed(reporter, { department: dept._id, status: 'escalated', slaBreached: true });

      const res = await request(app)
        .get('/api/analytics/departments')
        .set('Authorization', authHeader(admin));
      expect(res.status).toBe(200);
      expect(res.body.departments).toHaveLength(1);
      const row = res.body.departments[0];
      expect(row.total).toBe(2);
      expect(row.resolved).toBe(1);
      expect(row.breached).toBe(1);
      expect(row.slaCompliance).toBe(50);
    });

    it('forbids citizens (403)', async () => {
      const citizen = await makeUser();
      const res = await request(app)
        .get('/api/analytics/departments')
        .set('Authorization', authHeader(citizen));
      expect(res.status).toBe(403);
    });
  });

  describe('GET /api/analytics/leaderboard', () => {
    it('ranks citizens by civic points (10/report + 20/resolved), public', async () => {
      const top = await makeUser();
      const other = await makeUser();
      // top: 2 reports, 1 resolved → 2*10 + 1*20 = 40
      await seed(top, { status: 'resolved' });
      await seed(top, { status: 'pending' });
      // other: 1 report, 0 resolved → 10
      await seed(other, { status: 'pending' });

      const res = await request(app).get('/api/analytics/leaderboard');
      expect(res.status).toBe(200);
      expect(res.body.leaderboard[0].points).toBe(40);
      expect(res.body.leaderboard[0].total).toBe(2);
      expect(res.body.leaderboard[0].resolved).toBe(1);
      expect(res.body.leaderboard[1].points).toBe(10);
    });

    it('excludes staff/admin accounts', async () => {
      const officer = await makeUser({ role: 'officer' });
      await seed(officer, { status: 'pending' });
      const res = await request(app).get('/api/analytics/leaderboard');
      expect(res.body.leaderboard).toHaveLength(0);
    });
  });
});
