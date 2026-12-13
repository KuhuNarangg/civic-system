const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const pinoHttp = require('pino-http');

const logger = require('./config/logger');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const authRoutes = require('./routes/auth');
const complaintRoutes = require('./routes/complaints');
const officerRoutes = require('./routes/officer');
const adminRoutes = require('./routes/admin');
const analyticsRoutes = require('./routes/analytics');
const { swaggerUi, swaggerSpec } = require('./config/swagger');

const app = express();

// Required for express-rate-limit v7 to read req.ip correctly
// when running behind a proxy (Render, Vercel, Nginx, etc.)
app.set('trust proxy', 1);

// Structured request logging (silent under NODE_ENV=test)
app.use(pinoHttp({ logger }));

// Security headers. Inline scripts are disallowed application-wide; the Swagger
// UI at /api/docs needs an inline init script, so it gets a narrowly-scoped CSP
// relaxation at its own mount point (see below) rather than opening up globally.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https:'],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'"]
      }
    }
  })
);

// CORS
// Allow:
//  - Any localhost port in dev (handles Vite picking 5174/5175 if 5173 is taken)
//  - The deployed Vercel frontend(s) below (DEFAULT_ALLOWED_ORIGINS)
//  - Whatever you set as CLIENT_URL in .env (comma-separated for multiple)
//  - Any *.vercel.app preview deployment of this project
const DEFAULT_ALLOWED_ORIGINS = ['https://civic-system-xi.vercel.app'];

const envOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const allowedOrigins = [...new Set([...DEFAULT_ALLOWED_ORIGINS, ...envOrigins])];

app.use(
  cors({
    origin: (origin, callback) => {
      // No origin = same-origin request, mobile app, curl, etc. — allow it.
      if (!origin) return callback(null, true);

      // Always allow any localhost / 127.0.0.1 origin in dev
      if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        return callback(null, true);
      }

      // Allow explicitly whitelisted origins (defaults + CLIENT_URL)
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      // Allow Vercel preview deployments for this project
      // (e.g. civic-system-xi-git-main-username.vercel.app)
      if (/^https:\/\/civic-system[\w-]*\.vercel\.app$/.test(origin)) {
        return callback(null, true);
      }

      logger.warn({ origin }, 'CORS blocked');
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// Health check
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Civic Reporter API is running',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'healthy', uptime: process.uptime() });
});

// Interactive API docs. Swagger UI boots from an inline init script, so relax
// scriptSrc for this route only — the global CSP above stays strict everywhere else.
const docsCsp = helmet.contentSecurityPolicy({
  directives: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'", "'unsafe-inline'"],
    styleSrc: ["'self'", "'unsafe-inline'", 'https:'],
    imgSrc: ["'self'", 'data:', 'https:'],
    connectSrc: ["'self'"]
  }
});
app.use('/api/docs', docsCsp, swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.get('/api/docs.json', (req, res) => res.json(swaggerSpec));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/officer', officerRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/analytics', analyticsRoutes);

// 404 + centralised error handler (must be last)
app.use(notFound);
app.use(errorHandler);

module.exports = app;
