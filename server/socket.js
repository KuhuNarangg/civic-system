const { Server } = require('socket.io');
const logger = require('./config/logger');

let io = null;

// Mirror the Express CORS allow-list (localhost in dev, CLIENT_URL, Vercel previews).
const allowedOrigins = () => {
  const defaults = ['https://civic-system-xi.vercel.app'];
  const env = (process.env.CLIENT_URL || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  return [...new Set([...defaults, ...env])];
};

const corsOrigin = (origin, cb) => {
  if (!origin) return cb(null, true);
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return cb(null, true);
  if (allowedOrigins().includes(origin)) return cb(null, true);
  if (/^https:\/\/civic-system[\w-]*\.vercel\.app$/.test(origin)) return cb(null, true);
  return cb(null, false);
};

const initSocket = (httpServer) => {
  io = new Server(httpServer, { cors: { origin: corsOrigin, credentials: true } });

  io.on('connection', (socket) => {
    // Clients subscribe to the complaint rooms they're viewing.
    socket.on('subscribe', (complaintId) => {
      if (typeof complaintId === 'string') socket.join(`complaint:${complaintId}`);
    });
    socket.on('unsubscribe', (complaintId) => {
      if (typeof complaintId === 'string') socket.leave(`complaint:${complaintId}`);
    });
  });

  logger.info('Socket.io initialised');
  return io;
};

/**
 * Broadcast a complaint status change to viewers of that complaint and to a
 * global feed for dashboards. No-ops when the socket server isn't running
 * (e.g. under test, where only the Express app is loaded).
 */
const emitComplaintUpdate = (complaint) => {
  if (!io || !complaint) return;
  const id = String(complaint._id);
  const payload = { _id: id, status: complaint.status, updatedAt: complaint.updatedAt };
  io.to(`complaint:${id}`).emit('complaint:update', payload);
  io.emit('complaints:changed', { _id: id, status: complaint.status });
};

module.exports = { initSocket, emitComplaintUpdate, getIo: () => io };
