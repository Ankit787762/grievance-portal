const usersService = require('./users.service');

async function list(req, res, next) {
  try {
    const users = await usersService.list(req.validatedQuery.role);
    res.json({ data: users });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const user = await usersService.create(req.body, req.user.id);
    res.status(201).json({ data: user });
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    const user = await usersService.updateActive(req.params.id, req.body.is_active, req.user.id);
    res.json({ data: user });
  } catch (err) {
    next(err);
  }
}

async function companies(req, res, next) {
  try {
    const companies = await usersService.listCompanies();
    res.json({ data: companies });
  } catch (err) {
    next(err);
  }
}

module.exports = { list, create, update, companies };
