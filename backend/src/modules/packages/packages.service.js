const { pool } = require('../../config/db');
const AppError = require('../../utils/AppError');

async function list() {
  const result = await pool.query('SELECT id, code, name FROM packages ORDER BY code ASC');
  return result.rows;
}

async function create({ code, name }) {
  try {
    const result = await pool.query(
      'INSERT INTO packages (code, name) VALUES ($1, $2) RETURNING id, code, name',
      [code, name]
    );
    return result.rows[0];
  } catch (err) {
    if (err.code === '23505' && err.constraint === 'packages_code_key') {
      throw new AppError('A package with this code already exists.', 409);
    }
    throw err;
  }
}

module.exports = { list, create };
