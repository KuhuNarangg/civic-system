const mongoose = require('mongoose');

const STATUSES = [
  'pending',
  'in_review',
  'in_progress',
  'pending_verification',
  'reopened',
  'escalated',
  'resolved',
  'rejected'
];

const statusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: STATUSES,
      required: true
    },
    changedAt: { type: Date, default: Date.now },
    note: { type: String, default: '' },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  },
  { _id: false }
);

const complaintSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      maxlength: 200
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      maxlength: 2000
    },
    category: {
      type: String,
      enum: ['pothole', 'garbage', 'water_leak', 'streetlight', 'other'],
      default: 'other'
    },
    status: {
      type: String,
      enum: STATUSES,
      default: 'pending',
      index: true
    },
    severity: {
      type: Number,
      min: 1,
      max: 5,
      default: 3
    },
    severityReason: { type: String, default: '' },
    priorityNote: { type: String, default: '' },
    imageUrl: { type: String, default: '' },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point'
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        required: true,
        validate: {
          validator: function (v) {
            return Array.isArray(v) && v.length === 2;
          },
          message: 'Coordinates must be [longitude, latitude]'
        }
      }
    },
    address: { type: String, default: '' },
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    upvotes: { type: Number, default: 0 },
    upvotedBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],
    statusHistory: [statusHistorySchema],
    isDuplicate: { type: Boolean, default: false },
    parentComplaintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      default: null
    },
    aiProcessed: { type: Boolean, default: false },

    // ---- Phase 2: routing, assignment, SLA and proof-of-resolution ----
    ward: { type: mongoose.Schema.Types.ObjectId, ref: 'Ward', default: null },
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', default: null },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    // SLA deadline derived from severity at routing time.
    deadlineAt: { type: Date, default: null },
    slaBreached: { type: Boolean, default: false },
    escalatedAt: { type: Date, default: null },
    // Officer uploads an "after" photo to move a complaint to pending_verification.
    proofImageUrl: { type: String, default: '' },
    // Citizen has until this time to confirm/reopen; otherwise auto-resolved.
    verificationDueAt: { type: Date, default: null },

    // ---- Phase 3: AI & Intelligence ----
    // Lifecycle of background AI processing (classify + embed + hash + dedup + route).
    aiStatus: {
      type: String,
      enum: ['queued', 'processing', 'done', 'failed'],
      default: 'queued'
    },
    // When true, the AI worker sets the category; when false the citizen chose
    // a specific category at submit and it must be preserved.
    autoCategory: { type: Boolean, default: true },
    // Text embedding for similarity-based duplicate detection (excluded from
    // default query payloads — it is large).
    embedding: { type: [Number], default: undefined, select: false },
    // Perceptual (average) hash of the report photo, for image similarity.
    imageHash: { type: String, default: '' },
    // Multi-signal duplicate score recorded when a parent is detected.
    duplicateScore: { type: Number, default: null },
    // Spam / irrelevant-image flag raised by the classifier (kept pending for
    // admin review rather than auto-rejected).
    isSpam: { type: Boolean, default: false },
    spamReason: { type: String, default: '' },
    // AI before/after comparison of the resolution proof.
    resolutionCheck: {
      resolved: { type: Boolean, default: null },
      confidence: { type: Number, default: null },
      note: { type: String, default: '' }
    }
  },
  {
    timestamps: true
  }
);

// 2dsphere index for geo queries
complaintSchema.index({ location: '2dsphere' });
complaintSchema.index({ category: 1, status: 1 });
complaintSchema.index({ reportedBy: 1, createdAt: -1 });
// Officer queue and SLA sweep access paths.
complaintSchema.index({ assignedTo: 1, status: 1 });
complaintSchema.index({ department: 1, status: 1 });
complaintSchema.index({ status: 1, deadlineAt: 1 });
// Background AI worker sweep.
complaintSchema.index({ aiStatus: 1 });

const Complaint = mongoose.model('Complaint', complaintSchema);
Complaint.STATUSES = STATUSES;

module.exports = Complaint;
