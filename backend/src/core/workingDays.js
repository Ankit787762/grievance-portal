const workdayPredicate = `EXTRACT(DOW FROM dates.day) <> 0
  AND NOT (
    EXTRACT(DOW FROM dates.day) = 6
    AND ((EXTRACT(DAY FROM dates.day)::int - 1) / 7 + 1) IN (2, 4)
  )
  AND NOT EXISTS (
    SELECT 1 FROM holidays WHERE holiday_date = dates.day
  )`;

async function countWorkingDays(client, startExclusive, endInclusive) {
  const result = await client.query(
    `SELECT COUNT(*)::int AS days
     FROM generate_series(
       (($1::timestamptz AT TIME ZONE 'Asia/Kolkata')::date + 1)::timestamp,
       (($2::timestamptz AT TIME ZONE 'Asia/Kolkata')::date)::timestamp,
       interval '1 day'
     ) AS dates(day)
     WHERE ${workdayPredicate}`,
    [startExclusive, endInclusive]
  );
  return result.rows[0].days;
}

async function addWorkingDays(client, startAt, days) {
  if (!Number.isInteger(days) || days < 0) {
    throw new TypeError('Working-day offset must be a non-negative integer.');
  }
  if (days === 0) return startAt;

  const result = await client.query(
    `SELECT (dates.day::date + TIME '18:00') AT TIME ZONE 'Asia/Kolkata' AS deadline
     FROM generate_series(
       (($1::timestamptz AT TIME ZONE 'Asia/Kolkata')::date + 1)::timestamp,
       (($1::timestamptz AT TIME ZONE 'Asia/Kolkata')::date + 370)::timestamp,
       interval '1 day'
     ) AS dates(day)
     WHERE ${workdayPredicate}
     ORDER BY dates.day
     OFFSET $2::int - 1
     LIMIT 1`,
    [startAt, days]
  );
  if (!result.rows[0]) throw new Error('Unable to calculate the working-day deadline.');
  return result.rows[0].deadline;
}

module.exports = { countWorkingDays, addWorkingDays };
