jest.mock('../../src/config/db', () => ({
  pool: { query: jest.fn() },
  withTransaction: jest.fn(),
}));
jest.mock('bcrypt', () => ({ compare: jest.fn() }));

const { pool } = require('../../src/config/db');
const bcrypt = require('bcrypt');
const authService = require('../../src/modules/auth/auth.service');

describe('auth service user details', () => {
  const previousSecret = process.env.JWT_SECRET;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.JWT_SECRET = 'test-secret-with-sufficient-length';
  });

  afterAll(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  test('includes officer level in the login response', async () => {
    pool.query.mockResolvedValue({
      rows: [{
        id: 'officer-id',
        name: 'Officer',
        email: 'officer@example.com',
        password_hash: 'hash',
        role: 'officer',
        level: 1,
        company_id: null,
      }],
    });
    bcrypt.compare.mockResolvedValue(true);

    const result = await authService.login({
      email: 'officer@example.com',
      password: 'password',
    });

    expect(result.user.level).toBe(1);
    expect(pool.query.mock.calls[0][0]).toContain('role, level, company_id');
  });
});
