const dotenv = require('dotenv');

dotenv.config();

const app = require('./app');
const connectDB = require('./config/db');
const logger = require('./config/logger');

// Connect to MongoDB. The admin account is created only via the explicit
// `npm run seed` command — never automatically on startup.
connectDB().catch((err) => logger.error({ err }, 'Startup error'));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  logger.info(`Server running on port ${PORT}`);
});
