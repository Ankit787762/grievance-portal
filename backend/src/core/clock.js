const { pool } = require('../config/db');

async function now(client = pool) {
  const result = await client.query(
    `SELECT now() + (offset_ms * interval '1 millisecond') AS now
     FROM test_clock
     WHERE id = 1`
  );
  if (!result.rows[0]) throw new Error('Test clock is not initialized');
  return result.rows[0].now;
}

module.exports = { now };
