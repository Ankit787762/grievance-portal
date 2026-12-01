const express = require('express');
const { z } = require('zod');
const authenticate = require('../../middlewares/authenticate');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const controller = require('./users.controller');
const { listUsersQuerySchema, createUserSchema, updateUserSchema } = require('./users.validation');

const router = express.Router();
const userParamsSchema = z.object({ id: z.string().uuid() });

router.use(authenticate, authorize('admin'));
router.get('/', validate(listUsersQuerySchema, 'query'), controller.list);
router.post('/', validate(createUserSchema), controller.create);
router.patch('/:id', validate(userParamsSchema, 'params'), validate(updateUserSchema), controller.update);

module.exports = router;
