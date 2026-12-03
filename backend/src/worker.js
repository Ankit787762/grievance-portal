require('dotenv').config();
const { pool, prisma } = require('./config/db');
const { startWorkers } = require('./jobs');

async function start() {
  if (prisma) {
    await prisma.$queryRaw`SELECT 1`;
  } else {
    await pool.query('SELECT 1');
  }
  if (process.env.ENABLE_WORKERS === 'false') {
    console.log('Workflow workers are disabled by ENABLE_WORKERS.');
    await pool.end();
    return;
  }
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
