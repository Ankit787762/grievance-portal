const { z } = require('zod');

const safeInteger = z.number()
  .int()
  .refine(Number.isSafeInteger, 'Clock values must be safe integers.');

const updateTestClockSchema = z.object({
  advance_ms: safeInteger.optional(),
  set_to: z.string().datetime({ offset: true }).optional(),
  offset_ms: safeInteger.optional(),
}).strict().refine(
  (value) => ['advance_ms', 'set_to', 'offset_ms']
    .filter((key) => value[key] !== undefined).length === 1,
  'Provide exactly one clock update value.'
);

module.exports = { updateTestClockSchema };
