const testClockService = require('./testclock.service');

async function get(req, res, next) {
  try {
    res.json({ data: await testClockService.get() });
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    res.json({ data: await testClockService.update(req.body, req.user.id) });
  } catch (err) {
    next(err);
  }
}

module.exports = { get, update };
