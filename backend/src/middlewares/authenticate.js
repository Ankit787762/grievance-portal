const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const AppError = require('../utils/AppError');

module.exports = async function authenticate(req, res, next) {
  const match = /^Bearer\s+(.+)$/i.exec(req.get('authorization') || '');
  if (!match) return next(new AppError('Authentication required.', 401));

  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) return next(new Error('JWT_SECRET is not configured'));

  let claims;
  try {
    claims = jwt.verify(match[1], jwtSecret);
  } catch (err) {
    return next(new AppError('Authentication required.', 401));
  }

  if (!claims.sub) return next(new AppError('Authentication required.', 401));

  try {
    const result = await pool.query(
      `SELECT u.id, u.name, u.email, u.role, u.level, u.company_id, c.name AS company_name
       FROM users u
       LEFT JOIN companies c ON c.id = u.company_id
       WHERE u.id = $1 AND u.is_active = TRUE`,
      [claims.sub]
    );
    if (!result.rows[0]) return next(new AppError('Authentication required.', 401));

    req.user = result.rows[0];
    next();
  } catch (err) {
    next(err);
  }
};
