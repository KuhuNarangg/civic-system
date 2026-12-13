const { defineConfig, devices } = require('@playwright/test');

// Boots the whole stack: the API (port 5000, against a Mongo given by MONGO_URI)
// and the Vite dev server (port 5173, which proxies /api + /socket.io to :5000).
module.exports = defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  globalSetup: require.resolve('./global-setup'),
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
    // Deny geolocation so the report form uses its deterministic fallback pin.
    permissions: []
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npm start',
      cwd: '../server',
      port: 5000,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        NODE_ENV: 'development',
        PORT: '5000',
        MONGO_URI: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/civic_e2e',
        JWT_SECRET: process.env.JWT_SECRET || 'e2e-access-secret',
        JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || 'e2e-refresh-secret',
        CLIENT_URL: 'http://localhost:5173',
        LOG_LEVEL: 'silent',
        AI_SWEEP_INTERVAL_MS: '3000',
        SLA_SWEEP_INTERVAL_MS: '600000'
      }
    },
    {
      command: 'npm run dev -- --port 5173 --strictPort',
      cwd: '../client',
      port: 5173,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000
    }
  ]
});
