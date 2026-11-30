const routingService = require('./routing.service');

async function list(req, res, next) {
  try {
    const rules = await routingService.list(req.validatedQuery.package_id, req.validatedQuery.category);
    res.json({ data: rules });
  } catch (err) {
    next(err);
  }
}

async function save(req, res, next) {
  try {
    const rule = await routingService.save(req.body, req.user.id);
    res.json({ data: rule });
  } catch (err) {
    next(err);
  }
}

module.exports = { list, save };
