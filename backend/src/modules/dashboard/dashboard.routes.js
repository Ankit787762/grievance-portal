const express = require('express');
const authenticate = require('../../middlewares/authenticate');
const authorize = require('../../middlewares/authorize');
const controller = require('./dashboard.controller');

const router = express.Router();
router.use(authenticate, authorize('officer', 'admin'));
router.get('/', controller.get);

module.exports = router;
