const { prisma, pool, withTransaction } = require('../../config/db');
const auditService = require('../audit/audit.service');
const AppError = require('../../utils/AppError');

async function list() {
  if (prisma) {
    return prisma.holiday.findMany({
      orderBy: [{ holidayDate: 'asc' }, { name: 'asc' }],
      select: { id: true, holidayDate: true, name: true },
    }).then((holidays) => holidays.map((holiday) => ({
      id: holiday.id,
      holiday_date: holiday.holidayDate,
      name: holiday.name,
    })));
  }
  const result = await pool.query(
    'SELECT id, holiday_date, name FROM holidays ORDER BY holiday_date, name'
  );
  return result.rows;
}

async function create(input, actorId) {
  try {
    if (prisma) {
      return await prisma.$transaction(async (tx) => {
        const holiday = await tx.holiday.create({
          data: {
            holidayDate: new Date(`${input.holiday_date}T00:00:00.000Z`),
            name: input.name,
          },
        });
        await auditService.record(tx, {
          actorId,
          entityType: 'holiday',
          entityId: holiday.id,
          action: 'create',
          newValue: { holiday_date: input.holiday_date, name: holiday.name },
        });
        return {
          id: holiday.id,
          holiday_date: input.holiday_date,
          name: holiday.name,
        };
      });
    }
    return await withTransaction(async (client) => {
      const result = await client.query(
        `INSERT INTO holidays (holiday_date, name)
         VALUES ($1, $2)
         RETURNING id, holiday_date, name`,
        [input.holiday_date, input.name]
      );
      const holiday = result.rows[0];
      await auditService.record(client, {
        actorId,
        entityType: 'holiday',
        entityId: holiday.id,
        action: 'create',
        newValue: { holiday_date: holiday.holiday_date, name: holiday.name },
      });
      return holiday;
    });
  } catch (err) {
    if (err.code === 'P2002') {
      throw new AppError('A holiday already exists on this date.', 409);
    }
    if (err.code === '23505' && err.constraint === 'holidays_holiday_date_key') {
      throw new AppError('A holiday already exists on this date.', 409);
    }
    throw err;
  }
}

async function remove(id, actorId) {
  if (prisma) {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.holiday.findUnique({ where: { id } });
      if (!existing) throw new AppError('Holiday not found.', 404);
      await tx.holiday.delete({ where: { id } });
      await auditService.record(tx, {
        actorId,
        entityType: 'holiday',
        entityId: id,
        action: 'delete',
        oldValue: {
          holiday_date: existing.holidayDate.toISOString().slice(0, 10),
          name: existing.name,
        },
      });
      return { id };
    });
  }
  return withTransaction(async (client) => {
    const result = await client.query(
      'DELETE FROM holidays WHERE id = $1 RETURNING id, holiday_date, name',
      [id]
    );
    const holiday = result.rows[0];
    if (!holiday) throw new AppError('Holiday not found.', 404);
    await auditService.record(client, {
      actorId,
      entityType: 'holiday',
      entityId: holiday.id,
      action: 'delete',
      oldValue: { holiday_date: holiday.holiday_date, name: holiday.name },
    });
    return { id: holiday.id };
  });
}

module.exports = { list, create, remove };
