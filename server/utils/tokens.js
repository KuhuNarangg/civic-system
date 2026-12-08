const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const ACCESS_TOKEN_TTL = process.env.ACCESS_TOKEN_TTL || '15m';
const REFRESH_TOKEN_TTL_DAYS = parseInt(process.env.REFRESH_TOKEN_TTL_DAYS || '7', 10);
const REFRESH_COOKIE_NAME = 'cr_refresh';

const isProduction = () => process.env.NODE_ENV === 'production';

// Short-lived access token (15 minutes by default).
const signAccessToken = (userId) =>
  jwt.sign({ id: String(userId) }, process.env.JWT_SECRET, { expiresIn: ACCESS_TOKEN_TTL });

// SHA-256 hash — refresh tokens are only ever stored hashed, never raw.
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

/**
 * Create a new refresh token. Each token carries a random jti so rotation and
 * revocation can be tracked by storing only the token's hash server-side.
 *
 * @returns {{ token: string, tokenHash: string, expiresAt: Date }}
 */
const generateRefreshToken = (userId) => {
  const jti = crypto.randomBytes(32).toString('hex');
  const token = jwt.sign({ id: String(userId), jti }, process.env.JWT_REFRESH_SECRET, {
    expiresIn: `${REFRESH_TOKEN_TTL_DAYS}d`
  });
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  return { token, tokenHash: hashToken(token), expiresAt };
};

const verifyRefreshToken = (token) => jwt.verify(token, process.env.JWT_REFRESH_SECRET);

const refreshCookieOptions = () => ({
  httpOnly: true,
  secure: isProduction(),
  // Cross-site (Vercel → Render) needs SameSite=None in production; Lax in dev.
  sameSite: isProduction() ? 'none' : 'lax',
  path: '/api/auth',
  maxAge: REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000
});

module.exports = {
  REFRESH_COOKIE_NAME,
  signAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  hashToken,
  refreshCookieOptions
};
