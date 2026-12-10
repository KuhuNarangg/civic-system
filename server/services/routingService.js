const Ward = require('../models/Ward');
const Department = require('../models/Department');
const User = require('../models/User');
const { computeDeadline } = require('./slaService');
const { writeAudit } = require('./auditService');
const logger = require('../config/logger');

/**
 * Find the ward whose boundary contains the given point.
 * @param {number} lng
 * @param {number} lat
 * @returns {Promise<Ward|null>}
 */
const findWard = (lng, lat) =>
  Ward.findOne({
    boundary: {
      $geoIntersects: { $geometry: { type: 'Point', coordinates: [lng, lat] } }
    }
  });

/** Department that owns this complaint category. */
const findDepartment = (category) => Department.findOne({ categories: category });

/**
 * Pick an officer in the department who covers the ward. Falls back to any
 * officer in the department. Returns null if none exist (→ dept head handles it).
 */
const pickOfficer = async (departmentId, wardId) => {
  if (!departmentId) return null;
  let officer = null;
  if (wardId) {
    officer = await User.findOne({ role: 'officer', department: departmentId, wards: wardId });
  }
  if (!officer) {
    officer = await User.findOne({ role: 'officer', department: departmentId });
  }
  return officer;
};

/**
 * Route a freshly-created complaint: resolve ward → department → officer, set
 * the SLA deadline and move pending → in_review. Mutates and saves the doc.
 * Unroutable complaints (outside all wards, or no matching department) stay
 * `pending` for a dept head / admin to handle manually.
 *
 * @param {Complaint} complaint  mongoose document
 * @returns {Promise<Complaint>}
 */
const routeComplaint = async (complaint) => {
  try {
    const [lng, lat] = complaint.location.coordinates;
    const ward = await findWard(lng, lat);
    const department = await findDepartment(complaint.category);

    if (ward) complaint.ward = ward._id;
    if (department) complaint.department = department._id;

    const officer = department ? await pickOfficer(department._id, ward ? ward._id : null) : null;
    if (officer) complaint.assignedTo = officer._id;

    // Only auto-advance if we actually have somewhere to route it.
    if (department) {
      complaint.deadlineAt = computeDeadline(complaint.createdAt, complaint.severity);
      if (complaint.status === 'pending') {
        complaint.status = 'in_review';
        complaint.statusHistory.push({
          status: 'in_review',
          changedAt: new Date(),
          note: 'Auto-routed',
          changedBy: null
        });
      }
    }

    await complaint.save();

    await writeAudit({
      action: 'routed',
      complaint: complaint._id,
      toStatus: complaint.status,
      note: 'Auto-routing',
      meta: {
        ward: ward ? ward.code : null,
        department: department ? department.code : null,
        assignedTo: officer ? String(officer._id) : null
      }
    });
  } catch (err) {
    // Routing must never block complaint creation.
    logger.error({ err, complaint: complaint._id }, 'Auto-routing failed');
  }
  return complaint;
};

module.exports = { findWard, findDepartment, pickOfficer, routeComplaint };
