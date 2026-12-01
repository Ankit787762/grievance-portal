async function assignCurrentOfficer(client, officerId, level, at) {
  const result = await client.query(
    `SELECT officer.id AS officer_id,
            leave_record.id AS leave_id,
            alternate.id AS alternate_id
     FROM users officer
     LEFT JOIN LATERAL (
       SELECT id, alternate_id
       FROM user_leaves
       WHERE user_id = officer.id
         AND start_date <= ($3::timestamptz AT TIME ZONE 'Asia/Kolkata')::date
         AND end_date >= ($3::timestamptz AT TIME ZONE 'Asia/Kolkata')::date
       ORDER BY end_date DESC
       LIMIT 1
     ) leave_record ON TRUE
     LEFT JOIN users alternate
       ON alternate.id = leave_record.alternate_id
       AND alternate.role = 'officer'
       AND alternate.level = officer.level
       AND alternate.is_active = TRUE
     WHERE officer.id = $1
       AND officer.role = 'officer'
       AND officer.level = $2
       AND officer.is_active = TRUE`,
    [officerId, level, at]
  );
  const assignment = result.rows[0];
  if (!assignment) return { officerId: null, reason: 'inactive' };
  if (assignment.leave_id && !assignment.alternate_id) {
    return { officerId: null, reason: 'missing_alternate' };
  }
  if (assignment.leave_id) {
    return { officerId: assignment.alternate_id, redirected: true };
  }
  return { officerId: assignment.officer_id, redirected: false };
}

module.exports = { assignCurrentOfficer };
