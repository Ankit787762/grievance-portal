jest.mock('../../src/config/db', () => {
  const client = { query: jest.fn() };
  return {
    withTransaction: jest.fn((callback) => callback(client)),
    __client: client,
  };
});
jest.mock('../../src/core/clock', () => ({ now: jest.fn() }));
jest.mock('../../src/core/slaPolicy', () => ({ deadlines: jest.fn() }));

const { __client: client } = require('../../src/config/db');
const clock = require('../../src/core/clock');
const slaPolicy = require('../../src/core/slaPolicy');
const escalationService = require('../../src/core/escalation.service');

describe('escalation service', () => {
  const now = new Date('2026-12-10T12:30:00.000Z');

  beforeEach(() => {
    jest.clearAllMocks();
    clock.now.mockResolvedValue(now);
    slaPolicy.deadlines.mockResolvedValue({
      sla_start_at: new Date('2026-12-11T03:30:00.000Z'),
      current_deadline: new Date('2026-12-18T12:30:00.000Z'),
    });
  });

  test('escalates an overdue grievance to the active alternate officer', async () => {
    client.query.mockImplementation(async (sql) => {
      if (sql.includes('SELECT * FROM grievances')) {
        return { rows: [{
          id: 'grievance-id',
          grievance_no: 'GRV-2026-000001',
          status: 'Submitted',
          current_level: 1,
          reopen_count: 0,
          raised_by: 'contractor-id',
          current_officer_id: 'officer-l1',
          officer_l2_id: 'officer-l2',
          officer_l3_id: 'officer-l3',
        }] };
      }
      if (sql.includes('FROM user_leaves')) return { rows: [{ id: 'officer-l2-alt' }] };
      if (sql.includes('SELECT id FROM users')) return { rows: [{ id: 'officer-l2' }] };
      if (sql.includes('INSERT INTO grievance_escalations')) return { rows: [{ id: 'escalation-id' }] };
      return { rows: [] };
    });

    await expect(escalationService.processDue()).resolves.toBe(1);
    expect(slaPolicy.deadlines).toHaveBeenCalledWith(
      client,
      now,
      2
    );
    const update = client.query.mock.calls.find(([sql]) => sql.includes('UPDATE grievances'));
    expect(update[1]).toEqual([
      2,
      'officer-l2-alt',
      new Date('2026-12-11T03:30:00.000Z'),
      new Date('2026-12-18T12:30:00.000Z'),
      'grievance-id',
    ]);
  });

  test('does not alter cases that are not overdue', async () => {
    client.query.mockResolvedValue({ rows: [] });

    await expect(escalationService.processDue()).resolves.toBe(0);
    expect(slaPolicy.deadlines).not.toHaveBeenCalled();
  });
});
