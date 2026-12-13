const express = require('express');
const auth = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const {
  getHotspots,
  departmentPerformance,
  publicSummary,
  leaderboard
} = require('../services/analyticsService');

const router = express.Router();

// GET /api/analytics/hotspots - DBSCAN clusters as GeoJSON (public)
router.get('/hotspots', async (req, res, next) => {
  try {
    const eps = Math.min(5000, Math.max(50, parseInt(req.query.eps, 10) || 200));
    const minPts = Math.min(20, Math.max(2, parseInt(req.query.minPts, 10) || 3));
    const clusters = await getHotspots({ eps, minPts });

    res.json({
      type: 'FeatureCollection',
      features: clusters.map((c) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: c.center },
        properties: { count: c.count, categories: c.categories }
      }))
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/analytics/public - transparency summary (public)
router.get('/public', async (req, res, next) => {
  try {
    res.json(await publicSummary());
  } catch (err) {
    next(err);
  }
});

// GET /api/analytics/leaderboard - top citizens by civic points (public)
router.get('/leaderboard', async (req, res, next) => {
  try {
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
    res.json({ leaderboard: await leaderboard(limit) });
  } catch (err) {
    next(err);
  }
});

// GET /api/analytics/departments - per-department performance (staff)
router.get('/departments', auth, requireRole('dept_head', 'admin'), async (req, res, next) => {
  try {
    res.json({ departments: await departmentPerformance() });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
