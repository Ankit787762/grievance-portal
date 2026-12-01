const { z } = require('zod');

const createLeaveSchema = z.object({
  user_id: z.string().uuid(),
  alternate_id: z.string().uuid(),
  start_date: z.string().date(),
  end_date: z.string().date(),
}).strict().superRefine((leave, context) => {
  if (leave.user_id === leave.alternate_id) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['alternate_id'],
      message: 'Choose a different alternate officer.',
    });
  }
  if (leave.end_date < leave.start_date) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['end_date'],
      message: 'Leave end date must be on or after the start date.',
    });
  }
});

const leaveParamsSchema = z.object({
  id: z.string().uuid(),
});

module.exports = { createLeaveSchema, leaveParamsSchema };
