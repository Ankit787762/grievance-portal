const express = require('express');
const authenticate = require('../../middlewares/authenticate');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const controller = require('./routing.controller');
const { routingQuerySchema, saveRoutingSchema } = require('./routing.validation');

const router = express.Router();

router.use(authenticate, authorize('admin'));
router.get('/', validate(routingQuerySchema, 'query'), controller.list);
router.put('/', validate(saveRoutingSchema), controller.save);

module.exports = router;
