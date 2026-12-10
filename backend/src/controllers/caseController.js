import pool from "../config/db.js";
import { parseCreateCase, parseUpdateCase } from "../validations/caseValidation.js";
import { createInitialCaseAssignments, setPrimaryAssignment, syncSupportingAssignments } from "../services/caseAssignmentService.js";

const canManageAllCases = (role) => role === "owner" || role === "admin";
const canManageCase = (organization, item) => canManageAllCases(organization.role) ||
  String(item.created_by_user_id) === String(organization.userId) ||
  String(item.assigned_to_user_id) === String(organization.userId);
const parseId = (value) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};
const caseDisplayId = (id) => `CASE-${String(id).padStart(6, "0")}`;
const nullable = (value) => value ?? null;

const sendValidationError = (res, error) => res.status(400).json({
  message: "Review the case details and try again.",
  errors: error.issues.map(({ path, message }) => ({ field: path[0], message })),
});

const respondToDatabaseError = (error, res, operation) => {
  if (error.code === "ER_DUP_ENTRY") {
    return res.status(409).json({ message: "That case number is already in use in this organization." });
  }
  console.error(`${operation} failed:`, error.message);
  return res.status(500).json({ message: "Unable to complete this case request right now." });
};

const logCaseActivity = async (connection, { organizationId, caseId, userId, action, details = null }) => {
  await connection.query(
    `INSERT INTO case_activity (organization_id, case_id, actor_user_id, action, details)
     VALUES (?, ?, ?, ?, ?)`,
    [organizationId, caseId, userId, action, details ? JSON.stringify(details) : null],
  );
};

const verifyClientAndAssignee = async (connection, organizationId, clientId, assignedToUserId) => {
  const [clients] = await connection.query(
    `SELECT id FROM clients
     WHERE id = ? AND organization_id = ? AND status = 'ACTIVE'
     LIMIT 1 FOR UPDATE`,
    [clientId, organizationId],
  );
  if (!clients.length) return { status: 400, message: "Select an active client from this organization." };

  const [members] = await connection.query(
    `SELECT user_id FROM organization_member
     WHERE organization_id = ? AND user_id = ? AND status = 'active'
     LIMIT 1 FOR UPDATE`,
    [organizationId, assignedToUserId],
  );
  if (!members.length) return { status: 400, message: "The assigned employee must be an active member of this organization." };
  return null;
};

const listFields = `
  c.id, c.organization_id, c.client_id, c.case_number, c.case_title, c.case_type,
  c.assessment_year, c.authority, c.authority_reference, c.current_stage,
  c.assigned_to_user_id, c.priority, c.status, c.created_by_user_id,
  c.created_at, c.updated_at,
  cl.client_name,
  assigned.first_name AS assigned_first_name, assigned.last_name AS assigned_last_name,
  (SELECT COUNT(*) FROM case_assignments ca WHERE ca.organization_id = c.organization_id AND ca.case_id = c.id AND ca.is_active = 1) AS team_count,
  NULL AS next_hearing_date`;

const caseJoins = `
  FROM cases c
  JOIN clients cl ON cl.id = c.client_id AND cl.organization_id = c.organization_id
  JOIN \`user\` assigned ON assigned.id = c.assigned_to_user_id`;

export const listCases = async (req, res) => {
  const { id: organizationId } = req.clientOrganization;
  const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 120) : "";
  const clientId = req.query.client_id ? parseId(req.query.client_id) : null;
  const assignedToUserId = req.query.assigned_to_user_id ? parseId(req.query.assigned_to_user_id) : null;
  const type = typeof req.query.case_type === "string" ? req.query.case_type.trim().slice(0, 100) : "";
  const stage = typeof req.query.stage === "string" ? req.query.stage.trim().slice(0, 100) : "";
  const status = typeof req.query.status === "string" ? req.query.status.toUpperCase() : "ALL";
  const limitValue = Number(req.query.limit) || 25;
  const offsetValue = Number(req.query.offset) || 0;
  const limit = Math.min(Math.max(Math.floor(limitValue), 1), 100);
  const offset = Math.max(Math.floor(offsetValue), 0);

  if (req.query.client_id && !clientId) return res.status(400).json({ message: "Client filter is invalid." });
  if (req.query.assigned_to_user_id && !assignedToUserId) return res.status(400).json({ message: "Employee filter is invalid." });
  if (!new Set(["ACTIVE", "ON_HOLD", "CLOSED", "ARCHIVED", "ALL"]).has(status)) {
    return res.status(400).json({ message: "Case status filter is invalid." });
  }

  const conditions = ["c.organization_id = ?"];
  const parameters = [organizationId];
  if (clientId) {
    conditions.push("c.client_id = ?");
    parameters.push(clientId);
  }
  if (assignedToUserId) {
    conditions.push(`EXISTS (
      SELECT 1 FROM case_assignments assigned_filter
      WHERE assigned_filter.organization_id = c.organization_id AND assigned_filter.case_id = c.id
        AND assigned_filter.user_id = ? AND assigned_filter.is_active = 1
    )`);
    parameters.push(assignedToUserId);
  }
  if (type) {
    conditions.push("c.case_type = ?");
    parameters.push(type);
  }
  if (stage) {
    conditions.push("c.current_stage = ?");
    parameters.push(stage);
  }
  if (status !== "ALL") {
    conditions.push("c.status = ?");
    parameters.push(status);
  }
  if (search) {
    const like = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
    conditions.push("(c.case_number LIKE ? OR c.case_title LIKE ? OR cl.client_name LIKE ?)");
    parameters.push(like, like, like);
  }
  const where = conditions.join(" AND ");

  try {
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total ${caseJoins} WHERE ${where}`,
      parameters,
    );
    const [rows] = await pool.query(
      `SELECT ${listFields} ${caseJoins}
       WHERE ${where}
       ORDER BY FIELD(c.status, 'ACTIVE', 'ON_HOLD', 'CLOSED', 'ARCHIVED'), c.updated_at DESC, c.id DESC
       LIMIT ? OFFSET ?`,
      [...parameters, limit, offset],
    );
    const total = Number(countRows[0]?.total || 0);
    return res.status(200).json({
      data: rows.map((item) => ({
        ...item,
        case_id: caseDisplayId(item.id),
        assigned_employee: [item.assigned_first_name, item.assigned_last_name].filter(Boolean).join(" ") || "Team member",
        can_manage: canManageCase(req.clientOrganization, item),
      })),
      pagination: { total, limit, offset, hasMore: offset + rows.length < total },
    });
  } catch (error) {
    return respondToDatabaseError(error, res, "List cases");
  }
};

export const createCase = async (req, res) => {
  const parsed = parseCreateCase(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);
  const caseDetails = parsed.data;
  const organization = req.clientOrganization;
  let connection;
  let transactionStarted = false;

  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const referenceError = await verifyClientAndAssignee(
      connection,
      organization.id,
      caseDetails.client_id,
      caseDetails.assigned_to_user_id,
    );
    if (referenceError) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(referenceError.status).json({ message: referenceError.message });
    }
    const [result] = await connection.query(
      `INSERT INTO cases
       (organization_id, client_id, case_number, case_title, case_type, assessment_year,
        authority, authority_reference, current_stage, assigned_to_user_id, priority,
        description, status, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [organization.id, caseDetails.client_id, caseDetails.case_number, caseDetails.case_title,
        caseDetails.case_type, caseDetails.assessment_year, caseDetails.authority,
        nullable(caseDetails.authority_reference), caseDetails.current_stage,
        caseDetails.assigned_to_user_id, caseDetails.priority, nullable(caseDetails.description),
        caseDetails.status, organization.userId],
    );
    await createInitialCaseAssignments(connection, {
      organizationId: organization.id,
      caseId: result.insertId,
      primaryUserId: caseDetails.assigned_to_user_id,
      supportingUserIds: caseDetails.supporting_user_ids,
      assignedBy: organization.userId,
    });
    await logCaseActivity(connection, {
      organizationId: organization.id,
      caseId: result.insertId,
      userId: organization.userId,
      action: "CREATED",
      details: { status: caseDetails.status, stage: caseDetails.current_stage },
    });
    await connection.commit();
    transactionStarted = false;
    return res.status(201).json({
      message: "Case created.",
      data: { id: result.insertId, case_id: caseDisplayId(result.insertId) },
    });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    return respondToDatabaseError(error, res, "Create case");
  } finally {
    connection?.release();
  }
};

export const getCase = async (req, res) => {
  const caseId = parseId(req.params.id);
  if (!caseId) return res.status(400).json({ message: "Case id is invalid." });
  try {
    const [rows] = await pool.query(
      `SELECT ${listFields}, c.description,
              cl.email AS client_email, cl.phone AS client_phone,
              creator.first_name AS creator_first_name, creator.last_name AS creator_last_name
       ${caseJoins}
       JOIN \`user\` creator ON creator.id = c.created_by_user_id
       WHERE c.organization_id = ? AND c.id = ?
       LIMIT 1`,
      [req.clientOrganization.id, caseId],
    );
    const item = rows[0];
    if (!item) return res.status(404).json({ message: "Case not found." });
    const [activity] = await pool.query(
      `SELECT a.id, a.action, a.details, a.created_at,
              COALESCE(NULLIF(TRIM(CONCAT_WS(' ', actor.first_name, actor.last_name)), ''), 'Team member') AS actor_name
       FROM case_activity a
       LEFT JOIN \`user\` actor ON actor.id = a.actor_user_id
       WHERE a.organization_id = ? AND a.case_id = ?
       ORDER BY a.created_at DESC, a.id DESC`,
      [req.clientOrganization.id, caseId],
    );
    return res.status(200).json({
      data: {
        ...item,
        case_id: caseDisplayId(item.id),
        assigned_employee: [item.assigned_first_name, item.assigned_last_name].filter(Boolean).join(" ") || "Team member",
        created_by: [item.creator_first_name, item.creator_last_name].filter(Boolean).join(" ") || "Team member",
        can_manage: canManageCase(req.clientOrganization, item),
        client: { id: item.client_id, name: item.client_name, email: item.client_email, phone: item.client_phone },
        next_hearing_date: null,
        hearing_history: [],
        tasks: [],
        documents: [],
        activity: activity.map((event) => ({
          ...event,
          details: typeof event.details === "string" ? JSON.parse(event.details) : event.details,
        })),
      },
    });
  } catch (error) {
    return respondToDatabaseError(error, res, "Get case");
  }
};

export const updateCase = async (req, res) => {
  const caseId = parseId(req.params.id);
  if (!caseId) return res.status(400).json({ message: "Case id is invalid." });
  const parsed = parseUpdateCase(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);
  const updates = parsed.data;
  const organization = req.clientOrganization;
  let connection;
  let transactionStarted = false;

  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const [rows] = await connection.query(
      `SELECT client_id, created_by_user_id, assigned_to_user_id, current_stage, status
       FROM cases WHERE organization_id = ? AND id = ? LIMIT 1 FOR UPDATE`,
      [organization.id, caseId],
    );
    const existing = rows[0];
    if (!existing) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ message: "Case not found." });
    }
    if (!canManageCase(organization, existing)) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(403).json({ message: "You can only update cases you created or are assigned to." });
    }
    if (existing.status === "ARCHIVED") {
      await connection.rollback();
      transactionStarted = false;
      return res.status(409).json({ message: "Restore this case before editing it." });
    }
    const referenceError = await verifyClientAndAssignee(
      connection,
      organization.id,
      existing.client_id,
      updates.assigned_to_user_id,
    );
    if (referenceError) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(referenceError.status).json({ message: referenceError.message });
    }

    if (existing.assigned_to_user_id !== updates.assigned_to_user_id) {
      await setPrimaryAssignment(connection, {
        organizationId: organization.id,
        caseId,
        userId: updates.assigned_to_user_id,
        changedBy: organization.userId,
      });
    }
    if (updates.supporting_user_ids !== undefined) {
      await syncSupportingAssignments(connection, {
        organizationId: organization.id,
        caseId,
        primaryUserId: updates.assigned_to_user_id,
        supportingUserIds: updates.supporting_user_ids,
        changedBy: organization.userId,
      });
    }

    const changedFields = Object.keys(updates);
    await connection.query(
      `UPDATE cases
       SET case_title = ?, case_type = ?, assessment_year = ?, authority = ?, authority_reference = ?,
           current_stage = ?, assigned_to_user_id = ?, priority = ?, description = ?, updated_at = CURRENT_TIMESTAMP
       WHERE organization_id = ? AND id = ?`,
      [updates.case_title, updates.case_type, updates.assessment_year, updates.authority,
        nullable(updates.authority_reference), updates.current_stage, updates.assigned_to_user_id,
        updates.priority, nullable(updates.description), organization.id, caseId],
    );
    await logCaseActivity(connection, {
      organizationId: organization.id,
      caseId,
      userId: organization.userId,
      action: "UPDATED",
      details: { fields: changedFields },
    });
    if (existing.current_stage !== updates.current_stage) {
      await logCaseActivity(connection, {
        organizationId: organization.id,
        caseId,
        userId: organization.userId,
        action: "STAGE_CHANGED",
        details: { from: existing.current_stage, to: updates.current_stage },
      });
    }
    await connection.commit();
    transactionStarted = false;
    return res.status(200).json({ message: "Case details updated." });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    return respondToDatabaseError(error, res, "Update case");
  } finally {
    connection?.release();
  }
};

export const updateCaseStatus = async (req, res) => {
  const caseId = parseId(req.params.id);
  if (!caseId) return res.status(400).json({ message: "Case id is invalid." });
  const status = req.body?.status;
  if (!new Set(["ACTIVE", "ON_HOLD", "CLOSED"]).has(status)) {
    return res.status(400).json({ message: "Status must be Active, On hold, or Closed. Use the archive action to archive a case." });
  }
  return changeCaseStatus(req, res, caseId, status);
};

export const archiveCase = async (req, res) => {
  const caseId = parseId(req.params.id);
  if (!caseId) return res.status(400).json({ message: "Case id is invalid." });
  return changeCaseStatus(req, res, caseId, "ARCHIVED");
};

const changeCaseStatus = async (req, res, caseId, nextStatus) => {
  const organization = req.clientOrganization;
  let connection;
  let transactionStarted = false;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const [rows] = await connection.query(
      `SELECT created_by_user_id, assigned_to_user_id, status
       FROM cases WHERE organization_id = ? AND id = ? LIMIT 1 FOR UPDATE`,
      [organization.id, caseId],
    );
    const item = rows[0];
    if (!item) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ message: "Case not found." });
    }
    if (!canManageCase(organization, item)) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(403).json({ message: "You can only manage cases you created or are assigned to." });
    }
    if (item.status === nextStatus) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(409).json({ message: `This case is already ${nextStatus.toLowerCase().replaceAll("_", " ")}.` });
    }
    if (item.status === "ARCHIVED" && nextStatus !== "ACTIVE") {
      await connection.rollback();
      transactionStarted = false;
      return res.status(409).json({ message: "Restore this case before changing its status." });
    }
    await connection.query(
      `UPDATE cases SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE organization_id = ? AND id = ?`,
      [nextStatus, organization.id, caseId],
    );
    await logCaseActivity(connection, {
      organizationId: organization.id,
      caseId,
      userId: organization.userId,
      action: nextStatus === "ARCHIVED" ? "ARCHIVED" : "STATUS_CHANGED",
      details: { from: item.status, to: nextStatus },
    });
    await connection.commit();
    transactionStarted = false;
    return res.status(200).json({ message: nextStatus === "ARCHIVED" ? "Case archived." : `Case status updated to ${nextStatus.toLowerCase().replaceAll("_", " ")}.` });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    return respondToDatabaseError(error, res, "Update case status");
  } finally {
    connection?.release();
  }
};
