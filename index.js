require('dotenv').config();

const express = require('express');
const cors = require('cors');

const { connectDB, sequelize } = require('./config/db');

require('./model/user');
require('./model/post');
require('./model/club');
require('./model/Event');
require('./model/ticket');
require('./model/venue');

const authRoutes = require('./router/authRoutes');
const postRoutes = require('./router/postRoutes');
const clubRoutes = require('./router/clubRoutes');
const eventRoutes = require('./router/eventRoutes');
const venueRoutes = require('./router/venueRoutes');
const ticketRoutes = require('./router/ticketRoutes');
const adminRoutes = require('./router/adminRoutes');

const app = express();

app.disable('x-powered-by');

// Basic HTTP security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '0');
  next();
});

const explicitAllowedOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);

const LOCALHOST_DEV_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/i;

const corsOptions = {
  origin(origin, callback) {
    if (!origin || LOCALHOST_DEV_ORIGIN.test(origin) || explicitAllowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
  optionsSuccessStatus: 200
};

app.use(cors(corsOptions));

app.use(express.json({ limit: '100kb' }));

// Lightweight in-memory rate limit on auth endpoints to mitigate brute-force attempts
const authAttemptBuckets = new Map();
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_MAX_REQUESTS = 100;

app.use('/api/auth/login', authRateLimit);
app.use('/api/auth/register', authRateLimit);

function authRateLimit(req, res, next) {
  if (req.method !== 'POST') {
    return next();
  }
  const key = req.ip || 'unknown';
  const now = Date.now();
  const entry = authAttemptBuckets.get(key);

  if (!entry || now > entry.resetAt) {
    authAttemptBuckets.set(key, { count: 1, resetAt: now + AUTH_WINDOW_MS });
    return next();
  }

  entry.count += 1;
  if (entry.count > AUTH_MAX_REQUESTS) {
    return res.status(429).json({
      message: 'Too many authentication attempts. Please try again later.'
    });
  }

  return next();
}

app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Welcome to Vibely API'
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'Vibely API is running'
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/clubs', clubRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/venues', venueRoutes);
app.use('/api/tickets', ticketRoutes);
app.use('/api/admin', adminRoutes);

// 404 handler for unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({
    success: false,
    message: 'API endpoint not found.'
  });
});

// Global error handler (never expose internal stack traces)
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Invalid JSON request body.' });
  }
  if (err && err.message === 'Not allowed by CORS') {
    return res.status(403).json({ message: 'Origin not allowed.' });
  }
  console.error('Unhandled server error:', err);
  return res.status(500).json({ message: 'An unexpected server error occurred.' });
});

const PORT = process.env.PORT || 3000;

async function startServer() {
  try {
    await connectDB();
    await sequelize.authenticate();
    await sequelize.sync();

    console.log('Database synchronized successfully!');

    app.listen(PORT, () => {
      console.log(`Vibely API running on port ${PORT}`);
      console.log('API routes loaded successfully.');
    });

  } catch (error) {
    console.error('Server startup error:', error);
    process.exit(1);
  }
}

startServer();
