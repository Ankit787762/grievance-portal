const { z } = require('zod');

const createHolidaySchema = z.object({
  holiday_date: z.string().date(),
  name: z.string().trim().min(1).max(120),
}).strict();

const holidayParamsSchema = z.object({
  id: z.string().uuid(),
});

module.exports = { createHolidaySchema, holidayParamsSchema };
