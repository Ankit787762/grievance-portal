const express = require('express');
const authenticate = require('../../middlewares/authenticate');
const validate = require('../../middlewares/validate');
const controller = require('./notifications.controller');
const { notificationParamsSchema } = require('./notifications.validation');

const router = express.Router();

router.use(authenticate);
router.get('/', controller.list);
router.post('/:id/read', validate(notificationParamsSchema, 'params'), controller.markRead);

module.exports = router;
