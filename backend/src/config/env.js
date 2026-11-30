require('dotenv').config();
const { z } = require('zod');

const schema = z.object({
  PORT: z.string().default('5000'),
  NODE_ENV: z.string().default('development'),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  JWT_SECRET: z.string().min(8),
});

module.exports = schema.parse(process.env);
