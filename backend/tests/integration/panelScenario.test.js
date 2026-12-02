const database = require('./helpers');
const grievancesService = require('../../src/modules/grievances/grievances.service');
const testClockService = require('../../src/modules/testclock/testclock.service');
const escalationService = require('../../src/core/escalation.service');

const { enabled, pool } = database;
const databaseTest = enabled ? test : test.skip;
let adminId;
let contractor;
let officers;
let packageId;

beforeEach(async () => {
  if (!enabled) return;
  await database.resetDatabase();
  adminId = await database.createUser({
    name: 'Panel Admin',
    email: 'panel-admin@example.test',
    role: 'admin',
  });
  const companyId = await database.createCompany('Panel Test Contractor');
  contractor = {
    id: await database.createUser({
      name: 'Panel Contractor',
      email: 'panel-contractor@example.test',
      role: 'contractor',
      companyId,
    }),
    company_id: companyId,
    role: 'contractor',
  };
  officers = [];
  for (const level of [1, 2, 3]) {
    officers.push(await database.createUser({
      name: `Panel Officer ${level}`,
      email: `panel-officer-${level}@example.test`,
      role: 'officer',
      level,
    }));
  }
  packageId = await database.createPackage('PANEL-01');
  for (const [index, officerId] of officers.entries()) {
    await pool.query(
      `INSERT INTO routing_rules (category, package_id, level, officer_id)
       VALUES ('payment_delay', $1, $2, $3)`,
      [packageId, index + 1, officerId]
    );
  }
  await pool.query(
    "INSERT INTO holidays (holiday_date, name) VALUES ('2026-12-14', 'Panel Monday holiday')"
  );
});

afterAll(async () => {
  if (enabled) await database.closeDatabase();
});

describe('assignment panel SLA and escalation scenario', () => {
  databaseTest('handles Friday submission, a holiday, a two-day pause, and one escalation per level', async () => {
    await testClockService.update(
      { set_to: '2026-12-11T17:00:00+05:30' },
      adminId
    );
    const grievance = await grievancesService.create({
      package_id: packageId,
      category: 'payment_delay',
      subject: 'Unpaid running bill',
      description: 'The running bill is overdue.',
      related_ref: 'RB-1001',
    }, contractor);

    const deadlines = await pool.query(
      'SELECT ack_due_at, original_deadline, current_deadline FROM grievances WHERE id = $1',
      [grievance.id]
    );
    expect(deadlines.rows[0].ack_due_at.toISOString()).toBe('2026-12-16T12:30:00.000Z');
    expect(deadlines.rows[0].original_deadline.toISOString()).toBe('2026-12-22T12:30:00.000Z');

    const levelOneOfficer = { id: officers[0], role: 'officer' };
    await grievancesService.acknowledge(grievance.id, levelOneOfficer);
    await grievancesService.requestInfo(
      grievance.id,
      'Please attach the bill copy.',
      levelOneOfficer
    );
    await testClockService.update(
      { set_to: '2026-12-16T17:00:00+05:30' },
      adminId
    );
    await grievancesService.reply(
      grievance.id,
      'The bill copy is attached.',
      contractor
    );

    const resumed = await pool.query(
      `SELECT status, paused_working_days, original_deadline, current_deadline
       FROM grievances WHERE id = $1`,
      [grievance.id]
    );
    expect(resumed.rows[0].status).toBe('Under review');
    expect(resumed.rows[0].paused_working_days).toBe(2);
    expect(resumed.rows[0].current_deadline.toISOString()).toBe('2026-12-24T12:30:00.000Z');

    await testClockService.update(
      { set_to: new Date(resumed.rows[0].current_deadline.getTime() + 1).toISOString() },
      adminId
    );
    await expect(escalationService.processDue()).resolves.toBe(1);
    await expect(escalationService.processDue()).resolves.toBe(0);

    let current = await pool.query(
      'SELECT current_level, current_deadline FROM grievances WHERE id = $1',
      [grievance.id]
    );
    expect(current.rows[0].current_level).toBe(2);
    await testClockService.update(
      { set_to: new Date(current.rows[0].current_deadline.getTime() + 1).toISOString() },
      adminId
    );
    await expect(escalationService.processDue()).resolves.toBe(1);

    current = await pool.query(
      'SELECT current_level, current_deadline FROM grievances WHERE id = $1',
      [grievance.id]
    );
    expect(current.rows[0].current_level).toBe(3);
    await testClockService.update(
      { set_to: new Date(current.rows[0].current_deadline.getTime() + 1).toISOString() },
      adminId
    );
    await expect(escalationService.processDue()).resolves.toBe(1);
    await expect(escalationService.processDue()).resolves.toBe(0);

    const finalState = await pool.query(
      `SELECT g.status, g.breached_at,
              COUNT(e.id)::int AS escalation_count,
              COUNT(e.id) FILTER (WHERE e.from_level = 1)::int AS level_one_count,
              COUNT(e.id) FILTER (WHERE e.from_level = 2)::int AS level_two_count,
              COUNT(e.id) FILTER (WHERE e.from_level = 3)::int AS level_three_count
       FROM grievances g
       LEFT JOIN grievance_escalations e ON e.grievance_id = g.id
       WHERE g.id = $1
       GROUP BY g.id`,
      [grievance.id]
    );
    expect(finalState.rows[0]).toMatchObject({
      status: 'Breached',
      escalation_count: 3,
      level_one_count: 1,
      level_two_count: 1,
      level_three_count: 1,
    });
    expect(finalState.rows[0].breached_at).toBeTruthy();
  });
});
