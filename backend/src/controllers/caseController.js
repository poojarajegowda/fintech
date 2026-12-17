import { enqueueNotification } from "../services/notificationEvents.js";
import pool from "../config/db.js";
import { parseCreateCase, parseUpdateCase } from "../validations/caseValidation.js";
import { createInitialCaseAssignments, setPrimaryAssignment, syncSupportingAssignments } from "../services/caseAssignmentService.js";

const canManageAllCases = (role) => role === "owner" || role === "admin";
const canManageCase = (organization, item) => canManageAllCases(organization.role) ||
  Boolean(item.is_assigned_member);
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
  if(action==="STAGE_CHANGED" || action==="STATUS_CHANGED" && ["CLOSED","ACTIVE"].includes(details?.to)) {
    await enqueueNotification(connection,{orgId:organizationId,type:action==="STAGE_CHANGED"?"CASE_STAGE_CHANGED":"CASE_STATUS_CHANGED",entityId:caseId,caseId,actorId:userId,value:details?.to||null});
  }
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
  c.assessment_year, c.authority, c.authority_reference, c.current_stage, c.current_stage_id,
  c.assigned_to_user_id, c.priority, c.status, c.created_by_user_id,
  c.created_at, c.updated_at,
  cl.client_name,
  assigned.first_name AS assigned_first_name, assigned.last_name AS assigned_last_name,
  (SELECT COUNT(*) FROM case_assignments ca WHERE ca.organization_id = c.organization_id AND ca.case_id = c.id AND ca.is_active = 1) AS team_count,
  (SELECT DATE_FORMAT(MIN(h.hearing_datetime), '%Y-%m-%dT%H:%i:%s.000Z')
   FROM hearings h WHERE h.organization_id = c.organization_id AND h.case_id = c.id
     AND (? OR h.assigned_to = ?) AND h.status = 'SCHEDULED' AND h.hearing_datetime >= UTC_TIMESTAMP()) AS next_hearing_date`;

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
  if (req.clientOrganization.role === "member") {
    conditions.push(`EXISTS (SELECT 1 FROM case_assignments a WHERE a.organization_id=c.organization_id
      AND a.case_id=c.id AND a.is_active=1 AND a.user_id=?)`);
    parameters.push(req.clientOrganization.userId);
  }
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
      `SELECT ${listFields},
              EXISTS (SELECT 1 FROM case_assignments mine WHERE mine.organization_id = c.organization_id
                      AND mine.case_id = c.id AND mine.user_id = ? AND mine.is_active = 1) AS is_assigned_member
       ${caseJoins}
       WHERE ${where}
       ORDER BY FIELD(c.status, 'ACTIVE', 'ON_HOLD', 'CLOSED', 'ARCHIVED'), c.updated_at DESC, c.id DESC
       LIMIT ? OFFSET ?`,
      [canManageAllCases(req.clientOrganization.role), req.clientOrganization.userId, req.clientOrganization.userId, ...parameters, limit, offset],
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
    const [stageRows] = await connection.query(
      `SELECT id FROM case_stages
       WHERE organization_id = ? AND case_type = ? AND stage_name = ? AND is_active = 1
       LIMIT 1 FOR UPDATE`,
      [organization.id, caseDetails.case_type, caseDetails.current_stage],
    );
    if (!stageRows.length) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(400).json({ message: "Select a configured active stage for this case type." });
    }
    const [result] = await connection.query(
      `INSERT INTO cases
       (organization_id, client_id, case_number, case_title, case_type, assessment_year,
        authority, authority_reference, current_stage, current_stage_id, assigned_to_user_id, priority,
        description, status, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [organization.id, caseDetails.client_id, caseDetails.case_number, caseDetails.case_title,
        caseDetails.case_type, caseDetails.assessment_year, caseDetails.authority,
        nullable(caseDetails.authority_reference), caseDetails.current_stage, stageRows[0].id,
        caseDetails.assigned_to_user_id, caseDetails.priority, nullable(caseDetails.description),
        caseDetails.status, organization.userId],
    );
    await connection.query(
      `INSERT INTO case_stage_history (organization_id, case_id, old_stage_id, new_stage_id, remarks, changed_by)
       VALUES (?, ?, NULL, ?, 'Initial stage assigned when the case was created.', ?)`,
      [organization.id, result.insertId, stageRows[0].id, organization.userId],
    );
    await connection.query(
      `INSERT INTO case_status_history (organization_id, case_id, old_status, new_status, remarks, changed_by)
       VALUES (?, ?, NULL, ?, 'Initial status assigned when the case was created.', ?)`,
      [organization.id, result.insertId, caseDetails.status, organization.userId],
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
              EXISTS (SELECT 1 FROM case_assignments mine WHERE mine.organization_id = c.organization_id
                      AND mine.case_id = c.id AND mine.user_id = ? AND mine.is_active = 1) AS is_assigned_member,
              cl.email AS client_email, cl.phone AS client_phone,
              creator.first_name AS creator_first_name, creator.last_name AS creator_last_name
       ${caseJoins}
       JOIN \`user\` creator ON creator.id = c.created_by_user_id
       WHERE c.organization_id = ? AND c.id = ?
       LIMIT 1`,
      [canManageAllCases(req.clientOrganization.role), req.clientOrganization.userId, req.clientOrganization.userId, req.clientOrganization.id, caseId],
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
      `SELECT client_id, created_by_user_id, assigned_to_user_id, current_stage, status,
              EXISTS (SELECT 1 FROM case_assignments mine WHERE mine.organization_id = cases.organization_id
                      AND mine.case_id = cases.id AND mine.user_id = ? AND mine.is_active = 1) AS is_assigned_member
       FROM cases WHERE organization_id = ? AND id = ? LIMIT 1 FOR UPDATE`,
      [organization.userId, organization.id, caseId],
    );
    const existing = rows[0];
    if (!existing) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ message: "Case not found." });
    }
    if (!canManageCase(organization, existing) || (organization.role === "member" &&
        (Number(existing.assigned_to_user_id) !== Number(updates.assigned_to_user_id) ||
         updates.supporting_user_ids !== undefined))) {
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
           assigned_to_user_id = ?, priority = ?, description = ?, updated_at = CURRENT_TIMESTAMP
       WHERE organization_id = ? AND id = ?`,
      [updates.case_title, updates.case_type, updates.assessment_year, updates.authority,
        nullable(updates.authority_reference), updates.assigned_to_user_id,
        updates.priority, nullable(updates.description), organization.id, caseId],
    );
    await logCaseActivity(connection, {
      organizationId: organization.id,
      caseId,
      userId: organization.userId,
      action: "UPDATED",
      details: { fields: changedFields },
    });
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
  return changeCaseStatus(req, res, caseId, status, req.body?.remarks, req.body?.changed_at);
};

export const archiveCase = async (req, res) => {
  const caseId = parseId(req.params.id);
  if (!caseId) return res.status(400).json({ message: "Case id is invalid." });
  return changeCaseStatus(req, res, caseId, "ARCHIVED", req.body?.remarks, req.body?.changed_at);
};

const changeCaseStatus = async (req, res, caseId, nextStatus, remarks, changedAt) => {
  const normalizedRemarks = typeof remarks === "string" ? remarks.trim() : "";
  if (!normalizedRemarks) return res.status(400).json({ message: "Enter a reason for the status change." });
  if (normalizedRemarks.length > 2000) return res.status(400).json({ message: "Status remarks must be 2,000 characters or fewer." });
  const timestamp = parseHistoryTimestamp(changedAt);
  if (changedAt && !timestamp) return res.status(400).json({ message: "Enter a valid status update date and time." });
  const organization = req.clientOrganization;
  let connection;
  let transactionStarted = false;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const [rows] = await connection.query(
      `SELECT created_by_user_id, assigned_to_user_id, status,
              EXISTS (SELECT 1 FROM case_assignments mine WHERE mine.organization_id = cases.organization_id
                      AND mine.case_id = cases.id AND mine.user_id = ? AND mine.is_active = 1) AS is_assigned_member
       FROM cases WHERE organization_id = ? AND id = ? LIMIT 1 FOR UPDATE`,
      [organization.userId, organization.id, caseId],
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
    await connection.query(
      `INSERT INTO case_status_history (organization_id, case_id, old_status, new_status, remarks, changed_by, changed_at)
       VALUES (?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP))`,
      [organization.id, caseId, item.status, nextStatus, normalizedRemarks || null, organization.userId, timestamp],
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

const parseHistoryTimestamp = (value) => {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?)?$/.test(value)) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  return value.replace("T", " ").length === 10 ? `${value} 00:00:00` : `${value.replace("T", " ")}${value.length === 16 ? ":00" : ""}`;
};

export const updateCaseStage = async (req, res) => {
  const caseId = parseId(req.params.id);
  const stageId = parseId(req.body?.stage_id);
  if (!caseId || !stageId) return res.status(400).json({ message: "Case and stage ids must be valid." });
  const remarks = typeof req.body?.remarks === "string" ? req.body.remarks.trim() : "";
  const documentReference = typeof req.body?.supporting_document_reference === "string" ? req.body.supporting_document_reference.trim() : "";
  if (!remarks) return res.status(400).json({ message: "Enter remarks explaining the stage update." });
  if (remarks.length > 2000 || documentReference.length > 2048) return res.status(400).json({ message: "Remarks or document reference exceed the allowed length." });
  const changedAt = parseHistoryTimestamp(req.body?.changed_at);
  if (req.body?.changed_at && !changedAt) return res.status(400).json({ message: "Enter a valid stage update date and time." });
  const organization = req.clientOrganization;
  let connection;
  let transactionStarted = false;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const [cases] = await connection.query(
      `SELECT id, case_type, current_stage_id, current_stage, created_by_user_id, assigned_to_user_id, status,
              EXISTS (SELECT 1 FROM case_assignments mine WHERE mine.organization_id = cases.organization_id
                      AND mine.case_id = cases.id AND mine.user_id = ? AND mine.is_active = 1) AS is_assigned_member
       FROM cases WHERE organization_id = ? AND id = ? LIMIT 1 FOR UPDATE`,
      [organization.userId, organization.id, caseId],
    );
    const item = cases[0];
    if (!item) {
      await connection.rollback(); transactionStarted = false;
      return res.status(404).json({ message: "Case not found." });
    }
    if (!canManageCase(organization, item)) {
      await connection.rollback(); transactionStarted = false;
      return res.status(403).json({ message: "You do not have permission to update this case stage." });
    }
    if (item.status === "ARCHIVED") {
      await connection.rollback(); transactionStarted = false;
      return res.status(409).json({ message: "Restore this case before changing its stage." });
    }
    const [stages] = await connection.query(
      `SELECT id, stage_name FROM case_stages
       WHERE id = ? AND organization_id = ? AND case_type = ? AND is_active = 1 LIMIT 1 FOR UPDATE`,
      [stageId, organization.id, item.case_type],
    );
    if (!stages.length) {
      await connection.rollback(); transactionStarted = false;
      return res.status(400).json({ message: "Select an active stage configured for this case type." });
    }
    if (Number(item.current_stage_id) === stageId) {
      await connection.rollback(); transactionStarted = false;
      return res.status(409).json({ message: "This is already the current case stage." });
    }
    await connection.query(
      `UPDATE cases SET current_stage_id = ?, current_stage = ?, updated_at = CURRENT_TIMESTAMP
       WHERE organization_id = ? AND id = ?`,
      [stageId, stages[0].stage_name, organization.id, caseId],
    );
    await connection.query(
      `INSERT INTO case_stage_history
       (organization_id, case_id, old_stage_id, new_stage_id, remarks, supporting_document_reference, changed_by, changed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP))`,
      [organization.id, caseId, item.current_stage_id || null, stageId, remarks || null, documentReference || null, organization.userId, changedAt],
    );
    await logCaseActivity(connection, {
      organizationId: organization.id, caseId, userId: organization.userId, action: "STAGE_CHANGED",
      details: { from: item.current_stage, to: stages[0].stage_name, remarks: remarks || null },
    });
    await connection.commit(); transactionStarted = false;
    return res.status(200).json({ message: "Case stage updated.", data: { stage_id: stageId, stage_name: stages[0].stage_name } });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    return respondToDatabaseError(error, res, "Update case stage");
  } finally { connection?.release(); }
};

export const getCaseStageHistory = async (req, res) => {
  const caseId = parseId(req.params.id);
  if (!caseId) return res.status(400).json({ message: "Case id is invalid." });
  try {
    const [rows] = await pool.query(
      `SELECT h.id, h.old_stage_id, h.new_stage_id, old_stage.stage_name AS old_stage_name,
              new_stage.stage_name AS new_stage_name, h.remarks, h.supporting_document_reference,
              h.changed_at, h.changed_by,
              COALESCE(NULLIF(TRIM(CONCAT_WS(' ', actor.first_name, actor.last_name)), ''), 'Team member') AS changed_by_name
       FROM case_stage_history h
       LEFT JOIN case_stages old_stage ON old_stage.id = h.old_stage_id AND old_stage.organization_id = h.organization_id
       JOIN case_stages new_stage ON new_stage.id = h.new_stage_id AND new_stage.organization_id = h.organization_id
       LEFT JOIN \`user\` actor ON actor.id = h.changed_by
       WHERE h.organization_id = ? AND h.case_id = ? ORDER BY h.changed_at DESC, h.id DESC`,
      [req.clientOrganization.id, caseId],
    );
    return res.status(200).json({ data: rows });
  } catch (error) { return respondToDatabaseError(error, res, "List case stage history"); }
};

export const getCaseStatusHistory = async (req, res) => {
  const caseId = parseId(req.params.id);
  if (!caseId) return res.status(400).json({ message: "Case id is invalid." });
  try {
    const [rows] = await pool.query(
      `SELECT h.id, h.old_status, h.new_status, h.remarks, h.changed_at, h.changed_by,
              COALESCE(NULLIF(TRIM(CONCAT_WS(' ', actor.first_name, actor.last_name)), ''), 'Team member') AS changed_by_name
       FROM case_status_history h LEFT JOIN \`user\` actor ON actor.id = h.changed_by
       WHERE h.organization_id = ? AND h.case_id = ? ORDER BY h.changed_at DESC, h.id DESC`,
      [req.clientOrganization.id, caseId],
    );
    return res.status(200).json({ data: rows });
  } catch (error) { return respondToDatabaseError(error, res, "List case status history"); }
};
