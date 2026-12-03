const mockQueryRawUnsafe = jest.fn();
const mockExecuteRawUnsafe = jest.fn();

jest.mock('@prisma/client', () => ({
  PrismaClient: jest.fn().mockImplementation(() => ({
    $queryRawUnsafe: mockQueryRawUnsafe,
    $executeRawUnsafe: mockExecuteRawUnsafe,
    $disconnect: jest.fn(),
  })),
}));

const { pool } = require('../../src/config/db');

describe('Prisma raw query adapter', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('returns rows from a SELECT query that begins with a CTE', async () => {
    const rows = [{ n: 42 }];
    mockQueryRawUnsafe.mockResolvedValue(rows);

    await expect(
      pool.query('WITH value AS (SELECT $1::int AS n) SELECT n FROM value', [42])
    ).resolves.toEqual({ rows, rowCount: 1 });

    expect(mockQueryRawUnsafe).toHaveBeenCalledWith(
      'WITH value AS (SELECT $1::int AS n) SELECT n FROM value',
      42
    );
    expect(mockExecuteRawUnsafe).not.toHaveBeenCalled();
  });
});
