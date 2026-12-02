require('dotenv').config();
const bcrypt = require('bcrypt');
const { z } = require('zod');
const { pool, withTransaction } = require('../src/config/db');

const schema = z.object({
  BOOTSTRAP_ADMIN_NAME: z.string().trim().min(1),
  BOOTSTRAP_ADMIN_EMAIL: z.string().trim().email(),
  BOOTSTRAP_ADMIN_PASSWORD: z.string().min(12),
});

async function updateAdmin() {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error('Set BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_EMAIL, and a 12+ character BOOTSTRAP_ADMIN_PASSWORD before updating the admin.');
  }

  const {
    BOOTSTRAP_ADMIN_NAME: name,
    BOOTSTRAP_ADMIN_EMAIL: email,
    BOOTSTRAP_ADMIN_PASSWORD: password,
  } = parsed.data;
  const passwordHash = await bcrypt.hash(password, 12);

  const admin = await withTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('grievance-portal-admin-bootstrap'))");
    const admins = await client.query(
      "SELECT id FROM users WHERE role = 'admin' FOR UPDATE"
    );
    if (admins.rowCount !== 1) {
      throw new Error(`Expected exactly one admin account, found ${admins.rowCount}.`);
    }

    const result = await client.query(
      `UPDATE users
       SET name = $1, email = $2, password_hash = $3
       WHERE id = $4
       RETURNING id, name, email, role`,
      [name, email.toLowerCase(), passwordHash, admins.rows[0].id]
    );
    return result.rows[0];
  });

  console.log(`Admin account updated: ${admin.email}`);
}

updateAdmin()
  .catch((err) => {
    console.error('Admin update failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
