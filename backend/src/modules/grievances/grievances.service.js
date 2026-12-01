const { pool, withTransaction } = require('../../config/db');
const clock = require('../../core/clock');
const slaPolicy = require('../../core/slaPolicy');
const AppError = require('../../utils/AppError');
const duplicateService = require('./duplicate.service');

function accessClause(roleParameter, companyParameter, userParameter) {
  return `($${roleParameter} = 'admin'
    OR ($${roleParameter} = 'contractor' AND g.company_id = $${companyParameter})
    OR ($${roleParameter} = 'officer' AND g.current_officer_id = $${userParameter}))`;
}

async function create(input, user) {
  if (!user.company_id) throw new AppError('Contractor company is missing.', 400);

  return withTransaction(async (client) => {
    const packageResult = await client.query(
      'SELECT id FROM packages WHERE id = $1',
      [input.package_id]
    );
    if (!packageResult.rows[0]) throw new AppError('Selected package was not found.', 404);

    const routingResult = await client.query(
      `SELECT rr.level, rr.officer_id
       FROM routing_rules rr
       JOIN users u ON u.id = rr.officer_id AND u.is_active = TRUE
       WHERE rr.package_id = $1 AND rr.category = $2`,
      [input.package_id, input.category]
    );
    const officersByLevel = Object.fromEntries(
      routingResult.rows.map((routing) => [routing.level, routing.officer_id])
    );
    if (!officersByLevel[1]) {
      throw new AppError('No Level 1 officer is configured for this package and category. Ask an administrator to configure routing.', 409);
    }

    if (input.duplicate_of) {
      const duplicateResult = await client.query(
        'SELECT id FROM grievances WHERE id = $1 AND company_id = $2',
        [input.duplicate_of, user.company_id]
      );
      if (!duplicateResult.rows[0]) {
        throw new AppError('The linked grievance was not found for your company.', 404);
      }
    }

    const submittedAt = await clock.now(client);
    const deadlines = await slaPolicy.deadlines(client, submittedAt, 1);
    const officerId = officersByLevel[1];
    const result = await client.query(
      `INSERT INTO grievances (
         company_id, raised_by, package_id, category, subject, description,
         amount_involved, related_ref, duplicate_of, officer_l1_id, officer_l2_id,
         officer_l3_id, current_officer_id, submitted_at, sla_start_at, level_started_at,
         ack_due_at, original_deadline, current_deadline
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $10, $13, $14, $14, $15, $16, $16)
       RETURNING id, grievance_no, status, current_level, current_deadline`,
      [
        user.company_id,
        user.id,
        input.package_id,
        input.category,
        input.subject,
        input.description,
        input.amount_involved ?? null,
        input.related_ref || null,
        input.duplicate_of || null,
        officerId,
        officersByLevel[2] || null,
        officersByLevel[3] || null,
        submittedAt,
        deadlines.sla_start_at,
        deadlines.ack_due_at,
        deadlines.current_deadline,
      ]
    );
    const grievance = result.rows[0];

    await client.query(
      `INSERT INTO grievance_history (
         grievance_id, action, to_status, from_level, to_level, actor_id, to_officer_id, detail, created_at
       ) VALUES ($1, 'submitted', 'Submitted', 1, 1, $2, $3, 'Grievance submitted by contractor', $4)`,
      [grievance.id, user.id, officerId, submittedAt]
    );
    await client.query(
      `INSERT INTO audit_log (actor_id, entity_type, entity_id, action, new_value, created_at)
       VALUES ($1, 'grievance', $2, 'create', $3::jsonb, $4)`,
      [user.id, grievance.id, JSON.stringify(grievance), submittedAt]
    );

    const recipients = [...new Set([user.id, officerId])];
    for (const recipientId of recipients) {
      for (const channel of ['in_app', 'email']) {
        await client.query(
          `INSERT INTO notifications_outbox (user_id, grievance_id, channel, event, subject, body, created_at)
           VALUES ($1, $2, $3, 'submitted', $4, $5, $6)`,
          [
            recipientId,
            grievance.id,
            channel,
            `Grievance ${grievance.grievance_no} submitted`,
            `A grievance was submitted and is assigned at Level 1.`,
            submittedAt,
          ]
        );
      }
    }
    return grievance;
  });
}

async function list(user, status) {
  const result = await pool.query(
    `SELECT g.id, g.grievance_no, g.subject, g.category, g.status, g.current_level,
            g.current_deadline, g.submitted_at, g.company_id, c.name AS company_name,
            officer.name AS current_officer_name
     FROM grievances g
     JOIN companies c ON c.id = g.company_id
     LEFT JOIN users officer ON officer.id = g.current_officer_id
     WHERE ${accessClause(1, 2, 3)}
       AND ($4::text IS NULL OR g.status = $4)
     ORDER BY g.submitted_at DESC`,
    [user.role, user.company_id || null, user.id, status || null]
  );
  return result.rows;
}

async function get(id, user) {
  const result = await pool.query(
    `SELECT g.*, c.name AS company_name, p.code AS package_code, p.name AS package_name,
            raised.name AS raised_by_name, officer.name AS current_officer_name
     FROM grievances g
     JOIN companies c ON c.id = g.company_id
     JOIN packages p ON p.id = g.package_id
     JOIN users raised ON raised.id = g.raised_by
     LEFT JOIN users officer ON officer.id = g.current_officer_id
     WHERE g.id = $1 AND ${accessClause(2, 3, 4)}`,
    [id, user.role, user.company_id || null, user.id]
  );
  const grievance = result.rows[0];
  if (!grievance) throw new AppError('Grievance not found.', 404);

  const [messages, history, attachments] = await Promise.all([
    pool.query(
      `SELECT m.*, u.name AS sender_name
       FROM grievance_messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.grievance_id = $1
       ORDER BY m.created_at`,
      [id]
    ),
    pool.query(
      `SELECT h.*, actor.name AS actor_name,
              from_officer.name AS from_officer_name, to_officer.name AS to_officer_name
       FROM grievance_history h
       LEFT JOIN users actor ON actor.id = h.actor_id
       LEFT JOIN users from_officer ON from_officer.id = h.from_officer_id
       LEFT JOIN users to_officer ON to_officer.id = h.to_officer_id
       WHERE h.grievance_id = $1
       ORDER BY h.created_at`,
      [id]
    ),
    pool.query(
      `SELECT id, file_name, mime_type, size_bytes, url, is_internal, created_at
       FROM attachments
       WHERE grievance_id = $1 AND ($2::boolean OR is_internal = FALSE)
       ORDER BY created_at`,
      [id, user.role !== 'contractor']
    ),
  ]);
  let notes = [];
  if (user.role !== 'contractor') {
    const noteResult = await pool.query(
      `SELECT n.*, u.name AS author_name
       FROM internal_notes n
       JOIN users u ON u.id = n.author_id
       WHERE n.grievance_id = $1
       ORDER BY n.created_at`,
      [id]
    );
    notes = noteResult.rows;
  }
  return {
    grievance,
    messages: messages.rows,
    history: history.rows,
    attachments: attachments.rows,
    notes,
  };
}

async function duplicates(query, user) {
  const { package_id: packageId, category, subject } = query;
  if (!packageId || !category || !subject) return [];
  const now = await clock.now();
  return duplicateService.findSimilar(pool, {
    companyId: user.company_id,
    packageId,
    category,
    subject,
    now,
  });
}

async function requireAssignedOfficer(client, id, user) {
  const result = await client.query(
    'SELECT * FROM grievances WHERE id = $1 AND current_officer_id = $2',
    [id, user.id]
  );
  if (!result.rows[0]) throw new AppError('Grievance not found or is not assigned to you.', 404);
  return result.rows[0];
}

async function acknowledge(id, user) {
  return withTransaction(async (client) => {
    const grievance = await requireAssignedOfficer(client, id, user);
    if (grievance.status !== 'Submitted') throw new AppError('This grievance has already been acknowledged.', 409);
    const now = await clock.now(client);
    await client.query(
      `UPDATE grievances SET status = 'Acknowledged', acknowledged_at = $1, updated_at = $1
       WHERE id = $2`,
      [now, id]
    );
    await client.query(
      `INSERT INTO grievance_history
       (grievance_id, action, from_status, to_status, from_level, to_level, actor_id, detail, created_at)
       VALUES ($1, 'acknowledged', 'Submitted', 'Acknowledged', $2, $2, $3, 'Acknowledged by Level officer', $4)`,
      [id, grievance.current_level, user.id, now]
    );
    await client.query(
      `INSERT INTO grievance_messages (grievance_id, sender_id, sender_role, kind, body, created_at)
       VALUES ($1, $2, 'officer', 'message', 'Acknowledged the grievance and begun review.', $3)`,
      [id, user.id, now]
    );
    return { id, status: 'Acknowledged' };
  });
}

async function requestInfo(id, message, user) {
  const body = typeof message === 'string' ? message.trim() : '';
  if (!body) throw new AppError('Please write a message first.', 400);
  return withTransaction(async (client) => {
    const grievance = await requireAssignedOfficer(client, id, user);
    if (!['Acknowledged', 'Under review', 'Reopened'].includes(grievance.status)) {
      throw new AppError('This grievance cannot request contractor information in its current status.', 409);
    }
    const now = await clock.now(client);
    await client.query(
      `UPDATE grievances
       SET status = 'Awaiting contractor', paused_at = $1, level_started_at = $1, updated_at = $1
       WHERE id = $2`,
      [now, id]
    );
    await client.query(
      `INSERT INTO grievance_messages (grievance_id, sender_id, sender_role, kind, body, created_at)
       VALUES ($1, $2, 'officer', 'info_request', $3, $4)`,
      [id, user.id, body, now]
    );
    await client.query(
      `INSERT INTO grievance_history
       (grievance_id, action, from_status, to_status, from_level, to_level, actor_id, detail, created_at)
       VALUES ($1, 'requested_info', $2, 'Awaiting contractor', $3, $3, $4, $5, $6)`,
      [id, grievance.status, grievance.current_level, user.id, body, now]
    );
    await client.query(
      `INSERT INTO grievance_pauses (grievance_id, paused_at) VALUES ($1, $2)`,
      [id, now]
    );
    return { id, status: 'Awaiting contractor' };
  });
}

async function resolve(id, reply, user) {
  const body = typeof reply === 'string' ? reply.trim() : '';
  if (!body) throw new AppError('Please write a resolution reply first.', 400);
  return withTransaction(async (client) => {
    const grievance = await requireAssignedOfficer(client, id, user);
    if (!['Acknowledged', 'Under review', 'Reopened'].includes(grievance.status)) {
      throw new AppError('This grievance cannot be resolved in its current status.', 409);
    }
    const now = await clock.now(client);
    await client.query(
      `UPDATE grievances
       SET status = 'Resolved', resolution_reply = $1, resolved_at = $2,
           auto_close_at = (SELECT (day + TIME '18:00') AT TIME ZONE 'Asia/Kolkata'
             FROM (
               SELECT day, row_number() OVER (ORDER BY day) AS n
               FROM (
                 SELECT d.day::date AS day
                 FROM generate_series($2::date, $2::date + 30, interval '1 day') d(day)
                 WHERE EXTRACT(DOW FROM d.day) <> 0
                   AND NOT (EXTRACT(DOW FROM d.day) = 6 AND ((EXTRACT(DAY FROM d.day)::int - 1) / 7 + 1) IN (2, 4))
                   AND NOT EXISTS (SELECT 1 FROM holidays h WHERE h.holiday_date = d.day)
               ) work
             ) counted WHERE n = 11),
           updated_at = $2
       WHERE id = $3`,
      [body, now, id]
    );
    await client.query(
      `INSERT INTO grievance_messages (grievance_id, sender_id, sender_role, kind, body, created_at)
       VALUES ($1, $2, 'officer', 'resolution', $3, $4)`,
      [id, user.id, body, now]
    );
    await client.query(
      `INSERT INTO grievance_history
       (grievance_id, action, from_status, to_status, from_level, to_level, actor_id, detail, created_at)
       VALUES ($1, 'resolved', $2, 'Resolved', $3, $3, $4, $5, $6)`,
      [id, grievance.status, grievance.current_level, user.id, body, now]
    );
    return { id, status: 'Resolved' };
  });
}

async function addNote(id, body, user) {
  const text = typeof body === 'string' ? body.trim() : '';
  if (!text) throw new AppError('Please write an internal note first.', 400);
  return withTransaction(async (client) => {
    await requireAssignedOfficer(client, id, user);
    const now = await clock.now(client);
    const result = await client.query(
      `INSERT INTO internal_notes (grievance_id, author_id, body, created_at)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [id, user.id, text, now]
    );
    return result.rows[0];
  });
}

async function requireContractorGrievance(client, id, user) {
  const result = await client.query(
    'SELECT * FROM grievances WHERE id = $1 AND raised_by = $2',
    [id, user.id]
  );
  if (!result.rows[0]) throw new AppError('Grievance not found.', 404);
  return result.rows[0];
}

async function reply(id, message, user) {
  const body = typeof message === 'string' ? message.trim() : '';
  if (!body) throw new AppError('Please write a response first.', 400);
  return withTransaction(async (client) => {
    const grievance = await requireContractorGrievance(client, id, user);
    if (grievance.status !== 'Awaiting contractor') throw new AppError('This grievance is not waiting for your response.', 409);
    const now = await clock.now(client);
    await client.query(
      `UPDATE grievance_pauses SET resumed_at = $1, working_days_paused = 0
       WHERE grievance_id = $2 AND resumed_at IS NULL`,
      [now, id]
    );
    await client.query(
      `UPDATE grievances SET status = 'Under review', paused_at = NULL, updated_at = $1 WHERE id = $2`,
      [now, id]
    );
    await client.query(
      `INSERT INTO grievance_messages (grievance_id, sender_id, sender_role, kind, body, created_at)
       VALUES ($1, $2, 'contractor', 'reply', $3, $4)`,
      [id, user.id, body, now]
    );
    return { id, status: 'Under review' };
  });
}

async function accept(id, input, user) {
  const rating = Number(input?.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new AppError('Choose a satisfaction rating from 1 to 5.', 400);
  return withTransaction(async (client) => {
    const grievance = await requireContractorGrievance(client, id, user);
    if (grievance.status !== 'Resolved') throw new AppError('This grievance is not resolved.', 409);
    const now = await clock.now(client);
    await client.query(
      `UPDATE grievances
       SET status = 'Closed', satisfaction_rating = $1, satisfaction_comment = $2,
           closed_at = $3, updated_at = $3
       WHERE id = $4`,
      [rating, input.comment || null, now, id]
    );
    return { id, status: 'Closed' };
  });
}

async function reopen(id, reason, user) {
  const body = typeof reason === 'string' ? reason.trim() : '';
  if (!body) throw new AppError('Please write a reason for disputing the resolution.', 400);
  return withTransaction(async (client) => {
    const grievance = await requireContractorGrievance(client, id, user);
    if (grievance.status !== 'Resolved') throw new AppError('This grievance is not resolved.', 409);
    const now = await clock.now(client);
    await client.query(
      `UPDATE grievances
       SET status = 'Reopened', reopen_count = reopen_count + 1, reopened_at = $1,
           resolved_at = NULL, resolution_reply = NULL, auto_close_at = NULL, updated_at = $1
       WHERE id = $2`,
      [now, id]
    );
    await client.query(
      `INSERT INTO grievance_messages (grievance_id, sender_id, sender_role, kind, body, created_at)
       VALUES ($1, $2, 'contractor', 'dispute', $3, $4)`,
      [id, user.id, body, now]
    );
    return { id, status: 'Reopened' };
  });
}

module.exports = {
  create, list, get, duplicates, acknowledge, requestInfo, resolve, addNote,
  reply, accept, reopen,
};
