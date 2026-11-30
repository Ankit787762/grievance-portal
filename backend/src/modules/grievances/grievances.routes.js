const express = require('express');
const authenticate = require('../../middlewares/authenticate');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const controller = require('./grievances.controller');
const { createGrievanceSchema } = require('./grievances.validation');

const router = express.Router();

router.use(authenticate);
router.get('/duplicates', authorize('contractor'), controller.duplicates);
router.get('/', controller.list);
router.post('/', authorize('contractor'), validate(createGrievanceSchema), controller.create);
router.get('/:id', controller.get);

module.exports = router;
