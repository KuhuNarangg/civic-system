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

module.exports = {
  SLA_HOURS,
  VERIFICATION_WINDOW_HOURS,
  ACTIVE_STATUSES,
  computeDeadline,
  isOverdue
};
