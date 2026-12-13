/**
 * Demo data seed for Phase 2 (wards, departments, staff users).
 *
 * Run with:  npm run seed:demo
 *
 * A small, self-contained sample for ONE demo city (Bengaluru) so that
 * $geoWithin auto-routing works end-to-end. Swap in real ward GeoJSON later.
 *
 * Staff passwords come from SEED_DEMO_PASSWORD (no default — consistent with
 * the admin seed). Existing users are left untouched (never auto-promoted).
 */

const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const mongoose = require('mongoose');
const Ward = require('../models/Ward');
const Department = require('../models/Department');
const User = require('../models/User');

// A closed square polygon (GeoJSON [lng, lat], counter-clockwise exterior ring).
const square = (cx, cy, d) => ({
  type: 'Polygon',
  coordinates: [
    [
      [cx - d, cy - d],
      [cx + d, cy - d],
      [cx + d, cy + d],
      [cx - d, cy + d],
      [cx - d, cy - d]
    ]
  ]
});

const WARDS = [
  { name: 'Ward 1 — Central', code: 'WARD-A', city: 'Bengaluru', boundary: square(77.59, 12.97, 0.02) },
  { name: 'Ward 2 — North', code: 'WARD-B', city: 'Bengaluru', boundary: square(77.59, 13.02, 0.02) },
  { name: 'Ward 3 — East', code: 'WARD-C', city: 'Bengaluru', boundary: square(77.64, 12.97, 0.02) }
];

const DEPARTMENTS = [
  { name: 'Roads & Infrastructure', code: 'ROADS', categories: ['pothole'] },
  { name: 'Sanitation', code: 'SANITATION', categories: ['garbage'] },
  { name: 'Water Supply', code: 'WATER', categories: ['water_leak'] },
  { name: 'Electrical', code: 'ELECTRICAL', categories: ['streetlight'] },
  { name: 'General Services', code: 'GENERAL', categories: ['other'] }
];

const run = async () => {
  if (!process.env.MONGO_URI) {
    console.error('✗ MONGO_URI is not set in server/.env');
    process.exit(1);
  }
  if (!process.env.SEED_DEMO_PASSWORD) {
    console.error('✗ SEED_DEMO_PASSWORD is not set. Refusing to seed demo staff with a default password.');
    console.error("  Example:  SEED_DEMO_PASSWORD='<strong>' npm run seed:demo");
    process.exit(1);
  }

  const password = process.env.SEED_DEMO_PASSWORD;

  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✓ Connected');

    // Wards & departments — upsert by code (safe to re-run).
    const wardDocs = {};
    for (const w of WARDS) {
      const doc = await Ward.findOneAndUpdate({ code: w.code }, w, { upsert: true, new: true });
      wardDocs[w.code] = doc;
    }
    const deptDocs = {};
    for (const d of DEPARTMENTS) {
      const doc = await Department.findOneAndUpdate({ code: d.code }, d, { upsert: true, new: true });
      deptDocs[d.code] = doc;
    }
    console.log(`✓ Seeded ${WARDS.length} wards and ${DEPARTMENTS.length} departments`);

    // Staff users — create only if missing (never modify an existing account).
    const staff = [
      { name: 'Demo Dept Head', email: 'head@demo.gov', role: 'dept_head', department: deptDocs.ROADS._id, wards: [wardDocs['WARD-A']._id, wardDocs['WARD-B']._id, wardDocs['WARD-C']._id] },
      { name: 'Demo Officer (Roads, Ward 1)', email: 'officer1@demo.gov', role: 'officer', department: deptDocs.ROADS._id, wards: [wardDocs['WARD-A']._id] },
      { name: 'Demo Officer (Sanitation, Ward 2)', email: 'officer2@demo.gov', role: 'officer', department: deptDocs.SANITATION._id, wards: [wardDocs['WARD-B']._id] },
      { name: 'Demo Citizen', email: 'citizen@demo.gov', role: 'citizen' }
    ];

    for (const s of staff) {
      const existing = await User.findOne({ email: s.email });
      if (existing) {
        console.log(`• ${s.email} already exists — left unchanged.`);
        continue;
      }
      await User.create({ ...s, password });
      console.log(`✓ Created ${s.role}: ${s.email}`);
    }

    console.log('\nDemo seed complete. Staff log in with SEED_DEMO_PASSWORD.');
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('✗ Demo seed failed:', err.message);
    try {
      await mongoose.disconnect();
    } catch {
      // ignore
    }
    process.exit(1);
  }
};

run();
