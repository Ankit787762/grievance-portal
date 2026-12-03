require('dotenv').config();

const { PrismaClient } = require('@prisma/client');

const connectionString = process.env.NODE_ENV === 'test'
  ? process.env.TEST_DATABASE_URL
  : process.env.DATABASE_URL;

if (connectionString) {
  process.env.DATABASE_URL = connectionString;
}

const prisma = new PrismaClient({
  datasources: { db: { url: connectionString } },
});

function createQueryClient(client) {
  return {
    query: async (sql, params = []) => {
      const normalized = sql.trim().replace(/;$/, '');
      const action = normalized.split(/\s+/)[0].toUpperCase();
      if (action === 'SELECT' || action === 'WITH' || /\bRETURNING\b/i.test(normalized)) {
        const rows = await client.$queryRawUnsafe(normalized, ...params);
        return { rows, rowCount: rows.length };
      }
      const rowCount = await client.$executeRawUnsafe(normalized, ...params);
      return { rows: [], rowCount };
    },
  };
}

const pool = {
  query: (sql, params = []) => createQueryClient(prisma).query(sql, params),
  end: () => prisma.$disconnect(),
};

async function withTransaction(fn) {
  return prisma.$transaction(async (tx) => fn(createQueryClient(tx)));
}

module.exports = { prisma, pool, withTransaction };
