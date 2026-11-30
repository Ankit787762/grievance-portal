const { z } = require('zod');

const roles = ['contractor', 'officer', 'admin'];

const createUserSchema = z.object({
  name: z.string().trim().min(1),
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  password: z.string().min(8),
  role: z.enum(roles),
  level: z.number().int().min(1).max(3).nullable().optional(),
  company_id: z.string().uuid().nullable().optional(),
}).superRefine((user, ctx) => {
  if (user.role === 'officer' && !user.level) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['level'], message: 'Officer level is required.' });
  }
  if (user.role === 'contractor' && !user.company_id) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['company_id'], message: 'Contractor company is required.' });
  }
});

const updateUserSchema = z.object({ is_active: z.boolean() });

module.exports = { createUserSchema, updateUserSchema };
