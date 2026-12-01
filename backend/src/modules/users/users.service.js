const bcrypt = require('bcrypt');
const { pool, withTransaction } = require('../../config/db');
const clock = require('../../core/clock');
const auditService = require('../audit/audit.service');
const AppError = require('../../utils/AppError');

async function list(role) {
  const result = await pool.query(
    `SELECT u.id, u.name, u.email, u.role, u.level, u.company_id,
            c.name AS company_name, u.is_active, u.created_at
     FROM users u
     LEFT JOIN companies c ON c.id = u.company_id
     WHERE ($1::text IS NULL OR u.role = $1)
     ORDER BY u.name`,
    [role || null]
  );
  return result.rows;
}

async function create(input, actorId) {
  const passwordHash = await bcrypt.hash(input.password, 12);
  try {
    return await withTransaction(async (client) => {
      const result = await client.query(
        `INSERT INTO users (name, email, password_hash, role, level, company_id)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, name, email, role, level, company_id, is_active, created_at`,
        [
          input.name,
          input.email,
          passwordHash,
          input.role,
          input.role === 'officer' ? input.level : null,
          input.role === 'contractor' ? input.company_id : null,
        ]
      );
      const user = result.rows[0];
      await auditService.record(client, {
        actorId,
        entityType: 'user',
        entityId: user.id,
        action: 'create',
        newValue: {
          name: user.name,
          email: user.email,
          role: user.role,
          level: user.level,
          company_id: user.company_id,
          is_active: user.is_active,
        },
      });
      return user;
    });
  } catch (err) {
    if (err.code === '23505' && err.constraint === 'users_email_key') {
      throw new AppError('A user with this email already exists.', 409);
    }
    throw err;
  }
}

async function updateActive(id, isActive, actorId) {
  return withTransaction(async (client) => {
    const targetResult = await client.query(
      'SELECT id, role, is_active FROM users WHERE id = $1 FOR UPDATE',
      [id]
    );
    const target = targetResult.rows[0];
    if (!target) throw new AppError('User not found.', 404);
    if (id === actorId && !isActive) {
      throw new AppError('You cannot disable your own account.', 409);
    }
    if (target.role === 'admin' && target.is_active && !isActive) {
      const countResult = await client.query(
        "SELECT COUNT(*)::int AS count FROM users WHERE role = 'admin' AND is_active = TRUE"
      );
      if (countResult.rows[0].count <= 1) {
        throw new AppError('The last active admin account cannot be disabled.', 409);
      }
    }
    if (target.role === 'officer' && target.is_active && !isActive) {
      const activeAssignment = await client.query(
        `SELECT id
         FROM grievances
         WHERE status <> 'Closed'
           AND (
             current_officer_id = $1 OR officer_l1_id = $1
             OR officer_l2_id = $1 OR officer_l3_id = $1
           )
         LIMIT 1`,
        [id]
      );
      if (activeAssignment.rows[0]) {
        throw new AppError('An officer assigned to an unresolved grievance cannot be disabled.', 409);
      }
    }

    const result = await client.query(
      `UPDATE users SET is_active = $2
       WHERE id = $1
       RETURNING id, name, email, role, level, company_id, is_active, created_at`,
      [id, isActive]
    );
    await auditService.record(client, {
      actorId,
      entityType: 'user',
      entityId: id,
      action: 'update',
      field: 'is_active',
      oldValue: { is_active: target.is_active },
      newValue: { is_active: isActive },
    });
    return result.rows[0];
  });
}

async function listCompanies() {
  const result = await pool.query('SELECT id, name FROM companies ORDER BY name');
  return result.rows;
}

module.exports = { list, create, updateActive, listCompanies };
