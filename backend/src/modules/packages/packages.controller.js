const packagesService = require('./packages.service');

async function list(req, res, next) {
  try {
    const packages = await packagesService.list();
    res.json({ data: packages });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const packageRecord = await packagesService.create(req.body, req.user.id);
    res.status(201).json({ data: packageRecord });
  } catch (err) {
    next(err);
  }
}

module.exports = { list, create };
