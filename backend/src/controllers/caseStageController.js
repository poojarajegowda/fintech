import pool from "../config/db.js";

const parseId = (value) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};
const canConfigure = (organization) => ["owner", "admin"].includes(organization.role);
const respond = (error, res, operation) => {
  if (error.code === "ER_DUP_ENTRY") return res.status(409).json({ message: "A stage with that name already exists for this case type." });
  console.error(`${operation} failed:`, error.message);
  return res.status(500).json({ message: "Unable to complete this stage request right now." });
};

export const listCaseStages = async (req, res) => {
  const caseType = typeof req.query.case_type === "string" ? req.query.case_type.trim().slice(0, 100) : "";
  const includeInactive = req.query.include_inactive === "true" && canConfigure(req.clientOrganization);
  try {
    const [rows] = await pool.query(
      `SELECT id, organization_id, case_type, stage_name, stage_order, is_active, created_at
       FROM case_stages WHERE organization_id = ? ${caseType ? "AND case_type = ?" : ""} ${includeInactive ? "" : "AND is_active = 1"}
       ORDER BY case_type, stage_order, id`,
      caseType ? [req.clientOrganization.id, caseType] : [req.clientOrganization.id],
    );
    return res.status(200).json({ data: rows });
  } catch (error) { return respond(error, res, "List case stages"); }
};

export const createCaseStage = async (req, res) => {
  if (!canConfigure(req.clientOrganization)) return res.status(403).json({ message: "Only organization owners and admins can configure case stages." });
  const caseType = typeof req.body?.case_type === "string" ? req.body.case_type.trim() : "";
  const stageName = typeof req.body?.stage_name === "string" ? req.body.stage_name.trim() : "";
  const stageOrder = Number(req.body?.stage_order ?? 0);
  if (!caseType || caseType.length > 100 || !stageName || stageName.length > 100 || !Number.isSafeInteger(stageOrder) || stageOrder < 0) {
    return res.status(400).json({ message: "Enter a case type, stage name, and non-negative display order." });
  }
  try {
    const [result] = await pool.query(
      `INSERT INTO case_stages (organization_id, case_type, stage_name, stage_order)
       VALUES (?, ?, ?, ?)`,
      [req.clientOrganization.id, caseType, stageName, stageOrder],
    );
    return res.status(201).json({ message: "Case stage created.", data: { id: result.insertId, case_type: caseType, stage_name: stageName, stage_order: stageOrder, is_active: 1 } });
  } catch (error) { return respond(error, res, "Create case stage"); }
};

export const updateCaseStage = async (req, res) => {
  if (!canConfigure(req.clientOrganization)) return res.status(403).json({ message: "Only organization owners and admins can configure case stages." });
  const stageId = parseId(req.params.id);
  const stageName = typeof req.body?.stage_name === "string" ? req.body.stage_name.trim() : "";
  const stageOrder = Number(req.body?.stage_order);
  if (!stageId || !stageName || stageName.length > 100 || !Number.isSafeInteger(stageOrder) || stageOrder < 0) {
    return res.status(400).json({ message: "Enter a valid stage name and non-negative display order." });
  }
  try {
    const [rows] = await pool.query("SELECT stage_name FROM case_stages WHERE id = ? AND organization_id = ?", [stageId, req.clientOrganization.id]);
    if (!rows.length) return res.status(404).json({ message: "Case stage not found." });
    if (rows[0].stage_name !== stageName) {
      const [references] = await pool.query(
        `SELECT id FROM case_stage_history WHERE organization_id = ? AND (old_stage_id = ? OR new_stage_id = ?) LIMIT 1`,
        [req.clientOrganization.id, stageId, stageId],
      );
      if (references.length) return res.status(409).json({ message: "A stage in case history cannot be renamed. Deactivate it and add a replacement stage." });
    }
    await pool.query("UPDATE case_stages SET stage_name = ?, stage_order = ? WHERE id = ? AND organization_id = ?", [stageName, stageOrder, stageId, req.clientOrganization.id]);
    return res.status(200).json({ message: "Case stage updated." });
  } catch (error) { return respond(error, res, "Update case stage"); }
};

export const deactivateCaseStage = async (req, res) => {
  if (!canConfigure(req.clientOrganization)) return res.status(403).json({ message: "Only organization owners and admins can configure case stages." });
  const stageId = parseId(req.params.id);
  if (!stageId) return res.status(400).json({ message: "Stage id is invalid." });
  try {
    const [currentCases] = await pool.query("SELECT id FROM cases WHERE organization_id = ? AND current_stage_id = ? LIMIT 1", [req.clientOrganization.id, stageId]);
    if (currentCases.length) return res.status(409).json({ message: "This is the current stage of one or more cases. Move those cases to another stage first." });
    const [result] = await pool.query("UPDATE case_stages SET is_active = 0 WHERE id = ? AND organization_id = ? AND is_active = 1", [stageId, req.clientOrganization.id]);
    if (!result.affectedRows) return res.status(404).json({ message: "Active case stage not found." });
    return res.status(200).json({ message: "Case stage deactivated." });
  } catch (error) { return respond(error, res, "Deactivate case stage"); }
};
