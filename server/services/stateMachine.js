// Complaint status state machine. Any transition not expressed here is rejected
// for non-admin roles. `admin` (Super Admin) is an override role and may make
// any transition between two different valid statuses.

const VALID_STATUSES = [
  'pending',
  'in_review',
  'in_progress',
  'pending_verification',
  'reopened',
  'escalated',
  'resolved',
  'rejected'
];

// Legal transitions (the directed graph from the README lifecycle).
const TRANSITIONS = {
  pending: ['in_review', 'rejected'],
  in_review: ['in_progress', 'rejected', 'escalated'],
  in_progress: ['pending_verification', 'escalated', 'rejected'],
  pending_verification: ['resolved', 'reopened'],
  reopened: ['in_progress'],
  escalated: ['in_progress'],
  resolved: [],
  rejected: []
};

// Which transitions each non-admin role may perform, and the ownership gate.
const ROLE_RULES = {
  citizen: {
    requireOwner: true,
    pairs: [
      ['pending_verification', 'resolved'],
      ['pending_verification', 'reopened']
    ]
  },
  officer: {
    requireAssignee: true,
    pairs: [
      ['in_review', 'in_progress'],
      ['in_progress', 'pending_verification'],
      ['reopened', 'in_progress'],
      ['escalated', 'in_progress']
    ]
  },
  dept_head: {
    // Department-wide scope: no assignee requirement.
    pairs: [
      ['in_review', 'in_progress'],
      ['in_progress', 'pending_verification'],
      ['reopened', 'in_progress'],
      ['escalated', 'in_progress'],
      ['in_review', 'rejected'],
      ['in_progress', 'rejected']
    ]
  }
};

const isValidStatus = (s) => VALID_STATUSES.includes(s);

const hasPair = (pairs, from, to) => pairs.some((p) => p[0] === from && p[1] === to);

/**
 * Decide whether `role` may move a complaint from `from` to `to`.
 *
 * @param {object} ctx
 * @param {string} ctx.role
 * @param {string} ctx.from
 * @param {string} ctx.to
 * @param {boolean} [ctx.isOwner]     viewer is the complaint's reporter
 * @param {boolean} [ctx.isAssignee]  viewer is the assigned officer
 * @returns {{ ok: boolean, reason?: string }}
 */
const canTransition = ({ role, from, to, isOwner = false, isAssignee = false }) => {
  if (!isValidStatus(from) || !isValidStatus(to)) {
    return { ok: false, reason: 'Invalid status' };
  }
  if (from === to) {
    return { ok: false, reason: 'Complaint already has that status' };
  }

  // Super Admin override: any transition between distinct valid statuses.
  if (role === 'admin') {
    return { ok: true };
  }

  const rule = ROLE_RULES[role];
  if (!rule || !hasPair(rule.pairs, from, to)) {
    return { ok: false, reason: `A ${role} cannot move a complaint from ${from} to ${to}` };
  }
  if (rule.requireOwner && !isOwner) {
    return { ok: false, reason: 'Only the reporter can perform this action' };
  }
  if (rule.requireAssignee && !isAssignee) {
    return { ok: false, reason: 'Only the assigned officer can perform this action' };
  }
  return { ok: true };
};

/**
 * Throw a 400-style error (err.status = 400, err.expose = true) if the
 * transition is not allowed. Used in route handlers.
 */
const assertTransition = (ctx) => {
  const result = canTransition(ctx);
  if (!result.ok) {
    const err = new Error(result.reason);
    err.status = 400;
    err.expose = true;
    throw err;
  }
};

module.exports = { VALID_STATUSES, TRANSITIONS, canTransition, assertTransition };
