const { prisma, pool } = require('../../config/db');
const clock = require('../../core/clock');

async function record(client, entry) {
  if (client?.auditLog?.create) {
    const createdAt = entry.createdAt || await clock.now();
    return client.auditLog.create({
      data: {
        actorId: entry.actorId || null,
        entityType: entry.entityType,
        entityId: String(entry.entityId),
        action: entry.action,
        field: entry.field || null,
        oldValue: entry.oldValue === undefined ? undefined : entry.oldValue,
        newValue: entry.newValue === undefined ? undefined : entry.newValue,
        createdAt,
      },
    });
  }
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
  if (prisma) {
    const entries = await prisma.auditLog.findMany({
      take: limit,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: { actor: { select: { name: true } } },
    });
    return entries.map((entry) => ({
      id: entry.id.toString(),
      actor_id: entry.actorId,
      actor_name: entry.actor?.name || null,
      entity_type: entry.entityType,
      entity_id: entry.entityId,
      action: entry.action,
      field: entry.field,
      old_value: entry.oldValue,
      new_value: entry.newValue,
      created_at: entry.createdAt,
    }));
  }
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
