import pool from "../config/db.js";

export async function dashboardOverview(req, res) {
  const { id, role, userId } = req.clientOrganization;
  const member = role === "member";
  const caseScope = member ? `AND EXISTS (
    SELECT 1 FROM case_assignments a WHERE a.organization_id=c.organization_id
    AND a.case_id=c.id AND a.user_id=? AND a.is_active=1)` : "";
  const args = member ? [id, userId] : [id];
  const since = new Date();
  since.setUTCMonth(since.getUTCMonth() - 11, 1);
  const start = since.toISOString().slice(0, 7) + "-01";

  try {
    const [[stages], [trend], [[tasks]]] = await Promise.all([
      pool.query(
        `SELECT c.current_stage AS stage, COUNT(*) AS total
         FROM cases c WHERE c.organization_id=? AND c.status='ACTIVE' ${caseScope}
         GROUP BY c.current_stage ORDER BY total DESC, stage`, args),
      pool.query(
        `SELECT DATE_FORMAT(c.created_at, '%Y-%m') AS period, COUNT(*) AS opened, 0 AS closed
         FROM cases c WHERE c.organization_id=? ${caseScope} AND c.created_at>=?
         GROUP BY period
         UNION ALL
         SELECT DATE_FORMAT(h.changed_at, '%Y-%m') AS period, 0, COUNT(DISTINCT h.case_id)
         FROM case_status_history h JOIN cases c ON c.organization_id=h.organization_id AND c.id=h.case_id
         WHERE c.organization_id=? ${caseScope} AND h.new_status='CLOSED'
           AND h.changed_at BETWEEN ? AND UTC_TIMESTAMP()
         GROUP BY period`, [...args, start, ...args, start]),
      pool.query(
        `SELECT COUNT(CASE WHEN status NOT IN ('COMPLETED','CANCELLED') THEN 1 END) AS pending,
                COUNT(CASE WHEN status='COMPLETED' THEN 1 END) AS completed,
                COUNT(CASE WHEN status='UNDER_REVIEW' THEN 1 END) AS review,
                COUNT(CASE WHEN status NOT IN ('COMPLETED','CANCELLED') AND due_at<UTC_TIMESTAMP() THEN 1 END) AS overdue
         FROM tasks WHERE organization_id=? ${member ? "AND assigned_to=?" : ""}`, args),
    ]);
    const months = Array.from({ length: 12 }, (_, i) => {
      const date = new Date(start);
      date.setUTCMonth(date.getUTCMonth() + i);
      return { period: date.toISOString().slice(0, 7), opened: 0, closed: 0 };
    });
    for (const row of trend) {
      const month = months.find(item => item.period === row.period);
      if (month) {
        month.opened += Number(row.opened);
        month.closed += Number(row.closed);
      }
    }
    res.json({ data: { stages, months, tasks } });
  } catch (error) {
    console.error("Dashboard overview failed", error.message);
    res.status(500).json({ message: "Could not load the workspace overview." });
  }
}
