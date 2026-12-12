const express = require('express');
const mongoose = require('mongoose');
const Complaint = require('../models/Complaint');
const User = require('../models/User');
const auth = require('../middleware/auth');
const validate = require('../middleware/validate');
const { complaintLimiter } = require('../middleware/rateLimiter');
const { upload, uploadImage } = require('../config/cloudinary');
const { reverseGeocode } = require('../services/geocodeService');
const { processComplaint } = require('../services/aiWorker');
const { assertTransition } = require('../services/stateMachine');
const { writeAudit } = require('../services/auditService');
const { emitComplaintUpdate } = require('../socket');
const { createComplaint, listComplaintsQuery, idParams, verifyComplaint } = require('../validators');

const router = express.Router();

// GET /api/complaints/my - protected, current user's complaints
// (must be defined before /:id so 'my' is not interpreted as an ObjectId)
router.get('/my', auth, async (req, res, next) => {
  try {
    const complaints = await Complaint.find({ reportedBy: req.userId })
      .sort({ createdAt: -1 })
      .populate('reportedBy', 'name email');
    res.json({ complaints });
  } catch (err) {
    next(err);
  }
});

// POST /api/complaints - submit new complaint.
// Order matters: multer parses the multipart body into memory, THEN validate()
// checks it, and only after that do we upload to Cloudinary — so an invalid
// request never leaves an orphaned image behind.
//
// Classification, embedding, hashing, duplicate detection and routing all run
// asynchronously in the AI worker so the submit response returns immediately.
router.post(
  '/',
  auth,
  complaintLimiter,
  upload.single('image'),
  validate({ body: createComplaint }),
  async (req, res, next) => {
    try {
      const { title, description, category, latitude: lat, longitude: lng, address: clientAddress } = req.body;

      // Request is valid — safe to upload the image now.
      let imageUrl = '';
      if (req.file && req.file.buffer) {
        imageUrl = await uploadImage(req.file.buffer);
      }

      // Reverse geocode if no address provided
      let address = clientAddress || '';
      if (!address) {
        address = await reverseGeocode(lat, lng);
      }

      // Whether the AI worker should pick the category.
      const autoCategory = !category || category === 'auto' || category === '';

      const complaint = await Complaint.create({
        title,
        description,
        category: autoCategory ? 'other' : category,
        autoCategory,
        imageUrl,
        location: {
          type: 'Point',
          coordinates: [lng, lat]
        },
        address,
        reportedBy: req.userId,
        aiProcessed: false,
        aiStatus: 'queued',
        statusHistory: [
          {
            status: 'pending',
            changedAt: new Date(),
            note: 'Complaint submitted',
            changedBy: req.userId
          }
        ]
      });

      // Increment user's complaint count
      await User.findByIdAndUpdate(req.userId, { $inc: { complaintsCount: 1 } });

      // Kick off background AI processing (classify → embed → hash → dedup →
      // route). Non-blocking; the sweep retries anything that fails. Skipped
      // under test, where the worker is invoked deterministically.
      if (process.env.NODE_ENV !== 'test') {
        setImmediate(() => {
          processComplaint(complaint._id).catch(() => {});
        });
      }

      const populated = await Complaint.findById(complaint._id).populate('reportedBy', 'name');

      res.status(201).json({ complaint: populated });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/complaints - public, paginated list with filters
router.get('/', validate({ query: listComplaintsQuery }), async (req, res, next) => {
  try {
    const { category, status, lat, lng, radius, page, limit } = req.validatedQuery;
    const filter = {};

    if (category && category !== 'all') filter.category = category;
    if (status && status !== 'all') filter.status = status;

    // Geo-filter (radius in meters)
    if (lat !== undefined && lng !== undefined && radius !== undefined) {
      filter.location = {
        $nearSphere: {
          $geometry: { type: 'Point', coordinates: [lng, lat] },
          $maxDistance: radius
        }
      };
    }

    const skip = (page - 1) * limit;
    const [complaints, total] = await Promise.all([
      Complaint.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('reportedBy', 'name'),
      Complaint.countDocuments(filter)
    ]);

    res.json({
      complaints,
      count: complaints.length,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
      limit
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/complaints/:id - single complaint
router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid complaint ID' });
    }

    // Public endpoint: expose the reporter's name only, never their email.
    const complaint = await Complaint.findById(req.params.id)
      .populate('reportedBy', 'name')
      .populate('parentComplaintId', 'title status');

    if (!complaint) {
      return res.status(404).json({ error: 'Complaint not found' });
    }

    res.json({ complaint });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/complaints/:id/upvote - toggle upvote (atomic)
router.patch('/:id/upvote', auth, async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid complaint ID' });
    }

    const id = req.params.id;
    const userId = req.userId;

    // Toggle atomically with conditional $pull/$addToSet + $inc so concurrent
    // requests can't double-count or drift upvotes out of sync with upvotedBy.
    const removed = await Complaint.findOneAndUpdate(
      { _id: id, upvotedBy: userId },
      { $pull: { upvotedBy: userId }, $inc: { upvotes: -1 } },
      { new: true }
    );
    if (removed) {
      return res.json({ upvoted: false, upvotes: Math.max(0, removed.upvotes) });
    }

    const added = await Complaint.findOneAndUpdate(
      { _id: id, upvotedBy: { $ne: userId } },
      { $addToSet: { upvotedBy: userId }, $inc: { upvotes: 1 } },
      { new: true }
    );
    if (added) {
      return res.json({ upvoted: true, upvotes: added.upvotes });
    }

    // Neither branch matched → the complaint does not exist.
    return res.status(404).json({ error: 'Complaint not found' });
  } catch (err) {
    next(err);
  }
});

// POST /api/complaints/:id/verify - reporter confirms or reopens a resolution
router.post(
  '/:id/verify',
  auth,
  validate({ params: idParams, body: verifyComplaint }),
  async (req, res, next) => {
    try {
      const { action, note } = req.body;

      const complaint = await Complaint.findById(req.params.id);
      if (!complaint) return res.status(404).json({ error: 'Complaint not found' });

      // Only the reporter can verify their own complaint.
      if (String(complaint.reportedBy) !== String(req.userId)) {
        return res.status(403).json({ error: 'Only the reporter can verify this complaint' });
      }

      const from = complaint.status;
      const to = action === 'confirm' ? 'resolved' : 'reopened';
      assertTransition({ role: 'citizen', from, to, isOwner: true });

      complaint.status = to;
      complaint.verificationDueAt = null;
      complaint.statusHistory.push({
        status: to,
        changedAt: new Date(),
        note: note || (action === 'confirm' ? 'Citizen confirmed resolution' : 'Citizen reopened'),
        changedBy: req.userId
      });
      await complaint.save();

      await writeAudit({
        action: 'citizen_verify',
        actor: req.userId,
        complaint: complaint._id,
        fromStatus: from,
        toStatus: to,
        note
      });
      emitComplaintUpdate(complaint);

      res.json({ complaint });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
