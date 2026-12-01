const holidaysService = require('./holidays.service');

async function list(req, res, next) {
  try {
    res.json({ data: await holidaysService.list() });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const holiday = await holidaysService.create(req.body, req.user.id);
    res.status(201).json({ data: holiday });
  } catch (err) {
    next(err);
  }
}

async function remove(req, res, next) {
  try {
    res.json({ data: await holidaysService.remove(req.params.id, req.user.id) });
  } catch (err) {
    next(err);
  }
}

module.exports = { list, create, remove };
