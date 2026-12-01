const { z } = require('zod');

const createPackageSchema = z.object({
  code: z.string().trim().min(1, 'Package code is required.').transform((value) => value.toUpperCase()),
  name: z.string().trim().min(1, 'Package name is required.'),
}).strict();

module.exports = { createPackageSchema };
