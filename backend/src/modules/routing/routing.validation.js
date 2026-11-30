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

const routingQuerySchema = z.object({
  package_id: z.string().uuid(),
  category: z.enum(categories),
});

const saveRoutingSchema = routingQuerySchema.extend({
  level: z.number().int().min(1).max(3),
  officer_id: z.string().uuid(),
});

module.exports = { routingQuerySchema, saveRoutingSchema };
