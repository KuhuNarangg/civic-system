const Complaint = require('../models/Complaint');
const AuditLog = require('../models/AuditLog');
const { computeDeadline, isOverdue, runSlaSweep, SLA_HOURS } = require('../services/slaService');
const { makeUser } = require('./helpers');

const HOUR = 60 * 60 * 1000;

const seed = async (reporter, overrides) =>
  Complaint.create({
    title: 'T',
    description: 'd',
    category: 'pothole',
    severity: 3,
    location: { type: 'Point', coordinates: [77.59, 12.97] },
    reportedBy: reporter._id,
    ...overrides
  });

describe('slaService', () => {
  describe('computeDeadline', () => {
    it('applies the per-severity SLA window', () => {
      const created = new Date('2026-01-01T00:00:00Z');
      for (const [severity, hours] of Object.entries(SLA_HOURS)) {
        const deadline = computeDeadline(created, Number(severity));
        expect(deadline.getTime() - created.getTime()).toBe(hours * HOUR);
      }
    });

    it('falls back to the medium SLA for an unknown severity', () => {
      const created = new Date('2026-01-01T00:00:00Z');
      expect(computeDeadline(created, 99).getTime() - created.getTime()).toBe(SLA_HOURS[3] * HOUR);
    });
  });

  describe('isOverdue', () => {
    const now = Date.now();
    it('is true for an active complaint past its deadline', () => {
      expect(isOverdue({ status: 'in_progress', deadlineAt: new Date(now - HOUR) }, now)).toBe(true);
    });
    it('is false before the deadline', () => {
      expect(isOverdue({ status: 'in_progress', deadlineAt: new Date(now + HOUR) }, now)).toBe(false);
    });
    it('is false for terminal/non-active statuses', () => {
      expect(isOverdue({ status: 'resolved', deadlineAt: new Date(now - HOUR) }, now)).toBe(false);
      expect(isOverdue({ status: 'escalated', deadlineAt: new Date(now - HOUR) }, now)).toBe(false);
    });
  });

  describe('runSlaSweep', () => {
    it('escalates overdue in_review/in_progress complaints and writes audit', async () => {
      const reporter = await makeUser();
      const now = Date.now();
      const overdue = await seed(reporter, {
        status: 'in_progress',
        deadlineAt: new Date(now - HOUR)
      });
      const onTime = await seed(reporter, {
        status: 'in_review',
        deadlineAt: new Date(now + HOUR)
      });

      const result = await runSlaSweep(now);
      expect(result.escalated).toBe(1);

      const escalated = await Complaint.findById(overdue._id);
      expect(escalated.status).toBe('escalated');
      expect(escalated.slaBreached).toBe(true);
      expect(escalated.escalatedAt).toBeTruthy();

      const untouched = await Complaint.findById(onTime._id);
      expect(untouched.status).toBe('in_review');

      const audit = await AuditLog.findOne({ complaint: overdue._id, action: 'sla_escalated' });
      expect(audit).not.toBeNull();
    });

    it('auto-resolves pending_verification complaints past the 72h window', async () => {
      const reporter = await makeUser();
      const now = Date.now();
      const stale = await seed(reporter, {
        status: 'pending_verification',
        verificationDueAt: new Date(now - HOUR)
      });
      const fresh = await seed(reporter, {
        status: 'pending_verification',
        verificationDueAt: new Date(now + HOUR)
      });

      const result = await runSlaSweep(now);
      expect(result.autoResolved).toBe(1);

      expect((await Complaint.findById(stale._id)).status).toBe('resolved');
      expect((await Complaint.findById(fresh._id)).status).toBe('pending_verification');

      const audit = await AuditLog.findOne({ complaint: stale._id, action: 'auto_resolved' });
      expect(audit).not.toBeNull();
    });

    it('does nothing when nothing is overdue', async () => {
      const reporter = await makeUser();
      await seed(reporter, { status: 'in_progress', deadlineAt: new Date(Date.now() + 5 * HOUR) });
      const result = await runSlaSweep(Date.now());
      expect(result).toEqual({ escalated: 0, autoResolved: 0 });
    });
  });
});
