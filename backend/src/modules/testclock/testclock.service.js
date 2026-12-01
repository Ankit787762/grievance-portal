const { pool, withTransaction } = require('../../config/db');
const auditService = require('../audit/audit.service');
const AppError = require('../../utils/AppError');

const MAX_SAFE_OFFSET = BigInt(Number.MAX_SAFE_INTEGER);
const MIN_SAFE_OFFSET = BigInt(Number.MIN_SAFE_INTEGER);

function toResponse(row) {
  const offset = Number(row.offset_ms);
  if (!Number.isSafeInteger(offset)) {
    throw new AppError('The test clock offset is outside the supported range.', 500);
  }
  return { now: row.now, offset_ms: offset };
}

async function get() {
  const result = await pool.query(
    `SELECT now() + offset_ms * interval '1 millisecond' AS now, offset_ms
     FROM test_clock
     WHERE id = 1`
  );
  if (!result.rows[0]) throw new AppError('Test clock is not initialized.', 500);
  return toResponse(result.rows[0]);
}

async function update(change, userId) {
  return withTransaction(async (client) => {
    const current = await client.query(
      'SELECT offset_ms FROM test_clock WHERE id = 1 FOR UPDATE'
    );
    if (!current.rows[0]) throw new AppError('Test clock is not initialized.', 500);

    const oldOffset = BigInt(current.rows[0].offset_ms);
    if (oldOffset < MIN_SAFE_OFFSET || oldOffset > MAX_SAFE_OFFSET) {
      throw new AppError('The test clock offset is outside the supported range.', 500);
    }

    let updated;
    if (change.advance_ms !== undefined) {
      const newOffset = oldOffset + BigInt(change.advance_ms);
      if (newOffset < MIN_SAFE_OFFSET || newOffset > MAX_SAFE_OFFSET) {
        throw new AppError('The requested clock offset is outside the supported range.', 400);
      }
      updated = await client.query(
        `UPDATE test_clock
         SET offset_ms = $1, updated_by = $2, updated_at = now()
         WHERE id = 1
         RETURNING now() + offset_ms * interval '1 millisecond' AS now, offset_ms`,
        [newOffset.toString(), userId]
      );
    } else if (change.offset_ms !== undefined) {
      updated = await client.query(
        `UPDATE test_clock
         SET offset_ms = $1, updated_by = $2, updated_at = now()
         WHERE id = 1
         RETURNING now() + offset_ms * interval '1 millisecond' AS now, offset_ms`,
        [String(change.offset_ms), userId]
      );
    } else {
      updated = await client.query(
        `UPDATE test_clock
         SET offset_ms = (EXTRACT(EPOCH FROM ($1::timestamptz - now())) * 1000)::bigint,
             updated_by = $2,
             updated_at = now()
         WHERE id = 1
         RETURNING now() + offset_ms * interval '1 millisecond' AS now, offset_ms`,
        [change.set_to, userId]
      );
    }

    const response = toResponse(updated.rows[0]);
    await auditService.record(client, {
      actorId: userId,
      entityType: 'test_clock',
      entityId: '1',
      action: 'update',
      field: 'offset_ms',
      oldValue: { offset_ms: Number(oldOffset) },
      newValue: { offset_ms: response.offset_ms },
      createdAt: response.now,
    });
    return response;
  });
}

module.exports = { get, update };
