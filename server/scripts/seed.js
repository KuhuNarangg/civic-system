/**
 * Standalone admin seed script.
 *
 * Run with:  npm run seed   (from the server/ folder)
 *            node scripts/seed.js
 *
 * Credentials come exclusively from environment variables — there are no
 * defaults. The script refuses to run without SEED_ADMIN_PASSWORD:
 *
 *   SEED_ADMIN_EMAIL     (required)
 *   SEED_ADMIN_PASSWORD  (required)
 *   SEED_ADMIN_NAME      (optional, defaults to 'Admin')
 *
 * Example:
 *   SEED_ADMIN_EMAIL=you@example.com SEED_ADMIN_PASSWORD='<strong>' npm run seed
 */

const path = require('path');
const dotenv = require('dotenv');

// Load .env from the server/ folder (one level up)
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const mongoose = require('mongoose');
const seedAdmin = require('../utils/seedAdmin');

const run = async () => {
  if (!process.env.MONGO_URI) {
    console.error('✗ MONGO_URI is not set in server/.env');
    process.exit(1);
  }
  if (!process.env.SEED_ADMIN_PASSWORD) {
    console.error('✗ SEED_ADMIN_PASSWORD is not set. Refusing to seed with a default password.');
    console.error('  Example:');
    console.error("    SEED_ADMIN_EMAIL=you@example.com SEED_ADMIN_PASSWORD='<strong>' npm run seed");
    process.exit(1);
  }

  try {
    console.log('Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✓ Connected');

    const result = await seedAdmin();

    if (result.created) {
      console.log(`✓ Admin created: ${result.email}`);
      console.log('  → Login at /login with the password you provided, then change it.');
    } else {
      console.log(`• A user with ${result.email} already exists — left unchanged.`);
      console.log('  (Existing accounts are never auto-promoted to admin.)');
    }

    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error('✗ Seed failed:', err.message);
    try {
      await mongoose.disconnect();
    } catch {
      // ignore
    }
    process.exit(1);
  }
};

run();
