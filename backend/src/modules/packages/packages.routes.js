const express = require('express');
const authenticate = require('../../middlewares/authenticate');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const controller = require('./packages.controller');
const { createPackageSchema } = require('./packages.validation');

const router = express.Router();

router.get('/', authenticate, controller.list);
router.post('/', authenticate, authorize('admin'), validate(createPackageSchema), controller.create);

module.exports = router;
