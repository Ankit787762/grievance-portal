const { z } = require('zod');

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.'),
  company_name: z.string().trim().min(1, 'Company name is required.'),
  email: z.string().trim().email('Enter a valid email address.').transform((value) => value.toLowerCase()),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
}).strict();

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').transform((value) => value.toLowerCase()),
  password: z.string().min(1, 'Password is required.'),
  role: z.enum(['contractor', 'officer', 'admin']).optional(),
}).strict();

module.exports = { loginSchema, registerSchema };
