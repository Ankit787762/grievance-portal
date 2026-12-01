const { pool } = require('../../config/db');
const AppError = require('../../utils/AppError');

async function list(userId) {
  const result = await pool.query(
    `SELECT id, grievance_id, channel, event, subject, body, is_read, created_at
     FROM notifications_outbox
     WHERE user_id = $1 AND channel = 'in_app'
     ORDER BY created_at DESC
     LIMIT 100`,
    [userId]
  );
  return result.rows;
}

async function markRead(id, userId) {
  const result = await pool.query(
    `UPDATE notifications_outbox
     SET is_read = TRUE
     WHERE id = $1 AND user_id = $2
     RETURNING id, is_read`,
    [id, userId]
  );
  if (!result.rows[0]) throw new AppError('Notification not found.', 404);
  return result.rows[0];
}

module.exports = { list, markRead };
