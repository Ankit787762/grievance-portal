const path = require('path');
const { pool, withTransaction } = require('../../config/db');
const clock = require('../../core/clock');
const auditService = require('../audit/audit.service');
const fileStorage = require('../../config/fileStorage');
const AppError = require('../../utils/AppError');

async function findAccessibleGrievance(client, id, user) {
  const result = await client.query(
    `SELECT id FROM grievances g
     WHERE g.id = $1 AND (
       ($2 = 'admin')
       OR ($2 = 'officer' AND g.current_officer_id = $3)
       OR ($2 = 'contractor' AND g.company_id = $4)
     )`,
    [id, user.role, user.id, user.company_id || null]
  );
  if (!result.rows[0]) throw new AppError('Grievance not found.', 404);
}

async function add(id, files, options, user) {
  if (!files.length) throw new AppError('Choose at least one attachment.', 400);
  if (options.internal && user.role !== 'officer') {
    throw new AppError('Only assigned officers can upload internal attachments.', 403);
  }

  await findAccessibleGrievance(pool, id, user);
  if (options.parent_type) {
    const parentTable = options.parent_type === 'note' ? 'internal_notes' : 'grievance_messages';
    const authorColumn = options.parent_type === 'note' ? 'author_id' : 'sender_id';
    const parent = await pool.query(
      `SELECT id FROM ${parentTable}
       WHERE id = $1 AND grievance_id = $2 AND ${authorColumn} = $3`,
      [options.parent_id, id, user.id]
    );
    if (!parent.rows[0]) throw new AppError('Attachment parent not found.', 404);
    if (options.parent_type === 'message' && options.internal) {
      throw new AppError('Internal files must be attached to an internal note.', 400);
    }
  }

  const uploaded = [];
  try {
    for (const file of files) {
      const result = await fileStorage.upload(file, Boolean(options.internal));
      uploaded.push({
        ...result,
        file_name: path.basename(file.originalname).replace(/[^\w.-]/g, '_'),
        mime_type: file.mimetype,
        size_bytes: file.size,
      });
    }

    return await withTransaction(async (client) => {
      await findAccessibleGrievance(client, id, user);
      const createdAt = await clock.now(client);
      const rows = [];
      for (const file of uploaded) {
        const result = await client.query(
          `INSERT INTO attachments
           (grievance_id, message_id, note_id, is_internal, uploaded_by, file_name,
            mime_type, size_bytes, url, public_id, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
           RETURNING id, file_name, mime_type, size_bytes, is_internal, created_at`,
          [
            id,
            options.parent_type === 'message' ? options.parent_id : null,
            options.parent_type === 'note' ? options.parent_id : null,
            Boolean(options.internal),
            user.id,
            file.file_name,
            file.mime_type,
            file.size_bytes,
            file.secure_url,
            file.public_id,
            createdAt,
          ]
        );
        rows.push(result.rows[0]);
        await auditService.record(client, {
          actorId: user.id,
          entityType: 'attachment',
          entityId: result.rows[0].id,
          action: 'create',
          newValue: {
            grievance_id: id,
            file_name: file.file_name,
            mime_type: file.mime_type,
            is_internal: Boolean(options.internal),
          },
          createdAt,
        });
      }
      return rows;
    });
  } catch (err) {
    await Promise.all(uploaded.map((file) => fileStorage.destroy(
      file.public_id,
      file.resource_type,
      Boolean(options.internal)
    )));
    throw err;
  }
}

async function getDownload(id, attachmentId, user) {
  const result = await pool.query(
    `SELECT a.id, a.url, a.public_id, a.file_name, a.mime_type, a.is_internal,
            g.current_officer_id, g.company_id, g.raised_by
     FROM attachments a
     JOIN grievances g ON g.id = a.grievance_id
     WHERE a.id = $1 AND g.id = $2`,
    [attachmentId, id]
  );
  const attachment = result.rows[0];
  if (!attachment
    || (user.role === 'contractor' && attachment.company_id !== user.company_id)
    || (user.role === 'officer' && attachment.current_officer_id !== user.id)
    || (user.role === 'contractor' && attachment.is_internal)
    || (user.role !== 'contractor' && user.role !== 'officer' && user.role !== 'admin')) {
    throw new AppError('Attachment not found.', 404);
  }
  return attachment;
}

module.exports = { add, getDownload };
