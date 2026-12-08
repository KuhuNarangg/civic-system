const seedAdmin = require('../utils/seedAdmin');
const User = require('../models/User');

describe('seedAdmin', () => {
  const ORIGINAL = { ...process.env };

  afterEach(() => {
    delete process.env.SEED_ADMIN_EMAIL;
    delete process.env.SEED_ADMIN_PASSWORD;
    delete process.env.SEED_ADMIN_NAME;
    Object.assign(process.env, ORIGINAL);
  });

  it('throws when SEED_ADMIN_PASSWORD is missing (no default credentials)', async () => {
    process.env.SEED_ADMIN_EMAIL = 'admin@test.com';
    delete process.env.SEED_ADMIN_PASSWORD;
    await expect(seedAdmin()).rejects.toThrow(/SEED_ADMIN_PASSWORD/);
  });

  it('throws when SEED_ADMIN_EMAIL is missing', async () => {
    delete process.env.SEED_ADMIN_EMAIL;
    process.env.SEED_ADMIN_PASSWORD = 'strongpass';
    await expect(seedAdmin()).rejects.toThrow();
  });

  it('creates a new admin when none exists', async () => {
    process.env.SEED_ADMIN_EMAIL = 'newadmin@test.com';
    process.env.SEED_ADMIN_PASSWORD = 'strongpass';
    const result = await seedAdmin();
    expect(result).toEqual({ created: true, email: 'newadmin@test.com' });
    const admin = await User.findOne({ email: 'newadmin@test.com' });
    expect(admin.role).toBe('admin');
  });

  it('never promotes an existing user automatically', async () => {
    await User.create({
      name: 'Existing',
      email: 'existing@test.com',
      password: 'password123',
      role: 'citizen'
    });
    process.env.SEED_ADMIN_EMAIL = 'existing@test.com';
    process.env.SEED_ADMIN_PASSWORD = 'strongpass';

    const result = await seedAdmin();
    expect(result).toEqual({ created: false, email: 'existing@test.com' });
    const user = await User.findOne({ email: 'existing@test.com' });
    expect(user.role).toBe('citizen');
  });
});
