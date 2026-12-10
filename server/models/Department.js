const mongoose = require('mongoose');

const CATEGORIES = ['pothole', 'garbage', 'water_leak', 'streetlight', 'other'];

// A department owns one or more complaint categories city-wide. Routing picks
// the department whose `categories` includes the complaint's category.
const departmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    code: { type: String, required: true, trim: true, uppercase: true, unique: true },
    categories: {
      type: [{ type: String, enum: CATEGORIES }],
      default: []
    }
  },
  { timestamps: true }
);

departmentSchema.index({ categories: 1 });

module.exports = mongoose.model('Department', departmentSchema);
