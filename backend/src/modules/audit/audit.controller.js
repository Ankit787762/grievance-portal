const auditService = require('./audit.service');

async function list(req, res, next) {
  try {
    const entries = await auditService.list(req.validatedQuery.limit);
    res.json({ data: { items: entries } });
  } catch (err) {
    next(err);
  }
}

module.exports = { list };
