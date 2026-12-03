require('dotenv').config();
const app = require('./app');
const { pool, prisma } = require('./config/db');

const port = process.env.PORT || 5000;

(async () => {
  if (prisma) {
    await prisma.$queryRaw`SELECT 1`;
  } else {
    await pool.query('SELECT 1');
  }
  console.log('Postgres connected');
  app.listen(port, () => console.log(`Server running on port ${port}`));
})().catch((e) => {
  console.error('Startup failed:', e.message);
  process.exit(1);
});
