const express = require('express');
const authenticate = require('../../middlewares/authenticate');
const validate = require('../../middlewares/validate');
const { z } = require('zod');
const controller = require('./notifications.controller');
const { notificationParamsSchema } = require('./notifications.validation');

const router = express.Router();
const emptyQuerySchema = z.object({}).strict();

router.use(authenticate);
router.get('/', validate(emptyQuerySchema, 'query'), controller.list);
router.post('/:id/read', validate(notificationParamsSchema, 'params'), controller.markRead);

module.exports = router;
