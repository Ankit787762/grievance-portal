async function findSimilar(client, { companyId, packageId, category, subject, now }) {
  const result = await client.query(
    `SELECT id, grievance_no, subject, status, submitted_at,
            similarity(subject, $4) AS similarity
     FROM grievances
     WHERE company_id = $1
       AND package_id = $2
       AND category = $3
       AND submitted_at >= $5::timestamptz - INTERVAL '30 days'
       AND submitted_at <= $5
       AND subject % $4
     ORDER BY similarity DESC, submitted_at DESC
     LIMIT 5`,
    [companyId, packageId, category, subject, now]
  );
  return result.rows;
}

module.exports = { findSimilar };
