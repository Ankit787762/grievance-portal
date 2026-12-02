jest.mock('../../src/config/db', () => ({
  pool: { query: jest.fn() },
  withTransaction: jest.fn(),
}));
jest.mock('../../src/core/clock', () => ({
  now: jest.fn(),
}));
jest.mock('../../src/modules/audit/audit.service', () => ({
  record: jest.fn(),
}));

const { withTransaction } = require('../../src/config/db');
const clock = require('../../src/core/clock');
const auditService = require('../../src/modules/audit/audit.service');
const packagesService = require('../../src/modules/packages/packages.service');

describe('package creation audit', () => {
  const client = { query: jest.fn() };
  const createdAt = new Date('2026-01-01T00:00:00Z');
  const packageRecord = { id: 'package-id', code: 'PKG-1', name: 'Road project' };

  beforeEach(() => {
    jest.clearAllMocks();
    withTransaction.mockImplementation((callback) => callback(client));
    clock.now.mockResolvedValue(createdAt);
    client.query.mockResolvedValue({ rows: [packageRecord] });
  });

  test('records the package details and actor in the creation audit entry', async () => {
    await packagesService.create(
      { code: packageRecord.code, name: packageRecord.name },
      'admin-id'
    );

    expect(auditService.record).toHaveBeenCalledWith(client, {
      actorId: 'admin-id',
      entityType: 'package',
      entityId: packageRecord.id,
      action: 'create',
      newValue: { code: packageRecord.code, name: packageRecord.name },
      createdAt,
    });
  });
});
