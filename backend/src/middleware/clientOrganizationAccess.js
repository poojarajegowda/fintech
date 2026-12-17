import { permissionsFor } from "./workspaceAccess.js";
import pool from "../config/db.js";

export const requireClientOrganization = async (req, res, next) => {
  const requestedOrganization = req.get("x-organization-id") || req.query.organization;
  const organizationId = Number(requestedOrganization);
  if (!Number.isSafeInteger(organizationId) || organizationId < 1) {
    return res.status(400).json({ message: "Select an organization to continue." });
  }

  try {
    const [memberships] = await pool.query(
      `SELECT role, permissions FROM organization_member
       WHERE organization_id = ? AND user_id = ? AND status = 'active'
       LIMIT 1`,
      [organizationId, req.loggedInUser.id],
    );
    if (!["owner", "admin", "member"].includes(memberships[0]?.role)) {
      return res.status(403).json({ message: "You do not have access to this organization." });
    }

    req.clientOrganization = {
      id: organizationId,
      role: memberships[0].role,
      permissions: permissionsFor(memberships[0]),
      userId: req.loggedInUser.id,
    };
    return next();
  } catch (error) {
    console.error("Resolve client organization failed:", error.message);
    return res.status(500).json({ message: "Unable to verify organization access right now." });
  }
};
