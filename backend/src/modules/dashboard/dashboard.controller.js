const dashboardService = require('./dashboard.service');

async function get(req, res, next) {
  try {
    res.json({ data: await dashboardService.get(req.user) });
  } catch (err) {
    next(err);
  }
}

module.exports = { get };
