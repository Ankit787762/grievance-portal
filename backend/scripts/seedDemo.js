require('dotenv').config();
const bcrypt = require('bcrypt');
const { z } = require('zod');
const { pool, withTransaction } = require('../src/config/db');

const schema = z.object({
  DEMO_CONTRACTOR_PASSWORD: z.string().min(8),
  DEMO_OFFICER_PASSWORD: z.string().min(8),
});

const categories = [
  'payment_delay',
  'rfi_inspection_delay',
  'drawing_approval_delay',
  'land_site_hindrance',
  'utility_shifting',
  'extension_of_time',
  'other',
];

async function ensureUser(client, user) {
  const existing = await client.query(
    `SELECT id, role, level, company_id
     FROM users
     WHERE email = $1`,
    [user.email]
  );
  if (existing.rows[0]) {
    const current = existing.rows[0];
    if (
      current.role !== user.role
      || current.level !== user.level
      || current.company_id !== user.companyId
    ) {
      throw new Error(`Demo account ${user.email} already exists with different role or assignment.`);
    }
    await client.query(
      `UPDATE users
       SET name = $1, password_hash = $2, is_active = TRUE
       WHERE id = $3`,
      [user.name, user.passwordHash, current.id]
    );
    return current.id;
  }

  const result = await client.query(
    `INSERT INTO users (name, email, password_hash, role, level, company_id)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [
      user.name,
      user.email,
      user.passwordHash,
      user.role,
      user.level,
      user.companyId,
    ]
  );
  return result.rows[0].id;
}

async function seedDemo() {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error('Set DEMO_CONTRACTOR_PASSWORD and DEMO_OFFICER_PASSWORD to values of at least 8 characters.');
  }

  const contractorPasswordHash = await bcrypt.hash(parsed.data.DEMO_CONTRACTOR_PASSWORD, 12);
  const officerPasswordHash = await bcrypt.hash(parsed.data.DEMO_OFFICER_PASSWORD, 12);

  await withTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext('grievance-portal-demo-seed'))");

    await client.query(
      `INSERT INTO packages (code, name)
       VALUES ('DEMO-01', 'Sample Road Project Package')
       ON CONFLICT (code) DO NOTHING`
    );
    const packageResult = await client.query(
      'SELECT id FROM packages WHERE code = $1',
      ['DEMO-01']
    );
    if (!packageResult.rows[0]) throw new Error('Could not find or create the DEMO-01 package.');
    const packageId = packageResult.rows[0].id;

    await client.query(
      `INSERT INTO companies (name)
       VALUES ('Demo Roadworks Contractors')
       ON CONFLICT (name) DO NOTHING`
    );
    const companyResult = await client.query(
      'SELECT id FROM companies WHERE name = $1',
      ['Demo Roadworks Contractors']
    );
    if (!companyResult.rows[0]) throw new Error('Could not find or create the demo contractor company.');
    const companyId = companyResult.rows[0].id;

    await ensureUser(client, {
      name: 'Rohan Mehta',
      email: 'contractor.demo@example.test',
      passwordHash: contractorPasswordHash,
      role: 'contractor',
      level: null,
      companyId,
    });

    const officerIds = [];
    for (const officer of [
      { name: 'Amit Sharma', email: 'officer.l1@example.test', level: 1 },
      { name: 'Nisha Rao', email: 'officer.l2@example.test', level: 2 },
      { name: 'Raj Mehta', email: 'officer.l3@example.test', level: 3 },
    ]) {
      officerIds.push(await ensureUser(client, {
        ...officer,
        passwordHash: officerPasswordHash,
        role: 'officer',
        companyId: null,
      }));
    }

    for (const category of categories) {
      for (let index = 0; index < officerIds.length; index += 1) {
        await client.query(
          `INSERT INTO routing_rules (category, package_id, level, officer_id)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (category, package_id, level) DO NOTHING`,
          [category, packageId, index + 1, officerIds[index]]
        );
      }
    }

    console.log('Demo data ready: contractor, 3 officers, package DEMO-01, and routing for all categories.');
  });
}

seedDemo()
  .catch((error) => {
    console.error('Demo seed failed:', error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
