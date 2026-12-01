jest.mock('../../src/config/db', () => {
  const client = { query: jest.fn() };
  return {
    pool: { query: jest.fn() },
    withTransaction: jest.fn((callback) => callback(client)),
    __client: client,
  };
});
jest.mock('../../src/core/clock', () => ({ now: jest.fn() }));
jest.mock('../../src/core/slaPolicy', () => ({ deadlines: jest.fn() }));
jest.mock('../../src/core/workingDays', () => ({
  addWorkingDays: jest.fn(),
  countWorkingDays: jest.fn(),
}));
jest.mock('../../src/core/officerAssignment', () => ({
  assignCurrentOfficer: jest.fn(),
}));
jest.mock('../../src/modules/audit/audit.service', () => ({
  record: jest.fn(),
}));

const { __client: client } = require('../../src/config/db');
const clock = require('../../src/core/clock');
const slaPolicy = require('../../src/core/slaPolicy');
const workingDays = require('../../src/core/workingDays');
const officerAssignment = require('../../src/core/officerAssignment');
const grievancesService = require('../../src/modules/grievances/grievances.service');

describe('grievance submission leave routing', () => {
  const submittedAt = new Date('2026-12-10T12:30:00.000Z');
  const deadlineValues = {
    sla_start_at: new Date('2026-12-11T03:30:00.000Z'),
    ack_due_at: new Date('2026-12-14T12:30:00.000Z'),
    current_deadline: new Date('2026-12-18T12:30:00.000Z'),
  };
  const user = { id: 'contractor-id', company_id: 'company-id', role: 'contractor' };
  const input = {
    package_id: 'package-id',
    category: 'payment_delay',
    subject: 'Unpaid running bill',
    description: 'The running bill is overdue.',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    clock.now.mockResolvedValue(submittedAt);
    slaPolicy.deadlines.mockResolvedValue(deadlineValues);
    workingDays.addWorkingDays.mockResolvedValue(deadlineValues.current_deadline);
    client.query.mockImplementation(async (sql) => {
      if (sql.includes('SELECT id FROM packages')) return { rows: [{ id: 'package-id' }] };
      if (sql.includes('SELECT rr.level')) {
        return { rows: [
          { level: 1, officer_id: 'officer-l1' },
          { level: 2, officer_id: 'officer-l2' },
          { level: 3, officer_id: 'officer-l3' },
        ] };
      }
      if (sql.includes('INSERT INTO grievances')) {
        return { rows: [{
          id: 'grievance-id',
          grievance_no: 'GRV-2026-000001',
          status: 'Submitted',
          current_level: 1,
          current_deadline: deadlineValues.current_deadline,
        }] };
      }
      return { rows: [] };
    });
  });

  test('assigns a new grievance to the active alternate and records the redirect', async () => {
    officerAssignment.assignCurrentOfficer.mockResolvedValue({
      officerId: 'officer-l1-alt',
      redirected: true,
    });

    await grievancesService.create(input, user);

    const insert = client.query.mock.calls.find(([sql]) => sql.includes('INSERT INTO grievances'));
    expect(insert[1].slice(9, 13)).toEqual([
      'officer-l1',
      'officer-l2',
      'officer-l3',
      'officer-l1-alt',
    ]);
    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining("'leave_redirected'"),
      expect.arrayContaining(['officer-l1', 'officer-l1-alt'])
    );
    expect(officerAssignment.assignCurrentOfficer).toHaveBeenCalledWith(
      client,
      'officer-l1',
      1,
      submittedAt
    );
  });

  test('does not create a grievance when a level officer on leave lacks an active alternate', async () => {
    officerAssignment.assignCurrentOfficer.mockResolvedValue({
      officerId: null,
      reason: 'missing_alternate',
    });

    await expect(grievancesService.create(input, user)).rejects.toMatchObject({
      status: 409,
    });
    expect(client.query).not.toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO grievances'),
      expect.anything()
    );
  });

  test('requires complete three-level routing before submission', async () => {
    client.query.mockImplementation(async (sql) => {
      if (sql.includes('SELECT id FROM packages')) return { rows: [{ id: 'package-id' }] };
      if (sql.includes('SELECT rr.level')) return { rows: [{ level: 1, officer_id: 'officer-l1' }] };
      return { rows: [] };
    });

    await expect(grievancesService.create(input, user)).rejects.toMatchObject({
      status: 409,
      message: 'Complete active officer routing for all three levels before submitting this grievance.',
    });
    expect(officerAssignment.assignCurrentOfficer).not.toHaveBeenCalled();
  });

  test('allows the Level 3 officer to resolve a breached grievance', async () => {
    client.query.mockImplementation(async (sql) => {
      if (sql.includes('SELECT * FROM grievances')) {
        return { rows: [{
          id: 'grievance-id',
          status: 'Breached',
          current_level: 3,
          current_officer_id: 'officer-l3',
        }] };
      }
      if (sql.includes('INSERT INTO grievance_messages')) return { rows: [{ id: 'message-id' }] };
      return { rows: [] };
    });

    await expect(grievancesService.resolve(
      'grievance-id',
      'The issue is resolved.',
      { id: 'officer-l3', role: 'officer' }
    )).resolves.toMatchObject({ status: 'Resolved' });
    expect(client.query).toHaveBeenCalledWith(
      expect.stringContaining("SET status = 'Resolved'"),
      expect.arrayContaining(['The issue is resolved.', 'grievance-id'])
    );
  });
});
