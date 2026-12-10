const { z } = require('zod');
const mongoose = require('mongoose');

const CATEGORIES = ['pothole', 'garbage', 'water_leak', 'streetlight', 'other'];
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
const ROLES = ['citizen', 'officer', 'dept_head', 'admin'];

const objectId = z
  .string()
  .refine((v) => mongoose.Types.ObjectId.isValid(v), { message: 'Invalid ID' });

const idParams = z.object({ id: objectId });

// ---- Auth ----
const register = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().toLowerCase().email('A valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  // Accepted but only honoured when ALLOW_ADMIN_REGISTRATION is enabled.
  role: z.enum(['citizen', 'admin']).optional()
});

const login = z.object({
  email: z.string().trim().toLowerCase().email('A valid email is required'),
  password: z.string().min(1, 'Password is required')
});

// ---- Complaints ----
// Body arrives as multipart/form-data, so every field is a string until coerced.
const createComplaint = z.object({
  title: z.string().trim().min(1, 'Title is required').max(200),
  description: z.string().trim().min(1, 'Description is required').max(2000),
  category: z
    .union([z.enum([...CATEGORIES, 'auto']), z.literal('')])
    .optional(),
  latitude: z.coerce
    .number({ invalid_type_error: 'Valid latitude is required' })
    .min(-90, 'Latitude out of range')
    .max(90, 'Latitude out of range'),
  longitude: z.coerce
    .number({ invalid_type_error: 'Valid longitude is required' })
    .min(-180, 'Longitude out of range')
    .max(180, 'Longitude out of range'),
  address: z.string().trim().max(500).optional().default('')
});

const listComplaintsQuery = z.object({
  category: z.enum(['all', ...CATEGORIES]).optional(),
  status: z.enum(['all', ...STATUSES]).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radius: z.coerce.number().positive().max(100000).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(500).default(50)
});

// ---- Admin ----
const updateStatus = z
  .object({
    status: z.enum(STATUSES, { errorMap: () => ({ message: 'Invalid status value' }) }),
    note: z.string().trim().max(500, 'Note cannot exceed 500 characters').optional().default('')
  })
  .refine((v) => !(v.status === 'rejected' && !v.note), {
    message: 'Rejection reason required',
    path: ['note']
  });

const markDuplicate = z.object({
  parentComplaintId: z
    .union([objectId, z.literal(''), z.null()])
    .optional()
});

// Lenient: the admin list/export routes build their own filter from these.
const adminListQuery = z
  .object({
    status: z.string().optional(),
    category: z.string().optional(),
    search: z.string().max(200).optional(),
    dateFrom: z.string().optional(),
    dateTo: z.string().optional(),
    sort: z.enum(['newest', 'oldest', 'severity', 'upvotes']).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional()
  })
  .passthrough();

// ---- Phase 2: workflow ----
const officerStatusUpdate = z.object({
  status: z.enum(STATUSES, { errorMap: () => ({ message: 'Invalid status value' }) }),
  note: z.string().trim().max(500, 'Note cannot exceed 500 characters').optional().default(''),
  // dept_head/admin may reassign while updating status
  assignedTo: z.union([objectId, z.null()]).optional()
});

const verifyComplaint = z.object({
  action: z.enum(['confirm', 'reopen'], {
    errorMap: () => ({ message: "action must be 'confirm' or 'reopen'" })
  }),
  note: z.string().trim().max(500).optional().default('')
});

const officerQueueQuery = z
  .object({
    status: z.enum(['all', ...STATUSES]).optional(),
    overdue: z.enum(['true', 'false']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20)
  })
  .passthrough();

// ---- Phase 2: super-admin configuration ----
const geoJsonPolygon = z.object({
  type: z.enum(['Polygon', 'MultiPolygon']),
  coordinates: z.array(z.any()).min(1)
});

const createWard = z.object({
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().min(1).max(40),
  city: z.string().trim().min(1).max(120),
  boundary: geoJsonPolygon
});

const createDepartment = z.object({
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().min(1).max(40),
  categories: z.array(z.enum(CATEGORIES)).min(1)
});

const setUserRole = z.object({
  role: z.enum(ROLES),
  department: z.union([objectId, z.null()]).optional(),
  wards: z.array(objectId).optional()
});

module.exports = {
  CATEGORIES,
  STATUSES,
  ROLES,
  idParams,
  register,
  login,
  createComplaint,
  listComplaintsQuery,
  updateStatus,
  markDuplicate,
  adminListQuery,
  officerStatusUpdate,
  verifyComplaint,
  officerQueueQuery,
  createWard,
  createDepartment,
  setUserRole
};
