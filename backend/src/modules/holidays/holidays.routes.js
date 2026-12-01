const express = require('express');
const authenticate = require('../../middlewares/authenticate');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const controller = require('./holidays.controller');
const { createHolidaySchema, holidayParamsSchema } = require('./holidays.validation');

const router = express.Router();

router.get('/', authenticate, controller.list);
router.post('/', authenticate, authorize('admin'), validate(createHolidaySchema), controller.create);
router.delete('/:id', authenticate, authorize('admin'), validate(holidayParamsSchema, 'params'), controller.remove);

module.exports = router;
