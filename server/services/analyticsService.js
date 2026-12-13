const Complaint = require('../models/Complaint');

// Great-circle distance in metres.
const haversine = (lng1, lat1, lng2, lat2) => {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
};

/**
 * DBSCAN over geo points. `points` = [{ lng, lat, ... }]. Returns an array of
 * clusters (each an array of the member points); noise is dropped.
 */
const dbscan = (points, eps, minPts) => {
  const n = points.length;
  const labels = new Array(n).fill(undefined); // undefined=unvisited, -1=noise, >=0 cluster
  const regionQuery = (i) => {
    const res = [];
    for (let j = 0; j < n; j += 1) {
      if (j !== i && haversine(points[i].lng, points[i].lat, points[j].lng, points[j].lat) <= eps) {
        res.push(j);
      }
    }
    return res;
  };

  let clusterId = -1;
  for (let i = 0; i < n; i += 1) {
    if (labels[i] !== undefined) continue;
    const neighbors = regionQuery(i);
    if (neighbors.length + 1 < minPts) {
      labels[i] = -1;
      continue;
    }
    clusterId += 1;
    labels[i] = clusterId;
    const queue = [...neighbors];
    for (let k = 0; k < queue.length; k += 1) {
      const j = queue[k];
      if (labels[j] === -1) labels[j] = clusterId;
      if (labels[j] !== undefined) continue;
      labels[j] = clusterId;
      const next = regionQuery(j);
      if (next.length + 1 >= minPts) queue.push(...next);
    }
  }

  const clusters = {};
  for (let i = 0; i < n; i += 1) {
    if (labels[i] >= 0) {
      (clusters[labels[i]] = clusters[labels[i]] || []).push(points[i]);
    }
  }
  return Object.values(clusters);
};

/** Cluster open complaints into hotspots. */
const getHotspots = async ({ eps = 200, minPts = 3 } = {}) => {
  const docs = await Complaint.find({ status: { $ne: 'rejected' }, isSpam: { $ne: true } })
    .select('location category')
    .lean();

  const points = docs
    .filter((d) => d.location && Array.isArray(d.location.coordinates))
    .map((d) => ({ lng: d.location.coordinates[0], lat: d.location.coordinates[1], category: d.category }));

  return dbscan(points, eps, minPts).map((members) => {
    const lng = members.reduce((s, p) => s + p.lng, 0) / members.length;
    const lat = members.reduce((s, p) => s + p.lat, 0) / members.length;
    const categories = {};
    members.forEach((p) => {
      categories[p.category] = (categories[p.category] || 0) + 1;
    });
    return { count: members.length, center: [lng, lat], categories };
  });
};

// Per-department totals, SLA compliance and average resolution time.
const departmentPerformance = async () => {
  const resolvedAt = {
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
      in: { $max: '$$entries.changedAt' }
    }
  };

  return Complaint.aggregate([
    { $match: { department: { $ne: null } } },
    { $addFields: { resolvedAt } },
    {
      $group: {
        _id: '$department',
        total: { $sum: 1 },
        resolved: { $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } },
        breached: { $sum: { $cond: ['$slaBreached', 1, 0] } },
        resolutionDaysSum: {
          $sum: {
            $cond: [
              { $and: [{ $eq: ['$status', 'resolved'] }, { $ne: ['$resolvedAt', null] }] },
              { $divide: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 86400000] },
              0
            ]
          }
        }
      }
    },
    { $lookup: { from: 'departments', localField: '_id', foreignField: '_id', as: 'dept' } },
    { $unwind: '$dept' },
    {
      $project: {
        _id: 0,
        department: '$dept.name',
        code: '$dept.code',
        total: 1,
        resolved: 1,
        breached: 1,
        avgResolutionDays: {
          $cond: [{ $gt: ['$resolved', 0] }, { $round: [{ $divide: ['$resolutionDaysSum', '$resolved'] }, 1] }, 0]
        },
        slaCompliance: {
          $cond: [
            { $gt: ['$total', 0] },
            { $round: [{ $multiply: [{ $divide: [{ $subtract: ['$total', '$breached'] }, '$total'] }, 100] }, 0] },
            100
          ]
        }
      }
    },
    { $sort: { total: -1 } }
  ]);
};

// Public transparency summary.
const publicSummary = async () => {
  const [facet] = await Complaint.aggregate([
    {
      $facet: {
        total: [{ $count: 'c' }],
        resolved: [{ $match: { status: 'resolved' } }, { $count: 'c' }],
        byCategory: [{ $group: { _id: '$category', count: { $sum: 1 } } }]
      }
    }
  ]);
  const total = facet.total[0] ? facet.total[0].c : 0;
  const resolved = facet.resolved[0] ? facet.resolved[0].c : 0;
  const byCategory = {};
  facet.byCategory.forEach((c) => {
    byCategory[c._id] = c.count;
  });
  return {
    total,
    resolved,
    resolutionRate: total > 0 ? Math.round((resolved / total) * 100) : 0,
    byCategory
  };
};

// Civic-points leaderboard: 10 points per report + 20 per resolved report.
// Citizens only.
const leaderboard = async (limit = 10) =>
  Complaint.aggregate([
    {
      $group: {
        _id: '$reportedBy',
        total: { $sum: 1 },
        resolved: { $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } }
      }
    },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
    { $unwind: '$user' },
    { $match: { 'user.role': 'citizen' } },
    {
      $project: {
        _id: 0,
        name: '$user.name',
        total: 1,
        resolved: 1,
        points: { $add: [{ $multiply: ['$total', 10] }, { $multiply: ['$resolved', 20] }] }
      }
    },
    { $sort: { points: -1, total: -1 } },
    { $limit: limit }
  ]);

module.exports = {
  haversine,
  dbscan,
  getHotspots,
  departmentPerformance,
  publicSummary,
  leaderboard
};
