const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { pool, withTransaction } = require('../../config/db');
const clock = require('../../core/clock');
const auditService = require('../audit/audit.service');
const AppError = require('../../utils/AppError');

function signToken(user, jwtSecret) {
  return jwt.sign({ sub: user.id, role: user.role }, jwtSecret, { expiresIn: '7d' });
}

async function register({ name, company_name, email, password }) {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) throw new Error('JWT_SECRET is not configured');

  const passwordHash = await bcrypt.hash(password, 12);

  try {
    const user = await withTransaction(async (client) => {
      await client.query(
        'SELECT pg_advisory_xact_lock(hashtext(lower($1)), 0)',
        [company_name]
      );
      const existingCompany = await client.query(
        'SELECT id FROM companies WHERE lower(name) = lower($1) LIMIT 1',
        [company_name]
      );
      if (existingCompany.rows[0]) {
        throw new AppError(
          'This company already has an account. Ask an administrator to add your user.',
          409
        );
      }

      const companyResult = await client.query(
        'INSERT INTO companies (name) VALUES ($1) RETURNING id, name',
        [company_name]
      );
      const company = companyResult.rows[0];

      const userResult = await client.query(
        `INSERT INTO users (name, email, password_hash, role, company_id)
         VALUES ($1, $2, $3, 'contractor', $4)
         RETURNING id, name, email, role, company_id`,
        [name, email, passwordHash, company.id]
      );
      const createdUser = userResult.rows[0];
      const createdAt = await clock.now(client);
      await auditService.record(client, {
        actorId: createdUser.id,
        entityType: 'company',
        entityId: company.id,
        action: 'create',
        newValue: { name: company.name },
        createdAt,
      });
      await auditService.record(client, {
        actorId: createdUser.id,
        entityType: 'user',
        entityId: createdUser.id,
        action: 'create',
        newValue: {
          name: createdUser.name,
          email: createdUser.email,
          role: createdUser.role,
          company_id: createdUser.company_id,
        },
        createdAt,
      });
      return createdUser;
    });

    return {
      token: signToken(user, jwtSecret),
      user,
    };
  } catch (err) {
    if (err.code === '23505' && err.constraint === 'users_email_key') {
      throw new AppError('An account with this email already exists.', 409);
    }
    if (err.code === '23505' && err.constraint === 'companies_name_key') {
      throw new AppError(
        'This company already has an account. Ask an administrator to add your user.',
        409
      );
    }
    throw err;
  }
}

async function login({ email, password, role }) {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) throw new Error('JWT_SECRET is not configured');

  const result = await pool.query(
    `SELECT id, name, email, password_hash, role, level, company_id
     FROM users
     WHERE email = $1 AND is_active = TRUE`,
    [email]
  );
  const user = result.rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash)) || (role && user.role !== role)) {
    throw new AppError('Invalid email, password, or account type.', 401);
  }

  const { password_hash, ...safeUser } = user;
  return { token: signToken(safeUser, jwtSecret), user: safeUser };
}

module.exports = { register, login };
