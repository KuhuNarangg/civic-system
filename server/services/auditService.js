const AuditLog = require('../models/AuditLog');
const logger = require('../config/logger');

/**
 * Append an immutable audit record. Never throws into the caller — audit
 * failures are logged but must not break the mutation that triggered them.
 *
 * @param {object} entry
 * @param {string} entry.action          e.g. 'status_change', 'routed', 'proof_uploaded'
 * @param {object} [entry.actor]         User id performing the action (null = system)
 * @param {object} [entry.complaint]     Complaint id
 * @param {string} [entry.fromStatus]
 * @param {string} [entry.toStatus]
 * @param {string} [entry.note]
 * @param {object} [entry.meta]
 */
const writeAudit = async (entry) => {
  try {
    await AuditLog.create({
      action: entry.action,
      actor: entry.actor || null,
      complaint: entry.complaint || null,
      fromStatus: entry.fromStatus || null,
      toStatus: entry.toStatus || null,
      note: entry.note || '',
      meta: entry.meta || {}
    });
  } catch (err) {
    logger.error({ err, action: entry.action }, 'Failed to write audit log');
  }
};

module.exports = { writeAudit };
