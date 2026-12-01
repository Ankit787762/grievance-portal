const { z } = require('zod');

const auditQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(100),
}).strict();

module.exports = { auditQuerySchema };
