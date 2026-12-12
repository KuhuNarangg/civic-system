const express = require('express');
const Complaint = require('../models/Complaint');
const User = require('../models/User');
const Ward = require('../models/Ward');
const Department = require('../models/Department');
const auth = require('../middleware/auth');
const isAdmin = require('../middleware/isAdmin');
const validate = require('../middleware/validate');
const {
  idParams,
  updateStatus,
  markDuplicate,
  adminListQuery,
  createWard,
  createDepartment,
  setUserRole
} = require('../validators');
const { sendStatusUpdateEmail } = require('../services/emailService');
const { assertTransition } = require('../services/stateMachine');
const { writeAudit } = require('../services/auditService');
const { emitComplaintUpdate } = require('../socket');
const logger = require('../config/logger');

const router = express.Router();
router.use(auth, isAdmin);

const VALID_STATUSES = ['pending', 'in_review', 'in_progress', 'resolved', 'rejected'];
const VALID_CATEGORIES = ['pothole', 'garbage', 'water_leak', 'streetlight', 'other'];

// Escape regex metacharacters so user search input can't crash Mongo
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const isValidDate = (v) => {
  const d = new Date(v);
  return !Number.isNaN(d.getTime());
};

/**
 * Build a Mongo filter from query params.
 * Supports: status, category, dateFrom, dateTo, search
 */
const buildFilter = (q) => {
  const filter = {};
  if (q.status && q.status !== 'all' && VALID_STATUSES.includes(q.status)) {
    filter.status = q.status;
  }
  if (q.category && q.category !== 'all' && VALID_CATEGORIES.includes(q.category)) {
    filter.category = q.category;
  }

  if ((q.dateFrom && isValidDate(q.dateFrom)) || (q.dateTo && isValidDate(q.dateTo))) {
    filter.createdAt = {};
    if (q.dateFrom && isValidDate(q.dateFrom)) {
      filter.createdAt.$gte = new Date(q.dateFrom);
    }
    if (q.dateTo && isValidDate(q.dateTo)) {
      const end = new Date(q.dateTo);
      end.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = end;
    }
  }

  if (q.search && typeof q.search === 'string' && q.search.trim()) {
    const term = escapeRegex(q.search.trim());
    filter.$or = [{ title: { $regex: term, $options: 'i' } }];
  }

  return filter;
};

const buildSort = (sortKey) => {
  switch (sortKey) {
    case 'oldest':
      return { createdAt: 1 };
    case 'severity':
      return { severity: -1, createdAt: -1 };
    case 'upvotes':
      return { upvotes: -1, createdAt: -1 };
    case 'newest':
    default:
      return { createdAt: -1 };
  }
};

// GET /api/admin/complaints - paginated list with filters
router.get('/complaints', validate({ query: adminListQuery }), async (req, res, next) => {
  try {
    const filter = buildFilter(req.query);
    const sort = buildSort(req.query.sort);

    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const skip = (page - 1) * limit;

    const [complaints, total] = await Promise.all([
      Complaint.find(filter)
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .populate('reportedBy', 'name email')
        .populate('parentComplaintId', 'title status'),
      Complaint.countDocuments(filter)
    ]);

    res.json({
      complaints,
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
      limit
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/admin/complaints/:id/status - update status + notify citizen
router.patch(
  '/complaints/:id/status',
  validate({ params: idParams, body: updateStatus }),
  async (req, res, next) => {
    try {
      const { status, note } = req.body;

      const complaint = await Complaint.findById(req.params.id).populate('reportedBy', 'name email');
      if (!complaint) {
        return res.status(404).json({ error: 'Complaint not found' });
      }

      const from = complaint.status;
      // Super Admin is the override role, but the transition still can't be a no-op.
      assertTransition({ role: 'admin', from, to: status });

      complaint.status = status;
      if (status === 'escalated') complaint.escalatedAt = new Date();
      complaint.statusHistory.push({
        status,
        changedAt: new Date(),
        note,
        changedBy: req.userId
      });

      await complaint.save();

      await writeAudit({
        action: 'status_change',
        actor: req.userId,
        complaint: complaint._id,
        fromStatus: from,
        toStatus: status,
        note,
        meta: { by: 'admin' }
      });
      emitComplaintUpdate(complaint);

      // Fire-and-forget email
      if (complaint.reportedBy && complaint.reportedBy.email) {
        sendStatusUpdateEmail({
          to: complaint.reportedBy.email,
          name: complaint.reportedBy.name,
          complaintId: complaint._id,
          title: complaint.title,
          status,
          note
        }).catch((err) => logger.error({ err }, 'Status-update email failed'));
      }

      res.json({ complaint });
    } catch (err) {
      next(err);
    }
  }
);

// PATCH /api/admin/complaints/:id/duplicate - manually mark/unmark duplicate
router.patch(
  '/complaints/:id/duplicate',
  validate({ params: idParams, body: markDuplicate }),
  async (req, res, next) => {
    try {
      const { parentComplaintId } = req.body;

      const complaint = await Complaint.findById(req.params.id);
      if (!complaint) return res.status(404).json({ error: 'Complaint not found' });

      if (parentComplaintId === null || parentComplaintId === '' || parentComplaintId === undefined) {
        // Unmark
        complaint.isDuplicate = false;
        complaint.parentComplaintId = null;
        await complaint.save();
        return res.json({ complaint });
      }

      if (parentComplaintId === req.params.id) {
        return res.status(400).json({ error: 'Cannot mark complaint as duplicate of itself' });
      }
      const parent = await Complaint.findById(parentComplaintId);
      if (!parent) return res.status(404).json({ error: 'Parent complaint not found' });

      complaint.isDuplicate = true;
      complaint.parentComplaintId = parent._id;

      // Count the duplicate's reporter as a supporter of the parent, keeping
      // upvotes and upvotedBy consistent (idempotent, atomic).
      await Promise.all([
        complaint.save(),
        Complaint.updateOne({ _id: parent._id }, [
          { $set: { upvotedBy: { $setUnion: ['$upvotedBy', [complaint.reportedBy]] } } },
          { $set: { upvotes: { $size: '$upvotedBy' } } }
        ])
      ]);

      res.json({ complaint });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/admin/stats - dashboard metrics (computed entirely with aggregation)
router.get('/stats', async (req, res, next) => {
  try {
    const now = Date.now();
    const oneWeekAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000);
    thirtyDaysAgo.setHours(0, 0, 0, 0);

    // Derive each resolved complaint's resolution timestamp from its
    // statusHistory without ever pulling documents into application memory.
    const resolvedAtField = {
      $let: {
        vars: {
          entries: {
            $filter: {
              input: { $ifNull: ['$statusHistory', []] },
              as: 'h',
              cond: { $eq: ['$$h.status', 'resolved'] }
            }
          }
        },
        in: { $ifNull: [{ $max: '$$entries.changedAt' }, '$updatedAt'] }
      }
    };

    const [facet] = await Complaint.aggregate([
      {
        $facet: {
          totals: [{ $count: 'count' }],
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          byCategory: [{ $group: { _id: '$category', count: { $sum: 1 } } }],
          resolvedThisWeek: [
            { $match: { status: 'resolved' } },
            { $addFields: { resolvedAt: resolvedAtField } },
            { $match: { resolvedAt: { $gte: oneWeekAgo } } },
            { $count: 'count' }
          ],
          avgResolution: [
            { $match: { status: 'resolved' } },
            { $addFields: { resolvedAt: resolvedAtField } },
            {
              $addFields: {
                days: { $divide: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 86400000] }
              }
            },
            { $match: { days: { $gte: 0 } } },
            { $group: { _id: null, avg: { $avg: '$days' } } }
          ],
          perDay: [
            { $match: { createdAt: { $gte: thirtyDaysAgo } } },
            {
              $group: {
                _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                count: { $sum: 1 }
              }
            },
            { $sort: { _id: 1 } }
          ]
        }
      }
    ]);

    const totalUsers = await User.countDocuments({ role: 'citizen' });

    const statusCounts = { pending: 0, in_review: 0, in_progress: 0, resolved: 0, rejected: 0 };
    (facet.byStatus || []).forEach((s) => {
      if (s._id in statusCounts) statusCounts[s._id] = s.count;
    });

    const categoryCounts = { pothole: 0, garbage: 0, water_leak: 0, streetlight: 0, other: 0 };
    (facet.byCategory || []).forEach((c) => {
      if (c._id in categoryCounts) categoryCounts[c._id] = c.count;
    });

    const total = facet.totals[0] ? facet.totals[0].count : 0;
    const resolvedThisWeek = facet.resolvedThisWeek[0] ? facet.resolvedThisWeek[0].count : 0;
    const avgResolutionDays = facet.avgResolution[0]
      ? Math.round(facet.avgResolution[0].avg * 10) / 10
      : 0;

    res.json({
      total,
      ...statusCounts,
      resolvedThisWeek,
      avgResolutionDays,
      byCategory: categoryCounts,
      perDay: (facet.perDay || []).map((d) => ({ date: d._id, count: d.count })),
      totalUsers
    });
  } catch (err) {
    next(err);
  }
});

// CSV escape helper
const csvEscape = (val) => {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
};

// GET /api/admin/export - download all complaints (filtered) as CSV
router.get('/export', validate({ query: adminListQuery }), async (req, res, next) => {
  try {
    const filter = buildFilter(req.query);
    const complaints = await Complaint.find(filter)
      .sort({ createdAt: -1 })
      .populate('reportedBy', 'name email')
      .lean();

    const headers = [
      'ID',
      'Title',
      'Category',
      'Severity',
      'Status',
      'Reporter Name',
      'Reporter Email',
      'Address',
      'Latitude',
      'Longitude',
      'Submitted Date',
      'Resolved Date',
      'Total Days',
      'Upvotes',
      'Is Duplicate'
    ];
    const rows = [headers.join(',')];

    complaints.forEach((c) => {
      const coords = c.location && c.location.coordinates ? c.location.coordinates : [null, null];
      const [lng, lat] = coords;
      const resolvedEntry = (c.statusHistory || [])
        .filter((h) => h.status === 'resolved')
        .sort((a, b) => new Date(b.changedAt) - new Date(a.changedAt))[0];
      const resolvedDate = resolvedEntry ? new Date(resolvedEntry.changedAt) : null;
      const totalDays = resolvedDate
        ? Math.round(((resolvedDate - new Date(c.createdAt)) / 86400000) * 10) / 10
        : '';

      const row = [
        String(c._id).slice(-6).toUpperCase(),
        c.title,
        c.category,
        c.severity,
        c.status,
        c.reportedBy ? c.reportedBy.name : '',
        c.reportedBy ? c.reportedBy.email : '',
        c.address || '',
        lat != null ? lat : '',
        lng != null ? lng : '',
        new Date(c.createdAt).toISOString(),
        resolvedDate ? resolvedDate.toISOString() : '',
        totalDays,
        c.upvotes || 0,
        c.isDuplicate ? 'Yes' : 'No'
      ];
      rows.push(row.map(csvEscape).join(','));
    });

    const filename = `complaints-${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(rows.join('\n'));
  } catch (err) {
    next(err);
  }
});

// ---- Super-Admin configuration: wards, departments, users ----

// GET /api/admin/wards
router.get('/wards', async (req, res, next) => {
  try {
    res.json({ wards: await Ward.find().sort({ code: 1 }) });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/wards
router.post('/wards', validate({ body: createWard }), async (req, res, next) => {
  try {
    const ward = await Ward.create(req.body);
    res.status(201).json({ ward });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: 'Ward code already exists' });
    next(err);
  }
});

// GET /api/admin/departments
router.get('/departments', async (req, res, next) => {
  try {
    res.json({ departments: await Department.find().sort({ code: 1 }) });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/departments
router.post('/departments', validate({ body: createDepartment }), async (req, res, next) => {
  try {
    const department = await Department.create(req.body);
    res.status(201).json({ department });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: 'Department code already exists' });
    next(err);
  }
});

// GET /api/admin/users
router.get('/users', async (req, res, next) => {
  try {
    const users = await User.find()
      .select('name email role department wards createdAt')
      .populate('department', 'name code')
      .populate('wards', 'name code')
      .sort({ createdAt: -1 });
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/admin/users/:id/role - assign role + department + wards
router.patch(
  '/users/:id/role',
  validate({ params: idParams, body: setUserRole }),
  async (req, res, next) => {
    try {
      const { role, department, wards } = req.body;

      const user = await User.findById(req.params.id);
      if (!user) return res.status(404).json({ error: 'User not found' });

      const previousRole = user.role;
      user.role = role;
      // Staff get a department/wards; citizens/admins are cleared of them.
      if (role === 'officer' || role === 'dept_head') {
        if (department !== undefined) user.department = department;
        if (wards !== undefined) user.wards = wards;
      } else {
        user.department = null;
        user.wards = [];
      }
      await user.save();

      await writeAudit({
        action: 'role_change',
        actor: req.userId,
        note: `${previousRole} -> ${role}`,
        meta: { user: String(user._id), role }
      });

      res.json({ user });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
