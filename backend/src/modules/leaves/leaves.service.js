const { pool, withTransaction } = require('../../config/db');
const auditService = require('../audit/audit.service');
const AppError = require('../../utils/AppError');

async function list() {
  const result = await pool.query(
    `SELECT l.id, l.user_id, officer.name AS user_name,
            l.alternate_id, alternate.name AS alternate_name,
            l.start_date, l.end_date
     FROM user_leaves l
     JOIN users officer ON officer.id = l.user_id
     JOIN users alternate ON alternate.id = l.alternate_id
     ORDER BY l.start_date DESC, officer.name`
  );
  return result.rows;
}

async function create(input, actorId) {
  return withTransaction(async (client) => {
    const officers = await client.query(
      `SELECT id, level
       FROM users
       WHERE id = ANY($1::uuid[]) AND role = 'officer' AND is_active = TRUE
       ORDER BY id
       FOR UPDATE`,
      [[input.user_id, input.alternate_id]]
    );
    if (officers.rows.length !== 2) {
      throw new AppError('Both leave officers must be active officers.', 400);
    }
    if (officers.rows[0].level !== officers.rows[1].level) {
      throw new AppError('The alternate officer must be at the same level.', 400);
    }

    await client.query(
      'SELECT pg_advisory_xact_lock(hashtext($1), 0)',
      [input.user_id]
    );
    const overlap = await client.query(
      `SELECT id
       FROM user_leaves
       WHERE user_id = $1 AND start_date <= $3::date AND end_date >= $2::date
       LIMIT 1`,
      [input.user_id, input.start_date, input.end_date]
    );
    if (overlap.rows[0]) {
      throw new AppError('This officer already has leave during part of that period.', 409);
    }

    const result = await client.query(
      `INSERT INTO user_leaves (user_id, alternate_id, start_date, end_date)
       VALUES ($1, $2, $3, $4)
       RETURNING id, user_id, alternate_id, start_date, end_date`,
      [input.user_id, input.alternate_id, input.start_date, input.end_date]
    );
    const leave = result.rows[0];
    await auditService.record(client, {
      actorId,
      entityType: 'leave',
      entityId: leave.id,
      action: 'create',
      newValue: leave,
    });
    return leave;
  });
}

async function remove(id, actorId) {
  return withTransaction(async (client) => {
    const result = await client.query(
      `DELETE FROM user_leaves
       WHERE id = $1
       RETURNING id, user_id, alternate_id, start_date, end_date`,
      [id]
    );
    const leave = result.rows[0];
    if (!leave) throw new AppError('Leave record not found.', 404);
    await auditService.record(client, {
      actorId,
      entityType: 'leave',
      entityId: leave.id,
      action: 'delete',
      oldValue: leave,
    });
    return { id: leave.id };
  });
}

module.exports = { list, create, remove };
