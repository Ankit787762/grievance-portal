require('dotenv').config();
const bcrypt = require('bcrypt');
const { z } = require('zod');
const { pool, withTransaction } = require('../src/config/db');

const schema = z.object({
  BOOTSTRAP_ADMIN_NAME: z.string().trim().min(1),
  BOOTSTRAP_ADMIN_EMAIL: z.string().trim().email(),
  BOOTSTRAP_ADMIN_PASSWORD: z.string().min(12),
});

async function bootstrapAdmin() {
  const existingAdmin = await pool.query("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
  if (existingAdmin.rows[0]) {
    console.log('An admin account already exists; bootstrap was skipped.');
    return;
  }

  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error('Set BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_EMAIL, and a 12+ character BOOTSTRAP_ADMIN_PASSWORD before bootstrapping.');
  }

  const { BOOTSTRAP_ADMIN_NAME: name, BOOTSTRAP_ADMIN_EMAIL: email, BOOTSTRAP_ADMIN_PASSWORD: password } = parsed.data;
  const passwordHash = await bcrypt.hash(password, 12);
  const admin = await withTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('grievance-portal-admin-bootstrap'))");
    const existing = await client.query("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
    if (existing.rows[0]) {
      throw new Error('An admin account already exists; bootstrap was not performed.');
    }

    const result = await client.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, 'admin')
       RETURNING id, name, email, role`,
      [name, email.toLowerCase(), passwordHash]
    );
    return result.rows[0];
  });
  console.log(`Initial admin account created: ${admin.email}`);
}

bootstrapAdmin()
  .catch((err) => {
    console.error('Admin bootstrap failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
