const leavesService = require('./leaves.service');

async function list(req, res, next) {
  try {
    res.json({ data: await leavesService.list() });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const leave = await leavesService.create(req.body, req.user.id);
    res.status(201).json({ data: leave });
  } catch (err) {
    next(err);
  }
}

async function remove(req, res, next) {
  try {
    res.json({ data: await leavesService.remove(req.params.id, req.user.id) });
  } catch (err) {
    next(err);
  }
}

module.exports = { list, create, remove };
