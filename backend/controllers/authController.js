const bcrypt = require('bcryptjs');
const store = require('../models/store');
const { signToken } = require('../middleware/auth');

const USERNAME_RE = /^[a-zA-Z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function register(req, res) {
  try {
    const { username, email, password } = req.body || {};

    if (!username || !USERNAME_RE.test(String(username).trim())) {
      return res.status(400).json({
        error: 'Username must be 3–20 characters using letters, numbers, or underscores.'
      });
    }

    if (!email || !EMAIL_RE.test(String(email).trim())) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    if (!password || String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const conflict = await store.checkUserExists(String(username), String(email));
    if (conflict === 'username') {
      return res.status(409).json({ error: 'That username is already taken.' });
    }
    if (conflict === 'email') {
      return res.status(409).json({ error: 'An account with that email already exists.' });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const user = await store.createUser({
      username: String(username),
      email: String(email),
      passwordHash
    });

    const token = signToken(user);
    return res.status(201).json({ token, user });
  } catch (err) {
    console.error('[Auth] Register error:', err);
    return res.status(500).json({ error: 'Failed to create account.' });
  }
}

async function login(req, res) {
  try {
    const { identifier, password } = req.body || {};

    if (!identifier || !password) {
      return res.status(400).json({ error: 'Username/email and password are required.' });
    }

    const userRecord = await store.findUserByIdentifier(identifier);
    if (!userRecord) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const valid = await bcrypt.compare(String(password), userRecord.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const user = store.sanitizeUser(userRecord);
    const token = signToken(user);
    return res.json({ token, user });
  } catch (err) {
    console.error('[Auth] Login error:', err);
    return res.status(500).json({ error: 'Failed to sign in.' });
  }
}

async function getMe(req, res) {
  try {
    const userRecord = await store.findUserById(req.user.id);
    if (!userRecord) {
      return res.status(404).json({ error: 'Account not found.' });
    }
    return res.json({ user: store.sanitizeUser(userRecord) });
  } catch (err) {
    console.error('[Auth] Me error:', err);
    return res.status(500).json({ error: 'Failed to load profile.' });
  }
}

module.exports = {
  register,
  login,
  getMe
};
