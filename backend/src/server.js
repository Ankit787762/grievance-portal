require('dotenv').config();
const app = require('./app');
const { pool } = require('./config/db');
const redis = require('./config/redis');

const port = process.env.PORT || 5000;

(async () => {
  await pool.query('SELECT 1');
  console.log('Postgres connected');
  await redis.ping();
  console.log('Redis connected');
  app.listen(port, () => console.log(`Server running on port ${port}`));
})().catch((e) => {
  console.error('Startup failed:', e.message);
  process.exit(1);
});
