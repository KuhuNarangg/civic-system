const dotenv = require('dotenv');

dotenv.config();

const app = require('./app');
const connectDB = require('./config/db');
const logger = require('./config/logger');
const { startSlaScheduler } = require('./services/slaService');

// Connect to MongoDB, then start the in-process SLA scheduler. The admin
// account is created only via the explicit `npm run seed` command.
connectDB()
  .then(() => startSlaScheduler())
  .catch((err) => logger.error({ err }, 'Startup error'));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  logger.info(`Server running on port ${PORT}`);
});
