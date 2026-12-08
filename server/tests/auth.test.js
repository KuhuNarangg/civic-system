const request = require('supertest');
const app = require('../app');
const User = require('../models/User');
const { makeUser, authHeader } = require('./helpers');

const REFRESH_COOKIE = 'cr_refresh';

const getRefreshCookie = (res) => {
  const cookies = res.headers['set-cookie'] || [];
  return cookies.find((c) => c.startsWith(`${REFRESH_COOKIE}=`));
};

describe('Auth routes', () => {
  describe('POST /api/auth/register', () => {
    it('creates a citizen, returns an access token and sets a refresh cookie', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Alice', email: 'alice@test.com', password: 'secret123' });

      expect(res.status).toBe(201);
      expect(res.body.token).toBeDefined();
      expect(res.body.user).toMatchObject({ name: 'Alice', email: 'alice@test.com', role: 'citizen' });
      expect(res.body.user.password).toBeUndefined();
      expect(getRefreshCookie(res)).toBeDefined();
    });

    it('rejects a duplicate email with 409', async () => {
      await makeUser({ email: 'dupe@test.com' });
      const res = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Bob', email: 'dupe@test.com', password: 'secret123' });
      expect(res.status).toBe(409);
    });

    it('does not allow self-promotion to admin without the env flag', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Mallory', email: 'mallory@test.com', password: 'secret123', role: 'admin' });
      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('citizen');
    });
  });

  describe('POST /api/auth/login', () => {
    it('logs in with valid credentials', async () => {
      await makeUser({ email: 'login@test.com', password: 'password123' });
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'login@test.com', password: 'password123' });
      expect(res.status).toBe(200);
      expect(res.body.token).toBeDefined();
      expect(getRefreshCookie(res)).toBeDefined();
    });

    it('rejects a wrong password with 401', async () => {
      await makeUser({ email: 'login2@test.com', password: 'password123' });
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'login2@test.com', password: 'wrongpass' });
      expect(res.status).toBe(401);
    });

    it('rejects an unknown email with 401', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'nobody@test.com', password: 'password123' });
      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/auth/me', () => {
    it('returns the current user with a valid token', async () => {
      const user = await makeUser({ email: 'me@test.com' });
      const res = await request(app).get('/api/auth/me').set('Authorization', authHeader(user));
      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe('me@test.com');
    });

    it('returns 401 without a token', async () => {
      const res = await request(app).get('/api/auth/me');
      expect(res.status).toBe(401);
    });
  });

  describe('Refresh token rotation', () => {
    it('issues a new access token and rotates the cookie', async () => {
      const agent = request.agent(app);
      await makeUser({ email: 'rot@test.com', password: 'password123' });
      await agent.post('/api/auth/login').send({ email: 'rot@test.com', password: 'password123' });

      const res = await agent.post('/api/auth/refresh');
      expect(res.status).toBe(200);
      expect(res.body.token).toBeDefined();
      expect(getRefreshCookie(res)).toBeDefined();
    });

    it('rejects refresh without a cookie', async () => {
      const res = await request(app).post('/api/auth/refresh');
      expect(res.status).toBe(401);
    });

    it('detects reuse of a rotated refresh token and revokes the family', async () => {
      await makeUser({ email: 'reuse@test.com', password: 'password123' });
      const login = await request(app)
        .post('/api/auth/login')
        .send({ email: 'reuse@test.com', password: 'password123' });
      const oldCookie = getRefreshCookie(login);

      // First rotation succeeds.
      const first = await request(app).post('/api/auth/refresh').set('Cookie', oldCookie);
      expect(first.status).toBe(200);

      // Replaying the now-rotated cookie is rejected...
      const reuse = await request(app).post('/api/auth/refresh').set('Cookie', oldCookie);
      expect(reuse.status).toBe(401);

      // ...and the whole family is revoked, so the newly-issued token fails too.
      const newCookie = getRefreshCookie(first);
      const afterRevoke = await request(app).post('/api/auth/refresh').set('Cookie', newCookie);
      expect(afterRevoke.status).toBe(401);
    });
  });

  describe('POST /api/auth/logout', () => {
    it('revokes the refresh token so it can no longer be used', async () => {
      await makeUser({ email: 'out@test.com', password: 'password123' });
      const login = await request(app)
        .post('/api/auth/login')
        .send({ email: 'out@test.com', password: 'password123' });
      const cookie = getRefreshCookie(login);

      const logout = await request(app).post('/api/auth/logout').set('Cookie', cookie);
      expect(logout.status).toBe(200);

      const refresh = await request(app).post('/api/auth/refresh').set('Cookie', cookie);
      expect(refresh.status).toBe(401);
    });
  });

  it('stores refresh tokens only as hashes, never raw', async () => {
    await makeUser({ email: 'hash@test.com', password: 'password123' });
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'hash@test.com', password: 'password123' });
    const cookie = getRefreshCookie(login);
    const raw = cookie.split(';')[0].split('=')[1];

    const user = await User.findOne({ email: 'hash@test.com' }).select('+refreshTokens');
    expect(user.refreshTokens.length).toBe(1);
    expect(user.refreshTokens[0].tokenHash).not.toBe(raw);
  });
});
