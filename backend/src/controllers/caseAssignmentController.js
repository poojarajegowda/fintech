import pool from "../config/db.js";
import {
  CaseAssignmentError,
  addSupportingAssignment,
  changeAssignmentRole,
  setPrimaryAssignment,
  removeCaseAssignment,
} from "../services/caseAssignmentService.js";

const canManageAllCases = (role) => role === "owner" || role === "admin";
const canManageCase = (organization, item) => canManageAllCases(organization.role) ||
  String(item.created_by_user_id) === String(organization.userId) ||
  String(item.assigned_to_user_id) === String(organization.userId);
const parseId = (value) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};
const respondToError = (error, res, operation) => {
  if (error instanceof CaseAssignmentError) return res.status(error.status).json({ message: error.message });
  if (error.code === "ER_DUP_ENTRY") return res.status(409).json({ message: "That employee is already assigned or a primary employee already exists." });
  console.error(`${operation} failed:`, error.message);
  return res.status(500).json({ message: "Unable to complete this assignment request right now." });
};

const parseCase = (req, res) => {
  const caseId = parseId(req.params.id);
  if (!caseId) {
    res.status(400).json({ message: "Case id is invalid." });
    return null;
  }
  return caseId;
};

const lockCase = async (connection, organizationId, caseId) => {
  const [rows] = await connection.query(
    `SELECT id, created_by_user_id, assigned_to_user_id, status
     FROM cases WHERE organization_id = ? AND id = ? LIMIT 1 FOR UPDATE`,
    [organizationId, caseId],
  );
  return rows[0] || null;
};

const getCaseForRead = async (organizationId, caseId) => {
  const [rows] = await pool.query(
    `SELECT id, organization_id FROM cases WHERE organization_id = ? AND id = ? LIMIT 1`,
    [organizationId, caseId],
  );
  return rows[0] || null;
};

const getActiveTeam = async (organizationId, caseId) => {
  const [rows] = await pool.query(
    `SELECT ca.id, ca.user_id, ca.assignment_role, ca.assigned_at,
            u.first_name, u.last_name, u.email
     FROM case_assignments ca
     JOIN \`user\` u ON u.id = ca.user_id
     WHERE ca.organization_id = ? AND ca.case_id = ? AND ca.is_active = 1
     ORDER BY FIELD(ca.assignment_role, 'PRIMARY', 'SUPPORTING'), u.first_name, u.last_name`,
    [organizationId, caseId],
  );
  return rows;
};

export const getCaseAssignments = async (req, res) => {
  const caseId = parseCase(req, res);
  if (!caseId) return;
  try {
    if (!(await getCaseForRead(req.clientOrganization.id, caseId))) return res.status(404).json({ message: "Case not found." });
    const assignments = await getActiveTeam(req.clientOrganization.id, caseId);
    return res.status(200).json({ data: assignments });
  } catch (error) {
    return respondToError(error, res, "List case assignments");
  }
};

export const addCaseAssignments = async (req, res) => {
  const caseId = parseCase(req, res);
  if (!caseId) return;
  const assignments = req.body?.assignments;
  if (!Array.isArray(assignments) || assignments.length < 1 || assignments.length > 100) {
    return res.status(400).json({ message: "Select one or more employees to assign." });
  }
  const normalized = [];
  for (const assignment of assignments) {
    const userId = parseId(assignment?.user_id);
    const role = assignment?.assignment_role;
    if (!userId || !["PRIMARY", "SUPPORTING"].includes(role)) {
      return res.status(400).json({ message: "Each assignment needs a valid employee and role." });
    }
    if (normalized.some((item) => item.user_id === userId)) {
      return res.status(400).json({ message: "An employee can only be assigned once." });
    }
    normalized.push({ user_id: userId, assignment_role: role });
  }
  if (normalized.filter((item) => item.assignment_role === "PRIMARY").length > 1) {
    return res.status(400).json({ message: "Only one employee can be designated as primary in a request." });
  }

  const organization = req.clientOrganization;
  let connection;
  let transactionStarted = false;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const item = await lockCase(connection, organization.id, caseId);
    if (!item) {
      await connection.rollback(); transactionStarted = false;
      return res.status(404).json({ message: "Case not found." });
    }
    if (!canManageCase(organization, item)) {
      await connection.rollback(); transactionStarted = false;
      return res.status(403).json({ message: "You do not have permission to change this case team." });
    }
    if (item.status === "ARCHIVED") {
      await connection.rollback(); transactionStarted = false;
      return res.status(409).json({ message: "Restore this case before changing its team." });
    }
    const primary = normalized.find((entry) => entry.assignment_role === "PRIMARY");
    if (primary) {
      await setPrimaryAssignment(connection, {
        organizationId: organization.id, caseId, userId: primary.user_id, changedBy: organization.userId,
      });
    }
    for (const assignment of normalized.filter((entry) => entry.assignment_role === "SUPPORTING")) {
      if (primary && String(assignment.user_id) === String(item.assigned_to_user_id)) continue;
      await addSupportingAssignment(connection, {
        organizationId: organization.id, caseId, userId: assignment.user_id, changedBy: organization.userId,
      });
    }
    await connection.commit(); transactionStarted = false;
    return res.status(201).json({ message: "Case team updated.", data: await getActiveTeam(organization.id, caseId) });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    return respondToError(error, res, "Assign employees to case");
  } finally {
    connection?.release();
  }
};

export const updateCaseAssignment = async (req, res) => {
  const caseId = parseCase(req, res);
  if (!caseId) return;
  const assignmentId = parseId(req.params.assignmentId);
  if (!assignmentId) return res.status(400).json({ message: "Assignment id is invalid." });
  const role = req.body?.assignment_role;
  if (!["PRIMARY", "SUPPORTING"].includes(role)) return res.status(400).json({ message: "Role must be PRIMARY or SUPPORTING." });
  return mutateAssignment(req, res, caseId, async (connection, organization, item) => {
    await changeAssignmentRole(connection, {
      organizationId: organization.id, caseId, assignmentId, role, changedBy: organization.userId,
    });
    return "Case assignment role updated.";
  });
};

export const deleteCaseAssignment = async (req, res) => {
  const caseId = parseCase(req, res);
  if (!caseId) return;
  const assignmentId = parseId(req.params.assignmentId);
  if (!assignmentId) return res.status(400).json({ message: "Assignment id is invalid." });
  return mutateAssignment(req, res, caseId, async (connection, organization) => {
    await removeCaseAssignment(connection, {
      organizationId: organization.id, caseId, assignmentId, changedBy: organization.userId,
    });
    return "Employee removed from case.";
  });
};

const mutateAssignment = async (req, res, caseId, mutation) => {
  const organization = req.clientOrganization;
  let connection;
  let transactionStarted = false;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const item = await lockCase(connection, organization.id, caseId);
    if (!item) {
      await connection.rollback(); transactionStarted = false;
      return res.status(404).json({ message: "Case not found." });
    }
    if (!canManageCase(organization, item)) {
      await connection.rollback(); transactionStarted = false;
      return res.status(403).json({ message: "You do not have permission to change this case team." });
    }
    if (item.status === "ARCHIVED") {
      await connection.rollback(); transactionStarted = false;
      return res.status(409).json({ message: "Restore this case before changing its team." });
    }
    const message = await mutation(connection, organization, item);
    await connection.commit(); transactionStarted = false;
    return res.status(200).json({ message, data: await getActiveTeam(organization.id, caseId) });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    return respondToError(error, res, "Update case assignment");
  } finally {
    connection?.release();
  }
};

export const getCaseAssignmentHistory = async (req, res) => {
  const caseId = parseCase(req, res);
  if (!caseId) return;
  try {
    if (!(await getCaseForRead(req.clientOrganization.id, caseId))) return res.status(404).json({ message: "Case not found." });
    const [history] = await pool.query(
      `SELECT h.id, h.user_id, h.action, h.old_role, h.new_role, h.changed_at,
              CONCAT_WS(' ', subject.first_name, subject.last_name) AS employee_name,
              subject.email AS employee_email,
              CONCAT_WS(' ', actor.first_name, actor.last_name) AS changed_by_name
       FROM case_assignment_history h
       JOIN \`user\` subject ON subject.id = h.user_id
       JOIN \`user\` actor ON actor.id = h.changed_by
       WHERE h.organization_id = ? AND h.case_id = ?
       ORDER BY h.changed_at DESC, h.id DESC`,
      [req.clientOrganization.id, caseId],
    );
    return res.status(200).json({ data: history });
  } catch (error) {
    return respondToError(error, res, "List case assignment history");
  }
};

export const listMyAssignedCases = async (req, res) => {
  const organizationId = req.clientOrganization.id;
  const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 120) : "";
  const status = typeof req.query.status === "string" ? req.query.status.toUpperCase() : "ALL";
  const limit = Math.min(Math.max(Math.floor(Number(req.query.limit) || 25), 1), 100);
  const offset = Math.max(Math.floor(Number(req.query.offset) || 0), 0);
  if (!new Set(["ACTIVE", "ON_HOLD", "CLOSED", "ARCHIVED", "ALL"]).has(status)) {
    return res.status(400).json({ message: "Case status filter is invalid." });
  }
  const filters = ["mine.organization_id = ?", "mine.user_id = ?", "mine.is_active = 1"];
  const values = [organizationId, req.clientOrganization.userId];
  if (status !== "ALL") { filters.push("c.status = ?"); values.push(status); }
  if (search) {
    const like = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
    filters.push("(c.case_number LIKE ? OR c.case_title LIKE ? OR cl.client_name LIKE ?)");
    values.push(like, like, like);
  }
  const where = filters.join(" AND ");
  try {
    const [counts] = await pool.query(
      `SELECT COUNT(*) AS total FROM case_assignments mine
       JOIN cases c ON c.id = mine.case_id AND c.organization_id = mine.organization_id
       JOIN clients cl ON cl.id = c.client_id AND cl.organization_id = c.organization_id
       WHERE ${where}`,
      values,
    );
    const [rows] = await pool.query(
      `SELECT c.id, c.organization_id, c.client_id, c.case_number, c.case_title, c.case_type,
              c.assessment_year, c.current_stage, c.assigned_to_user_id, c.priority, c.status,
              c.created_at, c.updated_at, cl.client_name,
              primary_user.first_name AS assigned_first_name, primary_user.last_name AS assigned_last_name,
              (SELECT COUNT(*) FROM case_assignments ca WHERE ca.organization_id = c.organization_id AND ca.case_id = c.id AND ca.is_active = 1) AS team_count,
              mine.assignment_role AS my_assignment_role, NULL AS next_hearing_date
       FROM case_assignments mine
       JOIN cases c ON c.id = mine.case_id AND c.organization_id = mine.organization_id
       JOIN clients cl ON cl.id = c.client_id AND cl.organization_id = c.organization_id
       JOIN \`user\` primary_user ON primary_user.id = c.assigned_to_user_id
       WHERE ${where}
       ORDER BY FIELD(c.status, 'ACTIVE', 'ON_HOLD', 'CLOSED', 'ARCHIVED'), c.updated_at DESC, c.id DESC
       LIMIT ? OFFSET ?`,
      [...values, limit, offset],
    );
    const total = Number(counts[0]?.total || 0);
    return res.status(200).json({
      data: rows.map((item) => ({
        ...item,
        case_id: `CASE-${String(item.id).padStart(6, "0")}`,
        assigned_employee: [item.assigned_first_name, item.assigned_last_name].filter(Boolean).join(" ") || "Team member",
      })),
      pagination: { total, limit, offset, hasMore: offset + rows.length < total },
    });
  } catch (error) {
    return respondToError(error, res, "List my assigned cases");
  }
};
