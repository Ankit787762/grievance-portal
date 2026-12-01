const { withTransaction } = require('../config/db');
const clock = require('../core/clock');

async function processDue() {
  return withTransaction(async (client) => {
    const now = await clock.now(client);
    const result = await client.query(
      `SELECT * FROM grievances
       WHERE status = 'Resolved' AND auto_close_at <= $1
       ORDER BY auto_close_at
       LIMIT 50 FOR UPDATE SKIP LOCKED`,
      [now]
    );
    for (const grievance of result.rows) {
      await client.query(
        `UPDATE grievances SET status = 'Closed', closed_at = $1, updated_at = $1 WHERE id = $2`,
        [now, grievance.id]
      );
      await client.query(
        `INSERT INTO grievance_history
         (grievance_id, action, from_status, to_status, from_level, to_level, actor_id, detail, created_at)
         VALUES ($1, 'auto_closed', 'Resolved', 'Closed', $2, $2, NULL,
                 'Resolution acceptance period expired.', $3)`,
        [grievance.id, grievance.current_level, now]
      );
      await client.query(
        `INSERT INTO audit_log
         (entity_type, entity_id, action, field, old_value, new_value, created_at)
         VALUES ('grievance', $1, 'update', 'status', '{"status":"Resolved"}'::jsonb,
                 '{"status":"Closed"}'::jsonb, $2)`,
        [grievance.id, now]
      );
      const recipients = [...new Set([grievance.raised_by, grievance.current_officer_id].filter(Boolean))];
      for (const userId of recipients) {
        for (const channel of ['in_app', 'email']) {
          await client.query(
            `INSERT INTO notifications_outbox
             (user_id, grievance_id, channel, event, subject, body, created_at)
             VALUES ($1, $2, $3, 'auto_closed', $4, $5, $6)`,
            [
              userId,
              grievance.id,
              channel,
              `Grievance ${grievance.grievance_no}: Closed`,
              `${grievance.grievance_no} was automatically closed after the response period expired.`,
              now,
            ]
          );
        }
      }
    }
    return result.rows.length;
  });
}

module.exports = { processDue };
