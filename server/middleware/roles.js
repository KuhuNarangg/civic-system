/**
 * Role-based access control. Use after the `auth` middleware (which sets
 * req.user). `requireRole('officer', 'dept_head', 'admin')` allows any of the
 * listed roles; everyone else gets 403.
 */
const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ error: 'Insufficient permissions' });
  }
  next();
};

// Staff = anyone who works complaints (not citizens).
const STAFF_ROLES = ['officer', 'dept_head', 'admin'];

module.exports = { requireRole, STAFF_ROLES };
