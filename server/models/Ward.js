const mongoose = require('mongoose');

// A ward is an administrative boundary (GeoJSON polygon). Complaints are routed
// to a ward via a $geoIntersects point-in-polygon query against `boundary`.
const wardSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    code: { type: String, required: true, trim: true, uppercase: true, unique: true },
    city: { type: String, required: true, trim: true, maxlength: 120 },
    boundary: {
      type: {
        type: String,
        enum: ['Polygon', 'MultiPolygon'],
        required: true
      },
      coordinates: {
        // Polygon: [[[lng, lat], ...]]  — GeoJSON order is [longitude, latitude]
        type: Array,
        required: true
      }
    }
  },
  { timestamps: true }
);

// 2dsphere index enables $geoIntersects point-in-polygon lookups.
wardSchema.index({ boundary: '2dsphere' });

module.exports = mongoose.model('Ward', wardSchema);
