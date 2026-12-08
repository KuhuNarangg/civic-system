const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const pinoHttp = require('pino-http');
const dotenv = require('dotenv');

dotenv.config();

const connectDB = require('./config/db');
const logger = require('./config/logger');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const authRoutes = require('./routes/auth');
const complaintRoutes = require('./routes/complaints');
const adminRoutes = require('./routes/admin');

const app = express();

// Required for express-rate-limit v7 to read req.ip correctly
// when running behind a proxy (Render, Vercel, Nginx, etc.)
app.set('trust proxy', 1);

// Connect to MongoDB. The admin account is created only via the explicit
// `npm run seed` command — never automatically on startup.
connectDB().catch((err) => logger.error({ err }, 'Startup error'));

// Structured request logging
app.use(pinoHttp({ logger }));

// Security headers
app.use(helmet());

// Middleware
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

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/admin', adminRoutes);

// 404 + centralised error handler (must be last)
app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  logger.info(`Server running on port ${PORT}`);
});
