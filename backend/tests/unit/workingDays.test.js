const { addWorkingDays, countWorkingDays } = require('../../src/core/workingDays');

describe('working-day calculations', () => {
  test('counts only eligible working dates between the pause and resume dates', async () => {
    const client = {
      query: jest.fn().mockResolvedValue({ rows: [{ days: 3 }] }),
    };

    await expect(countWorkingDays(client, '2026-12-01T10:00:00Z', '2026-12-06T10:00:00Z')).resolves.toBe(3);
    expect(client.query.mock.calls[0][0]).toContain("AT TIME ZONE 'Asia/Kolkata'");
    expect(client.query.mock.calls[0][0]).toContain('FROM holidays');
    expect(client.query.mock.calls[0][1]).toEqual(['2026-12-01T10:00:00Z', '2026-12-06T10:00:00Z']);
  });

  test('does not query the database when no working days need to be added', async () => {
    const client = { query: jest.fn() };
    const deadline = '2026-12-10T12:30:00Z';

    await expect(addWorkingDays(client, deadline, 0)).resolves.toBe(deadline);
    expect(client.query).not.toHaveBeenCalled();
  });

  test('rejects invalid working-day offsets', async () => {
    await expect(addWorkingDays({ query: jest.fn() }, '2026-12-10T12:30:00Z', -1))
      .rejects.toThrow('Working-day offset must be a non-negative integer.');
  });
});
