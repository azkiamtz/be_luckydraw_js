// PM2 process definition for the Lucky Draw panel (NestJS API + admin + BullMQ workers).
// Run `pm2 start ecosystem.config.js` from the backend directory.
//
// The process name is derived from GROUP_CODE in .env -> "lucky-<groupcode>".
//
// Default is a single fork instance, which is the right choice for MULTI-TENANT
// hosting (one process per tenant) to keep RAM and PostgreSQL connections low.
// For a SINGLE high-traffic deployment you may switch to cluster:
//   instances: 2, exec_mode: 'cluster'
// (note: each instance also runs a BullMQ worker, so concurrency multiplies).
const path = require('path');
try {
  require('dotenv').config({ path: path.join(__dirname, '.env') });
} catch (e) {
  // dotenv not available at config-eval time; fall back to default name.
}
const groupCode = (process.env.GROUP_CODE || 'default').trim() || 'default';

module.exports = {
  apps: [
    {
      name: `lucky-${groupCode}`,
      script: 'dist/main.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '512M',
      autorestart: true,
      max_restarts: 10,
      min_uptime: '10s',
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
