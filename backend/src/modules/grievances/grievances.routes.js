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
router.post('/:id/acknowledge', authorize('officer'), controller.acknowledge);
router.post('/:id/request-info', authorize('officer'), controller.requestInfo);
router.post('/:id/resolve', authorize('officer'), controller.resolve);
router.post('/:id/notes', authorize('officer'), controller.addNote);
router.post('/:id/reply', authorize('contractor'), controller.reply);
router.post('/:id/accept', authorize('contractor'), controller.accept);
router.post('/:id/reopen', authorize('contractor'), controller.reopen);

module.exports = router;
