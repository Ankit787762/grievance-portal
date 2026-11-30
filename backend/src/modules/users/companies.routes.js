const express = require('express');
const authenticate = require('../../middlewares/authenticate');
const authorize = require('../../middlewares/authorize');
const controller = require('./users.controller');

const router = express.Router();

router.get('/', authenticate, authorize('admin'), controller.companies);

module.exports = router;
