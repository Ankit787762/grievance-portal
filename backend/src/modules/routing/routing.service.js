const { pool, withTransaction } = require('../../config/db');
const clock = require('../../core/clock');
const AppError = require('../../utils/AppError');

async function list(packageId, category) {
  const result = await pool.query(
    `SELECT rr.id, rr.package_id, rr.category, rr.level, rr.officer_id,
            u.name AS officer_name
     FROM routing_rules rr
     JOIN users u ON u.id = rr.officer_id
     WHERE rr.package_id = $1 AND rr.category = $2
     ORDER BY rr.level`,
    [packageId, category]
  );
  return result.rows;
}

async function save(input, actorId) {
  return withTransaction(async (client) => {
    const officerResult = await client.query(
      `SELECT id, level
       FROM users
       WHERE id = $1 AND role = 'officer' AND is_active = TRUE`,
      [input.officer_id]
    );
    if (!officerResult.rows[0] || officerResult.rows[0].level !== input.level) {
      throw new AppError('Choose an active officer from the selected level.', 400);
    }

    const now = await clock.now(client);
    const result = await client.query(
      `INSERT INTO routing_rules (category, package_id, level, officer_id, updated_at)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (category, package_id, level)
       DO UPDATE SET officer_id = EXCLUDED.officer_id, updated_at = EXCLUDED.updated_at
       RETURNING id, package_id, category, level, officer_id`,
      [input.category, input.package_id, input.level, input.officer_id, now]
    );
    await client.query(
      `INSERT INTO audit_log (actor_id, entity_type, entity_id, action, field, new_value, created_at)
       VALUES ($1, 'routing_rule', $2, 'upsert', 'officer_id', $3::jsonb, $4)`,
      [
        actorId,
        result.rows[0].id,
        JSON.stringify({ officer_id: input.officer_id, level: input.level }),
        now,
      ]
    );
    return result.rows[0];
  });
}

module.exports = { list, save };
