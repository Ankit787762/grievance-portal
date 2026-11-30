const { z } = require('zod');

const categories = [
  'payment_delay',
  'rfi_inspection_delay',
  'drawing_approval_delay',
  'land_site_hindrance',
  'utility_shifting',
  'extension_of_time',
  'other',
];

const createGrievanceSchema = z.object({
  package_id: z.string().uuid(),
  category: z.enum(categories),
  subject: z.string().trim().min(4).max(240),
  description: z.string().trim().min(1),
  amount_involved: z.number().nonnegative().nullable().optional(),
  related_ref: z.string().trim().nullable().optional(),
  duplicate_of: z.string().uuid().nullable().optional(),
});

module.exports = { createGrievanceSchema };
