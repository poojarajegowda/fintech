import pool from "../config/db.js";

export const delegable = ["quotations", "invoices", "payments", "analytics", "settings"];
export const permissionsFor = ({ role, permissions }) => {
  if (role === "owner") return delegable;
  if (role !== "admin" || !Array.isArray(permissions)) return [];
  return delegable.filter(key => permissions.includes(key));
};

const denied = res => res.status(403).json({ message: "You do not have permission for this action." });
export const requireManager = (req, res, next) =>
  ["owner", "admin"].includes(req.clientOrganization.role) ? next() : denied(res);

export const requireAny = (...keys) => (req, res, next) =>
  keys.some(key => req.clientOrganization.permissions.includes(key)) ? next() : denied(res);

// Only fixed predicates from the router are interpolated. All request values are bound.
const assigned = predicate => async (req, res, next) => {
  const { role, id, userId } = req.clientOrganization;
  if (role !== "member") return next();
  const record = Number(req.params.id);
  if (!Number.isSafeInteger(record) || record < 1) return denied(res);
  const [rows] = await pool.query(
    `SELECT 1 FROM ${predicate} LIMIT 1`, [id, userId, record],
  );
  if (!rows.length) return res.status(404).json({ message: "Record not found." });
  return next();
};

export const assignedCase = assigned(
  "case_assignments WHERE organization_id=? AND user_id=? AND case_id=? AND is_active=1",
);
export const assignedHearing = assigned(
  "hearings WHERE organization_id=? AND assigned_to=? AND id=?",
);
export const assignedClient = assigned(
  `case_assignments a JOIN cases c ON c.organization_id=a.organization_id AND c.id=a.case_id
   WHERE a.organization_id=? AND a.user_id=? AND c.client_id=? AND a.is_active=1`,
);
