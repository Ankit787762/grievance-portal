require('dotenv').config();
const { pool } = require('./config/db');
const { startWorkers } = require('./jobs');

async function start() {
  await pool.query('SELECT 1');
  const stopWorkers = startWorkers();
  console.log('Workflow workers started');

  const shutdown = async () => {
    stopWorkers();
    await pool.end();
    process.exit(0);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

start().catch((error) => {
  console.error('Worker startup failed:', error);
  process.exit(1);
});
