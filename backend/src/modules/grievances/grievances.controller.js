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

async function acknowledge(req, res, next) {
  try {
    res.json({ data: await grievancesService.acknowledge(req.params.id, req.user) });
  } catch (err) { next(err); }
}

async function requestInfo(req, res, next) {
  try {
    res.json({ data: await grievancesService.requestInfo(req.params.id, req.body.message, req.user) });
  } catch (err) { next(err); }
}

async function resolve(req, res, next) {
  try {
    res.json({ data: await grievancesService.resolve(req.params.id, req.body.reply, req.user) });
  } catch (err) { next(err); }
}

async function addNote(req, res, next) {
  try {
    res.json({ data: await grievancesService.addNote(req.params.id, req.body.body, req.user) });
  } catch (err) { next(err); }
}

async function reply(req, res, next) {
  try {
    res.json({ data: await grievancesService.reply(req.params.id, req.body.message, req.user) });
  } catch (err) { next(err); }
}

async function accept(req, res, next) {
  try {
    res.json({ data: await grievancesService.accept(req.params.id, req.body, req.user) });
  } catch (err) { next(err); }
}

async function reopen(req, res, next) {
  try {
    res.json({ data: await grievancesService.reopen(req.params.id, req.body.reason, req.user) });
  } catch (err) { next(err); }
}

module.exports = { create, list, get, duplicates, acknowledge, requestInfo, resolve, addNote, reply, accept, reopen };
