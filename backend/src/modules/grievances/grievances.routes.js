const express = require('express');
const { z } = require('zod');
const authenticate = require('../../middlewares/authenticate');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const controller = require('./grievances.controller');
const {
  createGrievanceSchema,
  grievanceParamsSchema,
  attachmentParamsSchema,
  listGrievancesQuerySchema,
  duplicatesQuerySchema,
} = require('./grievances.validation');
const upload = require('../../middlewares/upload');
const attachmentsController = require('../attachments/attachments.controller');
const { uploadAttachmentsSchema } = require('../attachments/attachments.validation');

const router = express.Router();
const emptyBodySchema = z.object({}).strict().optional().transform((value) => value || {});
const requestInfoSchema = z.object({ message: z.string().trim().min(1) }).strict();
const resolveSchema = z.object({ reply: z.string().trim().min(1) }).strict();
const noteSchema = z.object({ body: z.string().trim().min(1) }).strict();
const replySchema = z.object({ message: z.string().trim().min(1) }).strict();
const acceptSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().nullable().optional(),
}).strict();
const reopenSchema = z.object({ reason: z.string().trim().min(1) }).strict();

router.use(authenticate);
router.get('/duplicates', authorize('contractor'), validate(duplicatesQuerySchema, 'query'), controller.duplicates);
router.get('/export', validate(z.object({}).strict(), 'query'), controller.exportRegister);
router.get('/', validate(listGrievancesQuerySchema, 'query'), controller.list);
router.post('/', authorize('contractor'), validate(createGrievanceSchema), controller.create);
router.get('/:id/acknowledgement', validate(grievanceParamsSchema, 'params'), controller.acknowledgement);
router.post('/:id/attachments', validate(grievanceParamsSchema, 'params'), upload, validate(uploadAttachmentsSchema), attachmentsController.upload);
router.get('/:id/attachments/:attachmentId/preview', validate(attachmentParamsSchema, 'params'), attachmentsController.preview);
router.get('/:id/attachments/:attachmentId/download', validate(attachmentParamsSchema, 'params'), attachmentsController.download);
router.get('/:id', validate(grievanceParamsSchema, 'params'), controller.get);
router.post('/:id/acknowledge', authorize('officer'), validate(grievanceParamsSchema, 'params'), validate(emptyBodySchema), controller.acknowledge);
router.post('/:id/start-review', authorize('officer'), validate(grievanceParamsSchema, 'params'), validate(emptyBodySchema), controller.startReview);
router.post('/:id/request-info', authorize('officer'), validate(grievanceParamsSchema, 'params'), validate(requestInfoSchema), controller.requestInfo);
router.post('/:id/resolve', authorize('officer'), validate(grievanceParamsSchema, 'params'), validate(resolveSchema), controller.resolve);
router.post('/:id/notes', authorize('officer'), validate(grievanceParamsSchema, 'params'), validate(noteSchema), controller.addNote);
router.post('/:id/reply', authorize('contractor'), validate(grievanceParamsSchema, 'params'), validate(replySchema), controller.reply);
router.post('/:id/accept', authorize('contractor'), validate(grievanceParamsSchema, 'params'), validate(acceptSchema), controller.accept);
router.post('/:id/reopen', authorize('contractor'), validate(grievanceParamsSchema, 'params'), validate(reopenSchema), controller.reopen);

module.exports = router;
