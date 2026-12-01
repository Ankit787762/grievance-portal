const { pool, withTransaction } = require('../../config/db');
const auditService = require('../audit/audit.service');
const AppError = require('../../utils/AppError');

async function list() {
  const result = await pool.query(
    'SELECT id, holiday_date, name FROM holidays ORDER BY holiday_date, name'
  );
  return result.rows;
}

async function create(input, actorId) {
  try {
    return await withTransaction(async (client) => {
      const result = await client.query(
        `INSERT INTO holidays (holiday_date, name)
         VALUES ($1, $2)
         RETURNING id, holiday_date, name`,
        [input.holiday_date, input.name]
      );
      const holiday = result.rows[0];
      await auditService.record(client, {
        actorId,
        entityType: 'holiday',
        entityId: holiday.id,
        action: 'create',
        newValue: { holiday_date: holiday.holiday_date, name: holiday.name },
      });
      return holiday;
    });
  } catch (err) {
    if (err.code === '23505' && err.constraint === 'holidays_holiday_date_key') {
      throw new AppError('A holiday already exists on this date.', 409);
    }
    throw err;
  }
}

async function remove(id, actorId) {
  return withTransaction(async (client) => {
    const result = await client.query(
      'DELETE FROM holidays WHERE id = $1 RETURNING id, holiday_date, name',
      [id]
    );
    const holiday = result.rows[0];
    if (!holiday) throw new AppError('Holiday not found.', 404);
    await auditService.record(client, {
      actorId,
      entityType: 'holiday',
      entityId: holiday.id,
      action: 'delete',
      oldValue: { holiday_date: holiday.holiday_date, name: holiday.name },
    });
    return { id: holiday.id };
  });
}

module.exports = { list, create, remove };
