const notificationsService = require('./notifications.service');

async function list(req, res, next) {
  try {
    const items = await notificationsService.list(req.user.id);
    res.json({ data: { items } });
  } catch (err) {
    next(err);
  }
}

async function markRead(req, res, next) {
  try {
    const notification = await notificationsService.markRead(req.params.id, req.user.id);
    res.json({ data: notification });
  } catch (err) {
    next(err);
  }
}

module.exports = { list, markRead };
