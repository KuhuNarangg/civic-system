const { ZodError } = require('zod');
const multer = require('multer');
const logger = require('../config/logger');

// 404 handler for unmatched routes.
const notFound = (req, res) => {
  res.status(404).json({ error: 'Route not found' });
};

// Centralised error handler — the single place that turns thrown/forwarded
// errors into JSON responses. Mount this last.
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  // Zod validation errors → 400 with field-level details.
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Validation failed',
      details: err.errors.map((e) => ({ path: e.path.join('.'), message: e.message }))
    });
  }

  // Multer upload errors (e.g. file too large, wrong field).
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: err.message });
  }

  // Mongoose validation / cast errors.
  if (err.name === 'ValidationError') {
    return res.status(400).json({ error: err.message });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid ID format' });
  }

  const status = err.status || err.statusCode || 500;
  if (status >= 500) {
    logger.error({ err, path: req.originalUrl, method: req.method }, 'Unhandled error');
  }

  res.status(status).json({ error: err.expose ? err.message : status >= 500 ? 'Internal server error' : err.message });
};

module.exports = { notFound, errorHandler };
