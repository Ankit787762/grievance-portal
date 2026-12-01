const express = require('express');
const authenticate = require('../../middlewares/authenticate');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const AppError = require('../../utils/AppError');
const controller = require('./testclock.controller');
const { updateTestClockSchema } = require('./testclock.validation');

const router = express.Router();

router.use(authenticate, authorize('admin'), (req, res, next) => {
  if (process.env.NODE_ENV !== 'development') {
    return next(new AppError('Test clock is only available in development mode.', 404));
  }
  next();
});
router.get('/', controller.get);
router.post('/', validate(updateTestClockSchema), controller.update);

module.exports = router;
