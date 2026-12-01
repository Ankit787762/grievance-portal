const database = require('./helpers');
const dashboardService = require('../../src/modules/dashboard/dashboard.service');
const testClockService = require('../../src/modules/testclock/testclock.service');

const { enabled, pool } = database;
const databaseTest = enabled ? test : test.skip;

beforeEach(async () => {
  if (enabled) await database.resetDatabase();
});

afterAll(async () => {
  if (enabled) await database.closeDatabase();
});

describe('dashboard metrics', () => {
  databaseTest('returns every required ageing bucket and retains historical breaches', async () => {
    const adminId = await database.createUser({
      name: 'Dashboard Admin',
      email: 'dashboard-admin@example.test',
      role: 'admin',
    });
    const companyId = await database.createCompany('Dashboard Contractor');
    const contractorId = await database.createUser({
      name: 'Dashboard Contractor User',
      email: 'dashboard-contractor@example.test',
      role: 'contractor',
      companyId,
    });
    const officers = [];
    for (const level of [1, 2, 3]) {
      officers.push(await database.createUser({
        name: `Dashboard Officer ${level}`,
        email: `dashboard-officer-${level}@example.test`,
        role: 'officer',
        level,
      }));
    }
    const packageId = await database.createPackage('DASH-01');
    const now = new Date('2026-12-31T06:30:00.000Z');
    await testClockService.update({ set_to: now.toISOString() }, adminId);

    const submittedDates = [
      new Date('2026-12-29T04:30:00.000Z'),
      new Date('2026-12-15T04:30:00.000Z'),
      new Date('2026-12-01T04:30:00.000Z'),
      new Date('2026-11-01T04:30:00.000Z'),
    ];
    const grievances = [];
    for (const [index, submittedAt] of submittedDates.entries()) {
      grievances.push(await database.createTestGrievance({
        companyId,
        raisedBy: contractorId,
        packageId,
        officers,
        currentOfficerId: index === 3 ? officers[2] : officers[0],
        currentLevel: index === 3 ? 3 : 1,
        status: index === 3 ? 'Breached' : 'Under review',
        submittedAt,
        slaStartAt: submittedAt,
        ackDueAt: null,
        deadline: new Date('2027-01-15T12:30:00.000Z'),
      }));
    }
    await pool.query(
      'UPDATE grievances SET breached_at = $1 WHERE id = $2',
      [now, grievances[3].id]
    );

    const dashboard = await dashboardService.get({ id: adminId, role: 'admin' });

    expect(dashboard.ageing).toEqual([
      { bucket: '0-7', count: 1 },
      { bucket: '8-15', count: 1 },
      { bucket: '16-30', count: 1 },
      { bucket: '30+', count: 1 },
    ]);
    expect(dashboard.breached_count).toBe(1);
    expect(dashboard.open_by_level).toEqual([
      { level: 1, count: 3 },
      { level: 3, count: 1 },
    ]);
    expect(dashboard.breach_rate).toEqual(expect.arrayContaining([
      expect.objectContaining({ officer_id: officers[2], total: 1, breached: 1 }),
    ]));
  });
});
