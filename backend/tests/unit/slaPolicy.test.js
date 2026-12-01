const { enabled, pool, resetDatabase, closeDatabase } = require('../integration/helpers');
const slaPolicy = require('../../src/core/slaPolicy');
const workingDays = require('../../src/core/workingDays');

const databaseTest = enabled ? test : test.skip;

beforeEach(async () => {
  if (enabled) await resetDatabase();
});

afterAll(async () => {
  if (enabled) await closeDatabase();
});

describe('working-day SLA calculations against PostgreSQL', () => {
  databaseTest('skips the second and fourth Saturdays', async () => {
    const secondSaturdayDeadline = await workingDays.addWorkingDays(
      pool,
      new Date('2026-12-11T04:30:00.000Z'),
      1
    );
    const fourthSaturdayDeadline = await workingDays.addWorkingDays(
      pool,
      new Date('2026-12-25T04:30:00.000Z'),
      1
    );

    expect(secondSaturdayDeadline.toISOString()).toBe('2026-12-14T12:30:00.000Z');
    expect(fourthSaturdayDeadline.toISOString()).toBe('2026-12-28T12:30:00.000Z');
  });

  databaseTest('skips a holiday after a Friday 17:00 submission', async () => {
    await pool.query(
      "INSERT INTO holidays (holiday_date, name) VALUES ('2026-12-14', 'Panel holiday')"
    );

    const deadlines = await slaPolicy.deadlines(
      pool,
      new Date('2026-12-11T11:30:00.000Z'),
      1
    );

    expect(deadlines.ack_due_at.toISOString()).toBe('2026-12-16T12:30:00.000Z');
    expect(deadlines.current_deadline.toISOString()).toBe('2026-12-22T12:30:00.000Z');
  });

  databaseTest('starts after 18:00 on the next working day', async () => {
    await pool.query(
      "INSERT INTO holidays (holiday_date, name) VALUES ('2026-12-14', 'Panel holiday')"
    );

    const deadlines = await slaPolicy.deadlines(
      pool,
      new Date('2026-12-11T12:31:00.000Z'),
      1
    );

    expect(deadlines.sla_start_at.toISOString()).toBe('2026-12-15T03:30:00.000Z');
    expect(deadlines.ack_due_at.toISOString()).toBe('2026-12-16T12:30:00.000Z');
  });

  databaseTest('moves a deadline by exactly the working days paused', async () => {
    await pool.query(
      "INSERT INTO holidays (holiday_date, name) VALUES ('2026-12-14', 'Panel holiday')"
    );
    const pausedDays = await workingDays.countWorkingDays(
      pool,
      new Date('2026-12-11T11:30:00.000Z'),
      new Date('2026-12-16T11:30:00.000Z')
    );
    const movedDeadline = await workingDays.addWorkingDays(
      pool,
      new Date('2026-12-22T12:30:00.000Z'),
      pausedDays
    );

    expect(pausedDays).toBe(2);
    expect(movedDeadline.toISOString()).toBe('2026-12-24T12:30:00.000Z');
  });
});
