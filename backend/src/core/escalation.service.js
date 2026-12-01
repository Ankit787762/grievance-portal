const { withTransaction } = require('../config/db');
const clock = require('./clock');
const slaPolicy = require('./slaPolicy');

async function findCurrentOfficer(client, officerId, level, now) {
  const active = await client.query(
    `SELECT id FROM users
     WHERE id = $1 AND role = 'officer' AND level = $2 AND is_active = TRUE`,
    [officerId, level]
  );
  if (!active.rows[0]) return null;

  const alternate = await client.query(
    `SELECT alternate.id
     FROM user_leaves leave_record
     JOIN users alternate ON alternate.id = leave_record.alternate_id
     WHERE leave_record.user_id = $1
       AND leave_record.start_date <= ($2::timestamptz AT TIME ZONE 'Asia/Kolkata')::date
       AND leave_record.end_date >= ($2::timestamptz AT TIME ZONE 'Asia/Kolkata')::date
       AND alternate.role = 'officer' AND alternate.level = $3 AND alternate.is_active = TRUE
     ORDER BY leave_record.end_date DESC
     LIMIT 1`,
    [officerId, now, level]
  );
  return alternate.rows[0]?.id || active.rows[0].id;
}

async function addNotifications(client, grievance, recipients, event, status, now) {
  for (const recipientId of [...new Set(recipients.filter(Boolean))]) {
    for (const channel of ['in_app', 'email']) {
      await client.query(
        `INSERT INTO notifications_outbox
         (user_id, grievance_id, channel, event, subject, body, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          recipientId,
          grievance.id,
          channel,
          event,
          `Grievance ${grievance.grievance_no}: ${status}`,
          `${grievance.grievance_no} is now ${status}.`,
          now,
        ]
      );
    }
  }
}

async function recordAudit(client, grievance, status, level, now) {
  await client.query(
    `INSERT INTO audit_log
     (entity_type, entity_id, action, field, old_value, new_value, created_at)
     VALUES ('grievance', $1, 'update', 'workflow', $2::jsonb, $3::jsonb, $4)`,
    [
      grievance.id,
      JSON.stringify({ status: grievance.status, current_level: grievance.current_level }),
      JSON.stringify({ status, current_level: level }),
      now,
    ]
  );
}

async function escalate(grievance, client, now) {
  const fromLevel = grievance.current_level;
  let targetLevel = fromLevel + 1;
  let targetOfficerId = null;
  while (targetLevel <= 3 && !targetOfficerId) {
    const routedOfficerId = grievance[`officer_l${targetLevel}_id`];
    if (routedOfficerId) {
      targetOfficerId = await findCurrentOfficer(client, routedOfficerId, targetLevel, now);
    }
    if (!targetOfficerId) targetLevel += 1;
  }

  if (targetLevel > 3) {
    console.error(`Cannot escalate ${grievance.grievance_no}: no active next-level officer is configured.`);
    return false;
  }

  const currentOfficerId = await findCurrentOfficer(
    client,
    targetOfficerId,
    targetLevel,
    now
  );
  if (!currentOfficerId) return false;
  const deadlines = await slaPolicy.deadlines(client, now, targetLevel);
  const escalation = await client.query(
    `INSERT INTO grievance_escalations
     (grievance_id, cycle, from_level, to_level, from_officer_id, to_officer_id, escalated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (grievance_id, cycle, from_level) DO NOTHING
     RETURNING id`,
    [
      grievance.id,
      grievance.reopen_count,
      fromLevel,
      targetLevel,
      grievance.current_officer_id,
      currentOfficerId,
      now,
    ]
  );
  if (!escalation.rows[0]) return false;

  await client.query(
    `UPDATE grievances
     SET status = 'Under review', current_level = $1, current_officer_id = $2,
         level_started_at = $3, original_deadline = $4, current_deadline = $4,
         ack_due_at = NULL, updated_at = $3
     WHERE id = $5`,
    [targetLevel, currentOfficerId, deadlines.sla_start_at, deadlines.current_deadline, grievance.id]
  );
  await client.query(
    `INSERT INTO grievance_history
     (grievance_id, action, from_status, to_status, from_level, to_level,
      actor_id, from_officer_id, to_officer_id, detail, created_at)
     VALUES ($1, 'escalated', $2, 'Under review', $3, $4, NULL, $5, $6, $7, $8)`,
    [
      grievance.id,
      grievance.status,
      fromLevel,
      targetLevel,
      grievance.current_officer_id,
      currentOfficerId,
      `SLA deadline missed; escalated to Level ${targetLevel}.`,
      now,
    ]
  );
  await recordAudit(client, grievance, 'Under review', targetLevel, now);
  await addNotifications(
    client,
    grievance,
    [grievance.raised_by, currentOfficerId],
    'escalated',
    `Under review at Level ${targetLevel}`,
    now
  );
  return true;
}

async function breach(grievance, client, now) {
  const result = await client.query(
    `INSERT INTO grievance_escalations
     (grievance_id, cycle, from_level, to_level, from_officer_id, to_officer_id, escalated_at)
     VALUES ($1, $2, 3, NULL, $3, NULL, $4)
     ON CONFLICT (grievance_id, cycle, from_level) DO NOTHING
     RETURNING id`,
    [grievance.id, grievance.reopen_count, grievance.current_officer_id, now]
  );
  if (!result.rows[0]) return false;
  await client.query(
    `UPDATE grievances SET status = 'Breached', breached_at = $1, updated_at = $1 WHERE id = $2`,
    [now, grievance.id]
  );
  await client.query(
    `INSERT INTO grievance_history
     (grievance_id, action, from_status, to_status, from_level, to_level,
      actor_id, from_officer_id, detail, created_at)
     VALUES ($1, 'breached', $2, 'Breached', 3, NULL, NULL, $3, 'Level 3 SLA deadline missed.', $4)`,
    [grievance.id, grievance.status, grievance.current_officer_id, now]
  );
  await recordAudit(client, grievance, 'Breached', 3, now);
  await addNotifications(
    client,
    grievance,
    [grievance.raised_by, grievance.current_officer_id],
    'breached',
    'Breached',
    now
  );
  return true;
}

async function processDue() {
  return withTransaction(async (client) => {
    const now = await clock.now(client);
    const result = await client.query(
      `SELECT * FROM grievances
       WHERE (status = 'Submitted' AND ack_due_at <= $1)
          OR (status IN ('Acknowledged', 'Under review', 'Reopened') AND current_deadline <= $1)
       ORDER BY COALESCE(ack_due_at, current_deadline)
       LIMIT 50 FOR UPDATE SKIP LOCKED`,
      [now]
    );
    let updated = 0;
    for (const grievance of result.rows) {
      const changed = grievance.current_level >= 3
        ? await breach(grievance, client, now)
        : await escalate(grievance, client, now);
      if (changed) updated += 1;
    }
    return updated;
  });
}

module.exports = { processDue };
