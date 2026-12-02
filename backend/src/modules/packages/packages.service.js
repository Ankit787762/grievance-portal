const { pool, withTransaction } = require('../../config/db');
const clock = require('../../core/clock');
const auditService = require('../audit/audit.service');
const AppError = require('../../utils/AppError');

async function list() {
  const result = await pool.query('SELECT id, code, name FROM packages ORDER BY code ASC');
  return result.rows;
}

async function create({ code, name }, actorId) {
  try {
    return await withTransaction(async (client) => {
      const result = await client.query(
        'INSERT INTO packages (code, name) VALUES ($1, $2) RETURNING id, code, name',
        [code, name]
      );
      const packageRecord = result.rows[0];
      await auditService.record(client, {
        actorId,
        entityType: 'package',
        entityId: packageRecord.id,
        action: 'create',
        newValue: { code: packageRecord.code, name: packageRecord.name },
        createdAt: await clock.now(client),
      });
      return packageRecord;
    });
  } catch (err) {
    if (err.code === '23505' && err.constraint === 'packages_code_key') {
      throw new AppError('A package with this code already exists.', 409);
    }
    throw err;
  }
}

module.exports = { list, create };
