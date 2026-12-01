const { Pool } = require('pg');
require('dotenv').config();

const connectionString = process.env.NODE_ENV === 'test'
  ? process.env.TEST_DATABASE_URL
  : process.env.DATABASE_URL;
const localHosts = new Set(['localhost', '127.0.0.1', '::1', 'postgres']);
const databaseHost = connectionString ? new URL(connectionString).hostname : null;

const pool = new Pool({
  connectionString,
  ssl: databaseHost && localHosts.has(databaseHost) ? false : { rejectUnauthorized: false },
});

async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, withTransaction };
