const express = require('express');
const authenticate = require('../../middlewares/authenticate');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const controller = require('./dashboard.controller');
const { z } = require('zod');

const router = express.Router();
const emptyQuerySchema = z.object({}).strict();
router.use(authenticate, authorize('officer', 'admin'));
router.get('/', validate(emptyQuerySchema, 'query'), controller.get);

module.exports = router;
