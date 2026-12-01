const fs = require('fs');
const path = require('path');

const explicitlyEnabled = process.env.RUN_INTEGRATION_TESTS === 'true'
  || process.env.npm_lifecycle_event === 'test:integration';
const testUrl = process.env.TEST_DATABASE_URL;
const allowedHosts = new Set(['localhost', '127.0.0.1', '::1', 'postgres']);
allowedHosts.add('[::1]');
let pool;
let enabled = false;

if (explicitlyEnabled && !testUrl) {
  throw new Error('Set TEST_DATABASE_URL to a local PostgreSQL test database before running integration tests.');
}

if (explicitlyEnabled) {
  const parsedUrl = new URL(testUrl);
  const databaseName = decodeURIComponent(parsedUrl.pathname.slice(1));
  if (!allowedHosts.has(parsedUrl.hostname) || !databaseName.toLowerCase().endsWith('_test')) {
    throw new Error('Integration tests require a local PostgreSQL database whose name ends in _test.');
  }
  process.env.NODE_ENV = 'test';
  process.env.TEST_DATABASE_URL = testUrl;
  pool = require('../../src/config/db').pool;
  enabled = true;
}

async function applyMigrations() {
  const migrationDirectory = path.join(__dirname, '../../db/migrations');
  await pool.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ DEFAULT now())`);
  const files = fs.readdirSync(migrationDirectory)
    .filter((name) => name.endsWith('.sql'))
    .sort();
  for (const name of files) {
    const applied = await pool.query(
      'SELECT 1 FROM schema_migrations WHERE name = $1',
      [name]
    );
    if (applied.rowCount) continue;
    await pool.query(fs.readFileSync(path.join(migrationDirectory, name), 'utf8'));
    await pool.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
  }
}

async function resetDatabase() {
  if (!enabled) return;
  await applyMigrations();
  await pool.query(`TRUNCATE TABLE
    audit_log, notifications_outbox, grievance_history, attachments,
    internal_notes, grievance_messages, grievance_pauses, grievance_escalations,
    grievances, routing_rules, user_leaves, holidays, test_clock, users,
    companies, packages
    RESTART IDENTITY CASCADE`);
  await pool.query('ALTER SEQUENCE grievance_no_seq RESTART WITH 1');
  await pool.query('INSERT INTO test_clock (id, offset_ms) VALUES (1, 0)');
  await pool.query(
    "INSERT INTO packages (code, name) VALUES ('TEST-01', 'Integration Test Package')"
  );
}

async function closeDatabase() {
  if (pool) await pool.end();
}

async function createCompany(name) {
  const result = await pool.query(
    'INSERT INTO companies (name) VALUES ($1) RETURNING id',
    [name]
  );
  return result.rows[0].id;
}

async function createUser({ name, email, role, level = null, companyId = null }) {
  const result = await pool.query(
    `INSERT INTO users (name, email, password_hash, role, level, company_id)
     VALUES ($1, $2, 'integration-test-hash', $3, $4, $5)
     RETURNING id`,
    [name, email, role, level, companyId]
  );
  return result.rows[0].id;
}

async function createPackage(code = 'TEST-01') {
  const result = await pool.query(
    'INSERT INTO packages (code, name) VALUES ($1, $2) RETURNING id',
    [code, `Integration Package ${code}`]
  );
  return result.rows[0].id;
}

async function createTestGrievance({
  companyId,
  raisedBy,
  packageId,
  officers,
  currentOfficerId = officers[0],
  currentLevel = 1,
  status = 'Submitted',
  submittedAt,
  slaStartAt = submittedAt,
  ackDueAt,
  deadline,
}) {
  const result = await pool.query(
    `INSERT INTO grievances (
       company_id, raised_by, package_id, category, subject, description,
       officer_l1_id, officer_l2_id, officer_l3_id, current_officer_id,
       submitted_at, sla_start_at, level_started_at, ack_due_at,
       original_deadline, current_deadline, current_level, status
     )
     VALUES ($1, $2, $3, 'payment_delay', 'Integration grievance',
             'A grievance for integration testing.', $4, $5, $6, $7,
             $8, $9, $9, $10, $11, $11, $12, $13)
     RETURNING id, grievance_no, status, current_level, current_deadline`,
    [
      companyId,
      raisedBy,
      packageId,
      officers[0],
      officers[1],
      officers[2],
      currentOfficerId,
      submittedAt,
      slaStartAt,
      ackDueAt,
      deadline,
      currentLevel,
      status,
    ]
  );
  return result.rows[0];
}

module.exports = {
  enabled,
  pool,
  resetDatabase,
  closeDatabase,
  createCompany,
  createUser,
  createPackage,
  createTestGrievance,
};
