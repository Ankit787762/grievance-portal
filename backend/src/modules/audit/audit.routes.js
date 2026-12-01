const express = require('express');
const authenticate = require('../../middlewares/authenticate');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const controller = require('./audit.controller');
const { auditQuerySchema } = require('./audit.validation');

const router = express.Router();

router.use(authenticate, authorize('admin'));
router.get('/', validate(auditQuerySchema, 'query'), controller.list);

module.exports = router;
