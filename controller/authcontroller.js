const User = require('../model/user');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { sanitizePlainText, normalizeEmail, isValidEmail } = require('../utils/sanitize');

const JWT_SECRET = process.env.JWT_SECRET || 'VIBELY_SECRET_KEY';

// Register new user
const register = async (req, res) => {
  try {
    const username = sanitizePlainText(req.body.username, 100);
    const email = normalizeEmail(req.body.email);
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const requestedRole = typeof req.body.role === 'string' ? req.body.role.trim().toLowerCase() : 'user';

    if (!username || !email || !password) {
      return res.status(400).json({
        message: 'Username, email, and password are required.'
      });
    }

    if (username.length < 2) {
      return res.status(400).json({
        message: 'Username must be at least 2 characters long.'
      });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({
        message: 'Please provide a valid email address.'
      });
    }

    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({
        message: 'Password must be between 6 and 128 characters long.'
      });
    }

    if (!['user', 'admin'].includes(requestedRole)) {
      return res.status(400).json({
        message: 'Role must be user or admin.'
      });
    }

    const existingUser = await User.findOne({
      where: { email }
    });

    if (existingUser) {
      return res.status(409).json({
        message: 'An account with this email already exists.'
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = await User.create({
      username,
      email,
      password: hashedPassword,
      role: requestedRole
    });

    return res.status(201).json({
      message: 'Account created successfully!',
      user: {
        id: newUser.id,
        username: newUser.username,
        email: newUser.email,
        role: newUser.role
      }
    });
  } catch (error) {
    console.error('REGISTER ERROR:', error);
    return res.status(500).json({
      message: 'Registration failed due to a server error.'
    });
  }
};

// Login user
const login = async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email);
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      return res.status(400).json({
        message: 'Email and password are required.'
      });
    }

    if (!isValidEmail(email) || password.length > 128) {
      return res.status(401).json({
        message: 'Invalid email or password.'
      });
    }

    const user = await User.findOne({
      where: { email }
    });

    if (!user) {
      return res.status(401).json({
        message: 'Invalid email or password.'
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({
        message: 'Invalid email or password.'
      });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '1d' }
    );

    return res.status(200).json({
      message: 'Login successful!',
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    console.error('LOGIN ERROR:', error);
    return res.status(500).json({
      message: 'Login failed due to a server error.'
    });
  }
};

module.exports = { register, login };
