const grievancesService = require('./grievances.service');

async function create(req, res, next) {
  try {
    const grievance = await grievancesService.create(req.body, req.user);
    res.status(201).json({ data: grievance });
  } catch (err) {
    next(err);
  }
}

async function list(req, res, next) {
  try {
    const items = await grievancesService.list(req.user, req.query.status);
    res.json({ data: { items } });
  } catch (err) {
    next(err);
  }
}

async function get(req, res, next) {
  try {
    const grievance = await grievancesService.get(req.params.id, req.user);
    res.json({ data: grievance });
  } catch (err) {
    next(err);
  }
}

async function duplicates(req, res, next) {
  try {
    const items = await grievancesService.duplicates(req.query, req.user);
    res.json({ data: { items } });
  } catch (err) {
    next(err);
  }
}

module.exports = { create, list, get, duplicates };
