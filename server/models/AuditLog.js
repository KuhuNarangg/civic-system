const mongoose = require('mongoose');

// Immutable record of every meaningful mutation: status changes, routing,
// reassignment, proof uploads, verify/reopen, SLA escalation and role changes.
const auditLogSchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    complaint: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', default: null },
    fromStatus: { type: String, default: null },
    toStatus: { type: String, default: null },
    note: { type: String, default: '' },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} }
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditLogSchema.index({ complaint: 1, createdAt: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
