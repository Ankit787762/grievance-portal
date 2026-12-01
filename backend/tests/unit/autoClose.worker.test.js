jest.mock('../../src/config/db', () => {
  const client = { query: jest.fn() };
  return {
    withTransaction: jest.fn((callback) => callback(client)),
    __client: client,
  };
});
jest.mock('../../src/core/clock', () => ({ now: jest.fn() }));

const { __client: client } = require('../../src/config/db');
const clock = require('../../src/core/clock');
const autoCloseWorker = require('../../src/jobs/autoClose.worker');

describe('auto-close worker', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clock.now.mockResolvedValue(new Date('2026-12-20T12:30:00.000Z'));
  });

  test('closes resolved grievances after their acceptance deadline', async () => {
    client.query.mockImplementation(async (sql) => {
      if (sql.includes('SELECT * FROM grievances')) {
        return { rows: [{
          id: 'grievance-id',
          grievance_no: 'GRV-2026-000001',
          current_level: 1,
          raised_by: 'contractor-id',
          current_officer_id: 'officer-id',
        }] };
      }
      return { rows: [] };
    });

    await expect(autoCloseWorker.processDue()).resolves.toBe(1);
    expect(client.query.mock.calls.some(([sql]) => sql.includes("SET status = 'Closed'"))).toBe(true);
    expect(client.query.mock.calls.some(([sql]) => sql.includes("'auto_closed'"))).toBe(true);
  });
});
