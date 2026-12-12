// SLA policy per severity (README table). Hours from complaint creation.
//   5 Critical → 24h · 4 High → 72h (3d) · 3 Medium → 120h (5d)
//   2 Low → 168h (7d) · 1 Minor → 336h (14d)
const SLA_HOURS = { 5: 24, 4: 72, 3: 120, 2: 168, 1: 336 };

// Hours a citizen has to confirm/reopen a pending_verification complaint
// before it is auto-resolved.
const VERIFICATION_WINDOW_HOURS = 72;

const HOUR_MS = 60 * 60 * 1000;

// Statuses that are actively being worked and therefore subject to an SLA.
const ACTIVE_STATUSES = ['in_review', 'in_progress', 'reopened'];

/**
 * Deadline = createdAt + SLA(severity). Falls back to the medium (3) SLA for
 * an out-of-range severity.
 * @returns {Date}
 */
const computeDeadline = (createdAt, severity) => {
  const base = new Date(createdAt).getTime();
  const hours = SLA_HOURS[severity] || SLA_HOURS[3];
  return new Date(base + hours * HOUR_MS);
};

/**
 * True when an actively-worked complaint has passed its deadline.
 * Pure — pass `now` for deterministic tests.
 */
const isOverdue = (complaint, now = Date.now()) => {
  if (!complaint || !complaint.deadlineAt) return false;
  if (!ACTIVE_STATUSES.includes(complaint.status)) return false;
  return new Date(complaint.deadlineAt).getTime() < new Date(now).getTime();
};

// Statuses eligible for SLA escalation (reopened must first return to in_progress).
const ESCALATABLE_STATUSES = ['in_review', 'in_progress'];

/**
 * One SLA pass:
 *   (a) escalate in_review/in_progress complaints past their deadline, and
 *   (b) auto-resolve pending_verification complaints whose 72h window elapsed.
 * Writes an audit row per change. Pass `now` for deterministic tests.
 *
 * @returns {Promise<{ escalated: number, autoResolved: number }>}
 */
const runSlaSweep = async (now = Date.now()) => {
  // Required lazily to avoid a model/service require cycle at load time.
  const Complaint = require('../models/Complaint');
  const { writeAudit } = require('./auditService');
  const { emitComplaintUpdate } = require('../socket');
  const nowDate = new Date(now);

  let escalated = 0;
  let autoResolved = 0;

  // (a) SLA breaches → escalated
  const overdue = await Complaint.find({
    status: { $in: ESCALATABLE_STATUSES },
    deadlineAt: { $ne: null, $lt: nowDate }
  });
  for (const c of overdue) {
    const from = c.status;
    c.status = 'escalated';
    c.slaBreached = true;
    c.escalatedAt = nowDate;
    c.statusHistory.push({
      status: 'escalated',
      changedAt: nowDate,
      note: 'SLA deadline breached — auto-escalated',
      changedBy: null
    });
    await c.save();
    await writeAudit({
      action: 'sla_escalated',
      complaint: c._id,
      fromStatus: from,
      toStatus: 'escalated',
      note: 'Auto-escalation'
    });
    emitComplaintUpdate(c);
    escalated += 1;
  }

  // (b) No citizen response within the verification window → resolved
  const unverified = await Complaint.find({
    status: 'pending_verification',
    verificationDueAt: { $ne: null, $lt: nowDate }
  });
  for (const c of unverified) {
    c.status = 'resolved';
    c.verificationDueAt = null;
    c.statusHistory.push({
      status: 'resolved',
      changedAt: nowDate,
      note: 'Auto-resolved — no citizen response within the verification window',
      changedBy: null
    });
    await c.save();
    await writeAudit({
      action: 'auto_resolved',
      complaint: c._id,
      fromStatus: 'pending_verification',
      toStatus: 'resolved',
      note: 'Auto-resolution'
    });
    emitComplaintUpdate(c);
    autoResolved += 1;
  }

  return { escalated, autoResolved };
};

/**
 * Start the in-process SLA scheduler. Returns the interval timer. Call once,
 * from the server entrypoint only (never under test / inside app.js).
 */
const startSlaScheduler = () => {
  const logger = require('../config/logger');
  const intervalMs = parseInt(process.env.SLA_SWEEP_INTERVAL_MS || '60000', 10);
  logger.info(`SLA scheduler started (every ${intervalMs}ms)`);
  const timer = setInterval(() => {
    runSlaSweep().catch((err) => logger.error({ err }, 'SLA sweep failed'));
  }, intervalMs);
  // Don't keep the event loop alive solely for the sweep.
  if (timer.unref) timer.unref();
  return timer;
};

module.exports = {
  SLA_HOURS,
  VERIFICATION_WINDOW_HOURS,
  ACTIVE_STATUSES,
  ESCALATABLE_STATUSES,
  computeDeadline,
  isOverdue,
  runSlaSweep,
  startSlaScheduler
};
