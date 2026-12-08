const express = require('express');
const User = require('../models/User');
const auth = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');
const {
  REFRESH_COOKIE_NAME,
  signAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  hashToken,
  refreshCookieOptions
} = require('../utils/tokens');

const router = express.Router();

const publicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  complaintsCount: user.complaintsCount
});

// Issue an access token and set a fresh rotating refresh-token cookie.
const issueSession = async (res, user) => {
  const now = new Date();
  const { token: refreshToken, tokenHash, expiresAt } = generateRefreshToken(user._id);
  // Drop expired tokens, then store the new one's hash (raw token is never stored).
  await User.updateOne({ _id: user._id }, { $pull: { refreshTokens: { expiresAt: { $lte: now } } } });
  await User.updateOne({ _id: user._id }, { $push: { refreshTokens: { tokenHash, expiresAt } } });
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions());
  return signAccessToken(user._id);
};

const clearRefreshCookie = (res) => {
  const opts = refreshCookieOptions();
  res.clearCookie(REFRESH_COOKIE_NAME, { httpOnly: opts.httpOnly, secure: opts.secure, sameSite: opts.sameSite, path: opts.path });
};

// POST /api/auth/register
router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email and password are required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    // Only allow 'admin' role if explicitly enabled via env (prevents privilege escalation)
    let assignedRole = 'citizen';
    if (role === 'admin' && process.env.ALLOW_ADMIN_REGISTRATION === 'true') {
      assignedRole = 'admin';
    }

    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password,
      role: assignedRole
    });

    const token = await issueSession(res, user);
    res.status(201).json({ token, user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/login
router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const valid = await user.comparePassword(password);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = await issueSession(res, user);
    res.json({ token, user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/refresh - rotate refresh token, issue a new access token
router.post('/refresh', async (req, res, next) => {
  try {
    const presented = req.cookies ? req.cookies[REFRESH_COOKIE_NAME] : null;
    if (!presented) {
      return res.status(401).json({ error: 'No refresh token provided' });
    }

    let decoded;
    try {
      decoded = verifyRefreshToken(presented);
    } catch {
      clearRefreshCookie(res);
      return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }

    const user = await User.findById(decoded.id).select('+refreshTokens');
    if (!user) {
      clearRefreshCookie(res);
      return res.status(401).json({ error: 'User not found' });
    }

    const presentedHash = hashToken(presented);
    const stored = user.refreshTokens.find((t) => t.tokenHash === presentedHash);

    if (!stored) {
      // Token has a valid signature but is not in the active set — it was
      // already rotated away. Treat as reuse and revoke the whole family.
      await User.updateOne({ _id: user._id }, { $set: { refreshTokens: [] } });
      clearRefreshCookie(res);
      return res.status(401).json({ error: 'Refresh token reuse detected' });
    }

    // Rotate: remove the presented token (and any expired ones), add a new one.
    const now = new Date();
    const next = generateRefreshToken(user._id);
    await User.updateOne({ _id: user._id }, { $pull: { refreshTokens: { tokenHash: presentedHash } } });
    await User.updateOne({ _id: user._id }, { $pull: { refreshTokens: { expiresAt: { $lte: now } } } });
    await User.updateOne(
      { _id: user._id },
      { $push: { refreshTokens: { tokenHash: next.tokenHash, expiresAt: next.expiresAt } } }
    );

    res.cookie(REFRESH_COOKIE_NAME, next.token, refreshCookieOptions());
    res.json({ token: signAccessToken(user._id), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/logout - revoke the presented refresh token and clear the cookie
router.post('/logout', async (req, res, next) => {
  try {
    const presented = req.cookies ? req.cookies[REFRESH_COOKIE_NAME] : null;
    if (presented) {
      try {
        const decoded = verifyRefreshToken(presented);
        await User.updateOne(
          { _id: decoded.id },
          { $pull: { refreshTokens: { tokenHash: hashToken(presented) } } }
        );
      } catch {
        // Invalid token — nothing to revoke, just clear the cookie below.
      }
    }
    clearRefreshCookie(res);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me
router.get('/me', auth, async (req, res) => {
  res.json({
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      complaintsCount: req.user.complaintsCount,
      createdAt: req.user.createdAt
    }
  });
});

module.exports = router;
