const User = require('../models/User');

/**
 * Create the first admin user.
 *
 * This is NOT run on server startup — it is invoked only by the explicit
 * `scripts/seed.js` command (`npm run seed`).
 *
 * Credentials come entirely from environment variables — there are no
 * built-in defaults:
 *   SEED_ADMIN_EMAIL     (required)
 *   SEED_ADMIN_PASSWORD  (required)
 *   SEED_ADMIN_NAME      (optional, defaults to 'Admin')
 *
 * Behaviour:
 *   - Throws if SEED_ADMIN_EMAIL or SEED_ADMIN_PASSWORD is missing.
 *   - If a user with that email already exists, it is left untouched —
 *     an existing account is NEVER promoted to admin automatically.
 *   - Otherwise a new admin user is created (password hashed by the model).
 *
 * @returns {Promise<{created: boolean, email: string}>}
 */
const seedAdmin = async () => {
  const adminEmail = (process.env.SEED_ADMIN_EMAIL || '').toLowerCase().trim();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || '';
  const adminName = (process.env.SEED_ADMIN_NAME || 'Admin').trim();

  if (!adminEmail || !adminPassword) {
    throw new Error(
      'SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must both be set to seed an admin. ' +
        'No default credentials are provided.'
    );
  }
  if (adminPassword.length < 6) {
    throw new Error('SEED_ADMIN_PASSWORD must be at least 6 characters.');
  }

  const existing = await User.findOne({ email: adminEmail });
  if (existing) {
    // Never silently promote an existing account to admin.
    return { created: false, email: adminEmail };
  }

  await User.create({
    name: adminName,
    email: adminEmail,
    password: adminPassword,
    role: 'admin'
  });

  return { created: true, email: adminEmail };
};

module.exports = seedAdmin;
