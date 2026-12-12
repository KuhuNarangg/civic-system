const http = require('http');
const dotenv = require('dotenv');

dotenv.config();

const app = require('./app');
const connectDB = require('./config/db');
const logger = require('./config/logger');
const { initSocket } = require('./socket');
const { startSlaScheduler } = require('./services/slaService');
const { startAiScheduler } = require('./services/aiWorker');

// Connect to MongoDB, then start the in-process schedulers (SLA escalation +
// AI processing sweep). The admin account is created only via `npm run seed`.
connectDB()
  .then(() => {
    startSlaScheduler();
    startAiScheduler();
  })
  .catch((err) => logger.error({ err }, 'Startup error'));

// Wrap the Express app in an HTTP server so Socket.io can share the port.
const server = http.createServer(app);
initSocket(server);

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  logger.info(`Server running on port ${PORT}`);
});
