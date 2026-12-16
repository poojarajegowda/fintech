import pool from "../config/db.js";

// requireClientOrganization resolves the active membership from the database.
export async function ownerAnalytics(req, res) {
  const { role, id } = req.clientOrganization;
  if (role !== "owner") {
    return res.status(403).json({ message: "Only owners can view workspace analytics." });
  }
  try {
    const [[data]] = await pool.query(
      `SELECT
        (SELECT COUNT(*) FROM clients WHERE organization_id = ?) AS clients,
        (SELECT COUNT(*) FROM cases WHERE organization_id = ? AND status = 'ACTIVE') AS activeCases,
        COUNT(*) AS openTasks,
        COUNT(CASE WHEN due_at < UTC_TIMESTAMP() THEN 1 END) AS overdue
       FROM tasks
       WHERE organization_id = ? AND status NOT IN ('COMPLETED', 'CANCELLED')`,
      [id, id, id],
    );
    return res.json({ data });
  } catch (error) {
    console.error("Workspace analytics failed:", error.message);
    return res.status(500).json({ message: "Unable to load workspace analytics." });
  }
}
