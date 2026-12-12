const express = require('express');
const Complaint = require('../models/Complaint');
const auth = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const validate = require('../middleware/validate');
const { upload, uploadImage } = require('../config/cloudinary');
const { assertTransition } = require('../services/stateMachine');
const { isOverdue, VERIFICATION_WINDOW_HOURS, ACTIVE_STATUSES } = require('../services/slaService');
const { writeAudit } = require('../services/auditService');
const { compareResolution } = require('../services/aiService');
const { emitComplaintUpdate } = require('../socket');
const { idParams, officerStatusUpdate, officerQueueQuery } = require('../validators');
const logger = require('../config/logger');

const router = express.Router();
router.use(auth, requireRole('officer', 'dept_head', 'admin'));

// Which complaints this staff member may see/act on.
//   admin     → everything
//   dept_head → their whole department
//   officer   → complaints assigned to them
const scopeFilter = (user) => {
  if (user.role === 'admin') return {};
  if (user.role === 'dept_head') return user.department ? { department: user.department } : { _id: null };
  return { assignedTo: user._id };
};

const isAssignee = (complaint, user) =>
  !!complaint.assignedTo && String(complaint.assignedTo) === String(user._id);

// GET /api/officer/queue - scoped, paginated queue with an overdue flag
router.get('/queue', validate({ query: officerQueueQuery }), async (req, res, next) => {
  try {
    const { status, overdue, page, limit } = req.validatedQuery;
    const filter = scopeFilter(req.user);
    if (status && status !== 'all') filter.status = status;

    const skip = (page - 1) * limit;
    const [docs, total] = await Promise.all([
      Complaint.find(filter)
        .sort({ deadlineAt: 1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('reportedBy', 'name')
        .populate('ward', 'name code')
        .populate('department', 'name code')
        .populate('assignedTo', 'name')
        .lean(),
      Complaint.countDocuments(filter)
    ]);

    const now = Date.now();
    let complaints = docs.map((c) => ({ ...c, overdue: isOverdue(c, now) }));
    if (overdue === 'true') complaints = complaints.filter((c) => c.overdue);

    res.json({ complaints, total, page, pages: Math.ceil(total / limit) || 1, limit });
  } catch (err) {
    next(err);
  }
});

// GET /api/officer/stats - counts within the staff member's scope
router.get('/stats', async (req, res, next) => {
  try {
    const filter = scopeFilter(req.user);
    const now = new Date();

    const [open, resolved, escalated, overdue] = await Promise.all([
      Complaint.countDocuments({ ...filter, status: { $in: ACTIVE_STATUSES } }),
      Complaint.countDocuments({ ...filter, status: 'resolved' }),
      Complaint.countDocuments({ ...filter, status: 'escalated' }),
      Complaint.countDocuments({
        ...filter,
        status: { $in: ACTIVE_STATUSES },
        deadlineAt: { $lt: now }
      })
    ]);

    res.json({ open, resolved, escalated, overdue });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/officer/complaints/:id/status - state-machine-validated transition
router.patch(
  '/complaints/:id/status',
  validate({ params: idParams, body: officerStatusUpdate }),
  async (req, res, next) => {
    try {
      const { status, note, assignedTo } = req.body;

      // pending_verification is only reachable by uploading proof.
      if (status === 'pending_verification') {
        return res.status(400).json({
          error: 'Upload an after-photo via the proof endpoint to request verification'
        });
      }

      const complaint = await Complaint.findById(req.params.id);
      if (!complaint) return res.status(404).json({ error: 'Complaint not found' });

      // Scope: officers may only act on complaints assigned to them.
      if (req.user.role === 'officer' && !isAssignee(complaint, req.user)) {
        return res.status(403).json({ error: 'This complaint is not assigned to you' });
      }

      const from = complaint.status;
      assertTransition({
        role: req.user.role,
        from,
        to: status,
        isAssignee: isAssignee(complaint, req.user)
      });

      // dept_head / admin may reassign while updating.
      if (assignedTo !== undefined && req.user.role !== 'officer') {
        complaint.assignedTo = assignedTo;
      }

      complaint.status = status;
      if (status === 'escalated') complaint.escalatedAt = new Date();
      complaint.statusHistory.push({ status, changedAt: new Date(), note, changedBy: req.user._id });
      await complaint.save();

      await writeAudit({
        action: 'status_change',
        actor: req.user._id,
        complaint: complaint._id,
        fromStatus: from,
        toStatus: status,
        note,
        meta: { by: req.user.role }
      });
      emitComplaintUpdate(complaint);

      res.json({ complaint });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/officer/complaints/:id/proof - upload after-photo → pending_verification
router.post(
  '/complaints/:id/proof',
  validate({ params: idParams }),
  upload.single('image'),
  async (req, res, next) => {
    try {
      const complaint = await Complaint.findById(req.params.id);
      if (!complaint) return res.status(404).json({ error: 'Complaint not found' });

      if (req.user.role === 'officer' && !isAssignee(complaint, req.user)) {
        return res.status(403).json({ error: 'This complaint is not assigned to you' });
      }

      // Validate the transition and the required photo BEFORE uploading.
      const from = complaint.status;
      assertTransition({
        role: req.user.role,
        from,
        to: 'pending_verification',
        isAssignee: isAssignee(complaint, req.user)
      });
      if (!req.file || !req.file.buffer) {
        return res.status(400).json({ error: 'A proof photo is required' });
      }

      const proofUrl = await uploadImage(req.file.buffer);

      complaint.proofImageUrl = proofUrl;
      complaint.status = 'pending_verification';
      complaint.verificationDueAt = new Date(Date.now() + VERIFICATION_WINDOW_HOURS * 60 * 60 * 1000);
      complaint.statusHistory.push({
        status: 'pending_verification',
        changedAt: new Date(),
        note: 'Proof of resolution uploaded',
        changedBy: req.user._id
      });
      await complaint.save();

      await writeAudit({
        action: 'proof_uploaded',
        actor: req.user._id,
        complaint: complaint._id,
        fromStatus: from,
        toStatus: 'pending_verification',
        meta: { proofImageUrl: proofUrl }
      });

      emitComplaintUpdate(complaint);

      // AI before/after comparison (non-blocking) when an original photo exists.
      if (complaint.imageUrl) {
        setImmediate(async () => {
          try {
            const check = await compareResolution(complaint.imageUrl, proofUrl);
            await Complaint.updateOne({ _id: complaint._id }, { $set: { resolutionCheck: check } });
          } catch (err) {
            logger.error({ err, complaint: complaint._id }, 'Resolution comparison failed');
          }
        });
      }

      res.json({ complaint });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
