async function deadlines(client, submittedAt, level = 1) {
  const acknowledgeDays = level === 1 ? 2 : null;
  const resolveDays = level === 1 ? 7 : 5;
  const result = await client.query(
    `WITH input AS (
       SELECT $1::timestamptz AS submitted_at,
              ($1::timestamptz AT TIME ZONE 'Asia/Kolkata')::date AS submitted_date,
              ($1::timestamptz AT TIME ZONE 'Asia/Kolkata')::time AS submitted_time
     ),
     calendar AS (
       SELECT dates.day::date AS day, input.*
       FROM input
       CROSS JOIN LATERAL generate_series(
         input.submitted_date,
         input.submitted_date + 90,
         interval '1 day'
       ) AS dates(day)
     ),
     workdays AS (
       SELECT calendar.day, calendar.submitted_at, calendar.submitted_date, calendar.submitted_time
       FROM calendar
       WHERE EXTRACT(DOW FROM calendar.day) <> 0
         AND NOT (
           EXTRACT(DOW FROM calendar.day) = 6
           AND ((EXTRACT(DAY FROM calendar.day)::int - 1) / 7 + 1) IN (2, 4)
         )
         AND NOT EXISTS (
           SELECT 1 FROM holidays WHERE holiday_date = calendar.day
         )
     ),
     base AS (
       SELECT input.submitted_at,
              CASE
                WHEN EXISTS (SELECT 1 FROM workdays WHERE day = input.submitted_date)
                     AND input.submitted_time < TIME '18:00'
                  THEN input.submitted_date
                ELSE (SELECT MIN(day) FROM workdays WHERE day > input.submitted_date)
              END AS start_date,
              NOT (
                EXISTS (SELECT 1 FROM workdays WHERE day = input.submitted_date)
                AND input.submitted_time < TIME '18:00'
              ) AS starts_next_workday
       FROM input
     ),
     counted_workdays AS (
       SELECT workdays.day,
              ROW_NUMBER() OVER (ORDER BY workdays.day) AS day_number
       FROM workdays
       CROSS JOIN base
       WHERE (base.starts_next_workday AND workdays.day >= base.start_date)
          OR (NOT base.starts_next_workday AND workdays.day > base.start_date)
     )
     SELECT CASE
                WHEN base.starts_next_workday
                  THEN (base.start_date + TIME '09:00') AT TIME ZONE 'Asia/Kolkata'
                ELSE base.submitted_at
            END AS sla_start_at,
            CASE WHEN $2::int IS NULL THEN NULL ELSE (
              SELECT (day + TIME '18:00') AT TIME ZONE 'Asia/Kolkata'
              FROM counted_workdays WHERE day_number = $2
            ) END AS ack_due_at,
            (
              SELECT (day + TIME '18:00') AT TIME ZONE 'Asia/Kolkata'
              FROM counted_workdays WHERE day_number = $3
            ) AS current_deadline
     FROM base`,
    [submittedAt, acknowledgeDays, resolveDays]
  );
  if (!result.rows[0]?.sla_start_at || !result.rows[0]?.current_deadline) {
    throw new Error('Unable to calculate grievance SLA deadlines');
  }
  return result.rows[0];
}

module.exports = { deadlines };
