const { z } = require('zod');

const uploadAttachmentsSchema = z.object({
  internal: z.enum(['true', 'false']).optional().transform((value) => value === 'true'),
  parent_type: z.enum(['message', 'note']).optional(),
  parent_id: z.string().uuid().optional(),
}).superRefine((value, context) => {
  if (Boolean(value.parent_type) !== Boolean(value.parent_id)) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'A parent type and parent ID must be provided together.',
    });
  }
  if (value.parent_type === 'note' && !value.internal) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Internal notes can only have internal attachments.',
    });
  }
});

module.exports = { uploadAttachmentsSchema };
