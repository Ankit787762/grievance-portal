const express = require('express');
const authenticate = require('../../middlewares/authenticate');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const controller = require('./leaves.controller');
const { createLeaveSchema, leaveParamsSchema } = require('./leaves.validation');

const router = express.Router();

router.use(authenticate, authorize('admin'));
router.get('/', controller.list);
router.post('/', validate(createLeaveSchema), controller.create);
router.delete('/:id', validate(leaveParamsSchema, 'params'), controller.remove);

module.exports = router;
