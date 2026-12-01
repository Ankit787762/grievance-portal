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
const statuses = [
  'Submitted', 'Acknowledged', 'Under review', 'Awaiting contractor',
  'Resolved', 'Closed', 'Reopened', 'Breached',
];

const createGrievanceSchema = z.object({
  package_id: z.string().uuid(),
  category: z.enum(categories),
  subject: z.string().trim().min(4).max(240),
  description: z.string().trim().min(1),
  amount_involved: z.number().nonnegative().nullable().optional(),
  related_ref: z.string().trim().nullable().optional(),
  duplicate_of: z.string().uuid().nullable().optional(),
}).strict();

const grievanceParamsSchema = z.object({ id: z.string().uuid() });
const attachmentParamsSchema = z.object({
  id: z.string().uuid(),
  attachmentId: z.string().uuid(),
});
const listGrievancesQuerySchema = z.object({
  status: z.enum(statuses).optional(),
}).strict();
const duplicatesQuerySchema = z.object({
  package_id: z.string().uuid(),
  category: z.enum(categories),
  subject: z.string().trim().min(4).max(240),
}).strict();

module.exports = {
  createGrievanceSchema,
  grievanceParamsSchema,
  attachmentParamsSchema,
  listGrievancesQuerySchema,
  duplicatesQuerySchema,
};
