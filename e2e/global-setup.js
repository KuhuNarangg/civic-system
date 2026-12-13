const path = require('path');
const { execSync } = require('child_process');

// Seed a known admin + the demo data (wards, departments, staff, citizen) into
// the same Mongo the API uses, so the specs have deterministic logins.
module.exports = async () => {
  const serverDir = path.resolve(__dirname, '..', 'server');
  const env = {
    ...process.env,
    MONGO_URI: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/civic_e2e',
    SEED_ADMIN_EMAIL: process.env.SEED_ADMIN_EMAIL || 'admin@demo.gov',
    SEED_ADMIN_PASSWORD: process.env.SEED_ADMIN_PASSWORD || 'Admin@12345',
    SEED_DEMO_PASSWORD: process.env.SEED_DEMO_PASSWORD || 'Demo@12345'
  };
  execSync('npm run seed', { cwd: serverDir, env, stdio: 'inherit' });
  execSync('npm run seed:demo', { cwd: serverDir, env, stdio: 'inherit' });
};
