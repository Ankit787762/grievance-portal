const { pool } = require('../../config/db');
const clock = require('../../core/clock');

const WORKING_DAY = `EXTRACT(DOW FROM day) <> 0
  AND NOT (EXTRACT(DOW FROM day) = 6 AND ((EXTRACT(DAY FROM day)::int - 1) / 7 + 1) IN (2, 4))
  AND NOT EXISTS (SELECT 1 FROM holidays h WHERE h.holiday_date = day)`;

async function get(user) {
  const now = await clock.now();
  const scope = `( $1 = 'admin' OR g.current_officer_id = $2 )`;
  const [levels, categories, resolution, breaches, ageing] = await Promise.all([
    pool.query(
      `SELECT current_level AS level, COUNT(*)::int AS count
       FROM grievances g
       WHERE ${scope} AND status NOT IN ('Resolved', 'Closed', 'Breached')
       GROUP BY current_level ORDER BY current_level`,
      [user.role, user.id]
    ),
    pool.query(
      `SELECT category, COUNT(*)::int AS count
       FROM grievances g
       WHERE ${scope} AND status NOT IN ('Resolved', 'Closed', 'Breached')
       GROUP BY category ORDER BY category`,
      [user.role, user.id]
    ),
    pool.query(
      `SELECT AVG(GREATEST(working_days - paused_working_days, 0)) AS avg_resolution_days
       FROM (
         SELECT g.paused_working_days,
                (SELECT COUNT(*)::int
                 FROM generate_series(
                   (g.submitted_at AT TIME ZONE 'Asia/Kolkata')::date + 1,
                   (g.resolved_at AT TIME ZONE 'Asia/Kolkata')::date,
                   interval '1 day'
                 ) AS dates(day)
                 WHERE ${WORKING_DAY}) AS working_days
         FROM grievances g
         WHERE ${scope} AND g.resolved_at IS NOT NULL
       ) resolved`,
      [user.role, user.id]
    ),
    pool.query(
      `SELECT officer.name AS officer, officer.id AS officer_id, officer.level,
              COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE g.status = 'Breached')::int AS breached,
              CASE WHEN COUNT(*) = 0 THEN 0
                   ELSE COUNT(*) FILTER (WHERE g.status = 'Breached')::numeric / COUNT(*)
              END AS rate
       FROM grievances g
       JOIN users officer ON officer.id = g.current_officer_id
       WHERE ($1 = 'admin' OR g.current_officer_id = $2)
       GROUP BY officer.id, officer.name, officer.level
       ORDER BY officer.level, officer.name`,
      [user.role, user.id]
    ),
    pool.query(
      `SELECT CASE
                WHEN age.working_days <= 2 THEN '0-2'
                WHEN age.working_days <= 5 THEN '3-5'
                ELSE '6+'
              END AS bucket,
              COUNT(*)::int AS count
       FROM (
         SELECT g.id,
                GREATEST(
                  (SELECT COUNT(*)::int
                   FROM generate_series(
                     (g.submitted_at AT TIME ZONE 'Asia/Kolkata')::date + 1,
                     ($3::timestamptz AT TIME ZONE 'Asia/Kolkata')::date,
                     interval '1 day'
                   ) AS dates(day)
                   WHERE ${WORKING_DAY})
                  - g.paused_working_days
                  - CASE WHEN g.status = 'Awaiting contractor' AND g.paused_at IS NOT NULL THEN
                      (SELECT COUNT(*)::int
                       FROM generate_series(
                         (g.paused_at AT TIME ZONE 'Asia/Kolkata')::date + 1,
                         ($3::timestamptz AT TIME ZONE 'Asia/Kolkata')::date,
                         interval '1 day'
                       ) AS paused_dates(day)
                       WHERE EXTRACT(DOW FROM paused_dates.day) <> 0
                         AND NOT (
                           EXTRACT(DOW FROM paused_dates.day) = 6
                           AND ((EXTRACT(DAY FROM paused_dates.day)::int - 1) / 7 + 1) IN (2, 4)
                         )
                         AND NOT EXISTS (
                           SELECT 1 FROM holidays h WHERE h.holiday_date = paused_dates.day
                         ))
                    ELSE 0
                    END,
                  0
                ) AS working_days
         FROM grievances g
         WHERE ${scope} AND g.status NOT IN ('Resolved', 'Closed', 'Breached')
       ) age
       GROUP BY bucket ORDER BY bucket`,
      [user.role, user.id, now]
    ),
  ]);
  const breachResult = await pool.query(
    `SELECT COUNT(*) FILTER (WHERE status = 'Breached')::int AS breached_count
     FROM grievances g WHERE ${scope}`,
    [user.role, user.id]
  );
  return {
    open_by_level: levels.rows,
    open_by_category: categories.rows,
    avg_resolution_days: resolution.rows[0].avg_resolution_days,
    breached_count: breachResult.rows[0].breached_count,
    breach_rate: breaches.rows,
    ageing: ageing.rows,
  };
}

module.exports = { get };
