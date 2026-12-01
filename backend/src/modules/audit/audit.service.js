const { pool } = require('../../config/db');
const clock = require('../../core/clock');

async function record(client, entry) {
  const createdAt = entry.createdAt || await clock.now(client);
  const result = await client.query(
    `INSERT INTO audit_log
     (actor_id, entity_type, entity_id, action, field, old_value, new_value, created_at)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8)
     RETURNING id, actor_id, entity_type, entity_id, action, field, old_value, new_value, created_at`,
    [
      entry.actorId || null,
      entry.entityType,
      String(entry.entityId),
      entry.action,
      entry.field || null,
      entry.oldValue === undefined ? null : JSON.stringify(entry.oldValue),
      entry.newValue === undefined ? null : JSON.stringify(entry.newValue),
      createdAt,
    ]
  );
  return result.rows[0];
}

async function list(limit = 100) {
  const result = await pool.query(
    `SELECT a.id, a.actor_id, u.name AS actor_name, a.entity_type, a.entity_id,
            a.action, a.field, a.old_value, a.new_value, a.created_at
     FROM audit_log a
     LEFT JOIN users u ON u.id = a.actor_id
     ORDER BY a.created_at DESC, a.id DESC
     LIMIT $1`,
    [limit]
  );
  return result.rows;
}

module.exports = { list, record };
