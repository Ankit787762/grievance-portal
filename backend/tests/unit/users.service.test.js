jest.mock('../../src/config/db', () => {
  const client = { query: jest.fn() };
  return {
    pool: { query: jest.fn() },
    withTransaction: jest.fn((callback) => callback(client)),
    __client: client,
  };
});
jest.mock('../../src/modules/audit/audit.service', () => ({ record: jest.fn() }));

const { __client: client } = require('../../src/config/db');
const usersService = require('../../src/modules/users/users.service');

describe('officer deactivation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('prevents disabling an officer assigned to an unresolved grievance', async () => {
    client.query.mockImplementation(async (sql) => {
      if (sql.includes('SELECT id, role, is_active FROM users')) {
        return { rows: [{ id: 'officer-id', role: 'officer', is_active: true }] };
      }
      if (sql.includes('FROM grievances')) return { rows: [{ id: 'grievance-id' }] };
      return { rows: [] };
    });

    await expect(usersService.updateActive('officer-id', false, 'admin-id')).rejects.toMatchObject({
      status: 409,
    });
    expect(client.query).not.toHaveBeenCalledWith(
      expect.stringContaining('UPDATE users SET is_active'),
      expect.anything()
    );
  });
});
