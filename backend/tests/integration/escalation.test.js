const database = require('./helpers');
const escalationService = require('../../src/core/escalation.service');

const { enabled, pool } = database;
const databaseTest = enabled ? test : test.skip;

beforeEach(async () => {
  if (enabled) await database.resetDatabase();
});

afterAll(async () => {
  if (enabled) await database.closeDatabase();
});

describe('persistent and idempotent escalation', () => {
  databaseTest('only escalates once when two workers process the same overdue grievance', async () => {
    const companyId = await database.createCompany('Escalation Test Contractor');
    const contractorId = await database.createUser({
      name: 'Escalation Contractor',
      email: 'escalation-contractor@example.test',
      role: 'contractor',
      companyId,
    });
    const officers = [];
    for (const level of [1, 2, 3]) {
      officers.push(await database.createUser({
        name: `Escalation Officer ${level}`,
        email: `escalation-officer-${level}@example.test`,
        role: 'officer',
        level,
      }));
    }
    const packageId = await database.createPackage('ESC-01');
    const overdue = new Date('2020-01-01T12:30:00.000Z');
    const grievance = await database.createTestGrievance({
      companyId,
      raisedBy: contractorId,
      packageId,
      officers,
      submittedAt: overdue,
      slaStartAt: overdue,
      ackDueAt: overdue,
      deadline: overdue,
    });

    const workerResults = await Promise.all([
      escalationService.processDue(),
      escalationService.processDue(),
    ]);

    expect(workerResults.reduce((total, count) => total + count, 0)).toBe(1);
    const current = await pool.query(
      'SELECT status, current_level, current_officer_id FROM grievances WHERE id = $1',
      [grievance.id]
    );
    expect(current.rows[0]).toMatchObject({
      status: 'Under review',
      current_level: 2,
      current_officer_id: officers[1],
    });
    const escalations = await pool.query(
      'SELECT from_level, to_level FROM grievance_escalations WHERE grievance_id = $1',
      [grievance.id]
    );
    expect(escalations.rows).toEqual([{ from_level: 1, to_level: 2 }]);
  });
});
