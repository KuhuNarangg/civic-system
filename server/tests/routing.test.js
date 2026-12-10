const Ward = require('../models/Ward');
const Department = require('../models/Department');
const Complaint = require('../models/Complaint');
const AuditLog = require('../models/AuditLog');
const { routeComplaint, findWard } = require('../services/routingService');
const { makeUser } = require('./helpers');

// A square ward around Bengaluru central [77.59, 12.97].
const wardSquare = {
  type: 'Polygon',
  coordinates: [
    [
      [77.57, 12.95],
      [77.61, 12.95],
      [77.61, 12.99],
      [77.57, 12.99],
      [77.57, 12.95]
    ]
  ]
};

const seedGeo = async () => {
  const ward = await Ward.create({ name: 'Central', code: 'W-C', city: 'Bengaluru', boundary: wardSquare });
  const dept = await Department.create({ name: 'Roads', code: 'ROADS', categories: ['pothole'] });
  return { ward, dept };
};

const makeComplaint = async (reporter, lng, lat, category = 'pothole') =>
  Complaint.create({
    title: 'Test',
    description: 'desc',
    category,
    severity: 4,
    location: { type: 'Point', coordinates: [lng, lat] },
    reportedBy: reporter._id
  });

describe('routingService', () => {
  describe('findWard', () => {
    it('returns the ward containing a point', async () => {
      const { ward } = await seedGeo();
      const found = await findWard(77.59, 12.97);
      expect(found).not.toBeNull();
      expect(found.code).toBe(ward.code);
    });

    it('returns null for a point outside all wards', async () => {
      await seedGeo();
      const found = await findWard(0, 0);
      expect(found).toBeNull();
    });
  });

  describe('routeComplaint', () => {
    it('assigns ward, department, officer and deadline, and moves to in_review', async () => {
      const { ward, dept } = await seedGeo();
      const reporter = await makeUser();
      const officer = await makeUser({ role: 'officer', department: dept._id, wards: [ward._id] });

      const complaint = await makeComplaint(reporter, 77.59, 12.97);
      await routeComplaint(complaint);

      expect(String(complaint.ward)).toBe(String(ward._id));
      expect(String(complaint.department)).toBe(String(dept._id));
      expect(String(complaint.assignedTo)).toBe(String(officer._id));
      expect(complaint.deadlineAt).toBeInstanceOf(Date);
      expect(complaint.status).toBe('in_review');

      // Severity 4 → 72h deadline from creation.
      const expectedHours = (complaint.deadlineAt - complaint.createdAt) / (60 * 60 * 1000);
      expect(Math.round(expectedHours)).toBe(72);

      const audit = await AuditLog.findOne({ complaint: complaint._id, action: 'routed' });
      expect(audit).not.toBeNull();
    });

    it('leaves a complaint pending when the point is outside every ward and no dept matches', async () => {
      const reporter = await makeUser();
      // No wards/departments seeded at all.
      const complaint = await makeComplaint(reporter, 0, 0);
      await routeComplaint(complaint);

      expect(complaint.ward).toBeNull();
      expect(complaint.department).toBeNull();
      expect(complaint.status).toBe('pending');
      expect(complaint.deadlineAt).toBeNull();
    });

    it('routes to department even when no officer is available (dept head will pick up)', async () => {
      const { dept } = await seedGeo();
      const reporter = await makeUser();
      const complaint = await makeComplaint(reporter, 77.59, 12.97);
      await routeComplaint(complaint);

      expect(String(complaint.department)).toBe(String(dept._id));
      expect(complaint.assignedTo).toBeNull();
      expect(complaint.status).toBe('in_review');
    });
  });
});
