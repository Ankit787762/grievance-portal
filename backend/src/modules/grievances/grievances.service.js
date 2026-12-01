const { pool, withTransaction } = require('../../config/db');
const clock = require('../../core/clock');
const auditService = require('../audit/audit.service');
const slaPolicy = require('../../core/slaPolicy');
const workingDays = require('../../core/workingDays');
const officerAssignment = require('../../core/officerAssignment');
const AppError = require('../../utils/AppError');
const duplicateService = require('./duplicate.service');

function accessClause(roleParameter, companyParameter, userParameter) {
  return `($${roleParameter} = 'admin'
    OR ($${roleParameter} = 'contractor' AND g.company_id = $${companyParameter})
    OR ($${roleParameter} = 'officer' AND g.current_officer_id = $${userParameter}))`;
}

async function recordStatusChange(client, grievance, status, userId, now) {
  await client.query(
    `INSERT INTO audit_log
     (actor_id, entity_type, entity_id, action, field, old_value, new_value, created_at)
     VALUES ($1, 'grievance', $2, 'update', 'status', $3::jsonb, $4::jsonb, $5)`,
    [
      userId,
      grievance.id,
      JSON.stringify({ status: grievance.status }),
      JSON.stringify({ status }),
      now,
    ]
  );
}

async function notifyParties(client, grievance, actorId, event, status, now) {
  const recipients = [...new Set([grievance.raised_by, grievance.current_officer_id])]
    .filter((recipientId) => recipientId && recipientId !== actorId);
  for (const recipientId of recipients) {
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
      JOIN users u ON u.id = rr.officer_id
        AND u.role = 'officer' AND u.level = rr.level AND u.is_active = TRUE
       WHERE rr.package_id = $1 AND rr.category = $2`,
      [input.package_id, input.category]
    );
    const officersByLevel = Object.fromEntries(
      routingResult.rows.map((routing) => [routing.level, routing.officer_id])
    );
    if (![1, 2, 3].every((level) => officersByLevel[level])) {
      throw new AppError('Complete active officer routing for all three levels before submitting this grievance.', 409);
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
    const levelOneAssignment = await officerAssignment.assignCurrentOfficer(
      client,
      officersByLevel[1],
      1,
      submittedAt
    );
    if (!levelOneAssignment.officerId) {
      throw new AppError(
        levelOneAssignment.reason === 'missing_alternate'
          ? 'The Level 1 officer is on leave but has no active alternate. Ask an administrator to update leave assignments.'
          : 'The configured Level 1 officer is no longer active.',
        409
      );
    }
    const deadlines = await slaPolicy.deadlines(client, submittedAt, 1);
    const officerId = levelOneAssignment.officerId;
    const result = await client.query(
      `INSERT INTO grievances (
         company_id, raised_by, package_id, category, subject, description,
         amount_involved, related_ref, duplicate_of, officer_l1_id, officer_l2_id,
         officer_l3_id, current_officer_id, submitted_at, sla_start_at, level_started_at,
         ack_due_at, original_deadline, current_deadline
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $15, $16, $17, $17)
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
        officersByLevel[1],
        officersByLevel[2] || null,
        officersByLevel[3] || null,
        officerId,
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
    if (levelOneAssignment.redirected) {
      await client.query(
        `INSERT INTO grievance_history (
           grievance_id, action, from_status, to_status, from_level, to_level,
           from_officer_id, to_officer_id, detail, created_at
         ) VALUES ($1, 'leave_redirected', 'Submitted', 'Submitted', 1, 1, $2, $3, $4, $5)`,
        [
          grievance.id,
          officersByLevel[1],
          officerId,
          'Level 1 officer was on leave; assigned to the named alternate.',
          submittedAt,
        ]
      );
    }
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
            g.amount_involved, g.related_ref, g.original_deadline, g.current_deadline,
            g.submitted_at, g.company_id, c.name AS company_name,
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
      `SELECT id, file_name, mime_type, size_bytes, is_internal, created_at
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
    'SELECT * FROM grievances WHERE id = $1 AND current_officer_id = $2 FOR UPDATE',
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
    const message = await client.query(
      `INSERT INTO grievance_messages (grievance_id, sender_id, sender_role, kind, body, created_at)
       VALUES ($1, $2, 'officer', 'message', 'Acknowledged the grievance and begun review.', $3)
       RETURNING id`,
      [id, user.id, now]
    );
    await recordStatusChange(client, grievance, 'Acknowledged', user.id, now);
    await notifyParties(client, grievance, user.id, 'acknowledged', 'Acknowledged', now);
    return { id, status: 'Acknowledged', message_id: message.rows[0].id };
  });
}

async function startReview(id, user) {
  return withTransaction(async (client) => {
    const grievance = await requireAssignedOfficer(client, id, user);
    if (grievance.status !== 'Acknowledged') {
      throw new AppError('Only acknowledged grievances can start review.', 409);
    }
    const now = await clock.now(client);
    await client.query(
      `UPDATE grievances SET status = 'Under review', updated_at = $1
       WHERE id = $2`,
      [now, id]
    );
    await client.query(
      `INSERT INTO grievance_history
       (grievance_id, action, from_status, to_status, from_level, to_level, actor_id, detail, created_at)
       VALUES ($1, 'started_review', 'Acknowledged', 'Under review', $2, $2, $3, 'Officer started review', $4)`,
      [id, grievance.current_level, user.id, now]
    );
    await recordStatusChange(client, grievance, 'Under review', user.id, now);
    await notifyParties(client, grievance, user.id, 'review_started', 'Under review', now);
    return { id, status: 'Under review' };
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
       SET status = 'Awaiting contractor', paused_at = $1, updated_at = $1
       WHERE id = $2`,
      [now, id]
    );
    const messageResult = await client.query(
      `INSERT INTO grievance_messages (grievance_id, sender_id, sender_role, kind, body, created_at)
       VALUES ($1, $2, 'officer', 'info_request', $3, $4) RETURNING id`,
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
    await recordStatusChange(client, grievance, 'Awaiting contractor', user.id, now);
    await notifyParties(client, grievance, user.id, 'information_requested', 'Awaiting contractor', now);
    return { id, status: 'Awaiting contractor', message_id: messageResult.rows[0].id };
  });
}

async function resolve(id, reply, user) {
  const body = typeof reply === 'string' ? reply.trim() : '';
  if (!body) throw new AppError('Please write a resolution reply first.', 400);
  return withTransaction(async (client) => {
    const grievance = await requireAssignedOfficer(client, id, user);
    if (!['Acknowledged', 'Under review', 'Reopened', 'Breached'].includes(grievance.status)) {
      throw new AppError('This grievance cannot be resolved in its current status.', 409);
    }
    const now = await clock.now(client);
    const autoCloseAt = await workingDays.addWorkingDays(client, now, 10);
    await client.query(
      `UPDATE grievances
       SET status = 'Resolved', resolution_reply = $1, resolved_at = $2,
           auto_close_at = $3,
           updated_at = $2
       WHERE id = $4`,
      [body, now, autoCloseAt, id]
    );
    const messageResult = await client.query(
      `INSERT INTO grievance_messages (grievance_id, sender_id, sender_role, kind, body, created_at)
       VALUES ($1, $2, 'officer', 'resolution', $3, $4) RETURNING id`,
      [id, user.id, body, now]
    );
    await client.query(
      `INSERT INTO grievance_history
       (grievance_id, action, from_status, to_status, from_level, to_level, actor_id, detail, created_at)
       VALUES ($1, 'resolved', $2, 'Resolved', $3, $3, $4, $5, $6)`,
      [id, grievance.status, grievance.current_level, user.id, body, now]
    );
    await recordStatusChange(client, grievance, 'Resolved', user.id, now);
    await notifyParties(client, grievance, user.id, 'resolved', 'Resolved', now);
    return { id, status: 'Resolved', message_id: messageResult.rows[0].id };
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
    await auditService.record(client, {
      actorId: user.id,
      entityType: 'internal_note',
      entityId: result.rows[0].id,
      action: 'create',
      newValue: { grievance_id: id, body: text },
      createdAt: now,
    });
    return result.rows[0];
  });
}

async function requireContractorGrievance(client, id, user) {
  const result = await client.query(
    'SELECT * FROM grievances WHERE id = $1 AND company_id = $2 FOR UPDATE',
    [id, user.company_id]
  );
  if (!result.rows[0]) throw new AppError('Grievance not found.', 404);
  return result.rows[0];
}

async function reply(id, message, user) {
  const body = typeof message === 'string' ? message.trim() : '';
  if (!body) throw new AppError('Please write a response first.', 400);
  return withTransaction(async (client) => {
    const grievance = await requireContractorGrievance(client, id, user);
    if (grievance.status !== 'Awaiting contractor') {
      throw new AppError(`This grievance is currently "${grievance.status}" and is not waiting for your response. Refresh the page to see the latest status.`, 409);
    }
    const now = await clock.now(client);
    const pauseResult = await client.query(
      `SELECT id, paused_at FROM grievance_pauses
       WHERE grievance_id = $1 AND resumed_at IS NULL FOR UPDATE`,
      [id]
    );
    const pause = pauseResult.rows[0];
    if (!pause) throw new AppError('No active contractor-response pause was found.', 409);
    const pausedDays = await workingDays.countWorkingDays(client, pause.paused_at, now);
    const currentDeadline = await workingDays.addWorkingDays(client, grievance.current_deadline, pausedDays);
    await client.query(
      `UPDATE grievance_pauses SET resumed_at = $1, working_days_paused = $2 WHERE id = $3`,
      [now, pausedDays, pause.id]
    );
    await client.query(
      `UPDATE grievances
       SET status = 'Under review', paused_at = NULL, current_deadline = $2,
           paused_working_days = paused_working_days + $3, updated_at = $1
       WHERE id = $4`,
      [now, currentDeadline, pausedDays, id]
    );
    const messageResult = await client.query(
      `INSERT INTO grievance_messages (grievance_id, sender_id, sender_role, kind, body, created_at)
       VALUES ($1, $2, 'contractor', 'reply', $3, $4) RETURNING id`,
      [id, user.id, body, now]
    );
    await client.query(
      `INSERT INTO grievance_history
       (grievance_id, action, from_status, to_status, from_level, to_level, actor_id, detail, created_at)
       VALUES ($1, 'contractor_replied', 'Awaiting contractor', 'Under review', $2, $2, $3, $4, $5)`,
      [id, grievance.current_level, user.id, body, now]
    );
    await recordStatusChange(client, grievance, 'Under review', user.id, now);
    await notifyParties(client, grievance, user.id, 'contractor_replied', 'Under review', now);
    return { id, status: 'Under review', message_id: messageResult.rows[0].id };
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
    await client.query(
      `INSERT INTO grievance_history
       (grievance_id, action, from_status, to_status, from_level, to_level, actor_id, detail, created_at)
       VALUES ($1, 'accepted', 'Resolved', 'Closed', $2, $2, $3, $4, $5)`,
      [id, grievance.current_level, user.id, `Accepted with satisfaction rating ${rating}`, now]
    );
    await recordStatusChange(client, grievance, 'Closed', user.id, now);
    await notifyParties(client, grievance, user.id, 'accepted', 'Closed', now);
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
    if (grievance.auto_close_at && now > grievance.auto_close_at) {
      throw new AppError('The dispute period for this resolution has expired.', 409);
    }
    const deadlines = await slaPolicy.deadlines(client, now, grievance.current_level);
    await client.query(
      `UPDATE grievances
       SET status = 'Reopened', reopen_count = reopen_count + 1, reopened_at = $1,
           resolved_at = NULL, resolution_reply = NULL, auto_close_at = NULL,
           ack_due_at = NULL, level_started_at = $2, original_deadline = $3, current_deadline = $3,
           updated_at = $1
       WHERE id = $4`,
      [now, deadlines.sla_start_at, deadlines.current_deadline, id]
    );
    const messageResult = await client.query(
      `INSERT INTO grievance_messages (grievance_id, sender_id, sender_role, kind, body, created_at)
       VALUES ($1, $2, 'contractor', 'dispute', $3, $4) RETURNING id`,
      [id, user.id, body, now]
    );
    await client.query(
      `INSERT INTO grievance_history
       (grievance_id, action, from_status, to_status, from_level, to_level, actor_id, detail, created_at)
       VALUES ($1, 'reopened', 'Resolved', 'Reopened', $2, $2, $3, $4, $5)`,
      [id, grievance.current_level, user.id, body, now]
    );
    await recordStatusChange(client, grievance, 'Reopened', user.id, now);
    await notifyParties(client, grievance, user.id, 'reopened', 'Reopened', now);
    return { id, status: 'Reopened', message_id: messageResult.rows[0].id };
  });
}

module.exports = {
  create, list, get, duplicates, acknowledge, startReview, requestInfo, resolve, addNote,
  reply, accept, reopen,
};
