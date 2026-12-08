const User = require('../models/User');
const { signAccessToken } = require('../utils/tokens');

let counter = 0;

/**
 * Create a user directly through the model (password is hashed by the schema).
 * Defaults to a citizen; pass { role: 'admin' } for an admin.
 */
const makeUser = async (overrides = {}) => {
  counter += 1;
  return User.create({
    name: 'Test User',
    email: `user${counter}-${Date.now()}@test.com`,
    password: 'password123',
    role: 'citizen',
    ...overrides
  });
};

const makeAdmin = (overrides = {}) => makeUser({ role: 'admin', ...overrides });

// Authorization header carrying a valid short-lived access token.
const authHeader = (user) => `Bearer ${signAccessToken(user._id)}`;

module.exports = { makeUser, makeAdmin, authHeader };
