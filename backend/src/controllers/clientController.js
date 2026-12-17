import pool from "../config/db.js";
import {
  decryptTaxIdentifier,
  encryptTaxIdentifier,
  fingerprintTaxIdentifier,
} from "../utils/clientTaxCrypto.js";
import { parseClientInput } from "../validations/clientValidation.js";

const canManageClient = organization => ["owner", "admin"].includes(organization.role);
const nullable = (value) => value ?? null;
const parseId = (value) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

const parseClient = (body, res) => {
  const result = parseClientInput(body);
  if (!result.success) {
    res.status(400).json({
      message: "Review the client details and try again.",
      errors: result.error.issues.map(({ path, message }) => ({ field: path[0], message })),
    });
    return null;
  }
  return result.data;
};

const prepareTaxFields = (client) => {
  const pan = encryptTaxIdentifier(client.pan_number, "pan");
  const gstin = encryptTaxIdentifier(client.gstin, "gstin");
  return { pan, gstin };
};

const logActivity = async (connection, { organizationId, clientId, userId, action, details = null }) => {
  await connection.query(
    `INSERT INTO client_activity (organization_id, client_id, actor_user_id, action, details)
     VALUES (?, ?, ?, ?, ?)`,
    [organizationId, clientId, userId, action, details ? JSON.stringify(details) : null],
  );
};

const respondToDatabaseError = (error, res, operation) => {
  if (error.code === "ER_DUP_ENTRY") {
    return res.status(409).json({ message: "A client with this PAN or GSTIN already exists in this organization." });
  }
  if (error.code === "CLIENT_CRYPTO_CONFIG") {
    return res.status(503).json({ message: "Client tax data is not configured yet. Contact your system administrator." });
  }
  console.error(`${operation} failed:`, error.message);
  return res.status(500).json({ message: "Unable to complete this client request right now." });
};

export const listClients = async (req, res) => {
  const { id: organizationId } = req.clientOrganization;
  const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
  const type = typeof req.query.type === "string" ? req.query.type : "";
  const status = typeof req.query.status === "string" ? req.query.status.toUpperCase() : "ACTIVE";
  const limitValue = Number(req.query.limit) || 25;
  const offsetValue = Number(req.query.offset) || 0;
  const limit = Math.min(Math.max(Math.floor(limitValue), 1), 100);
  const offset = Math.max(Math.floor(offsetValue), 0);

  if (type && !["INDIVIDUAL", "BUSINESS"].includes(type)) {
    return res.status(400).json({ message: "Client type filter is invalid." });
  }
  if (!new Set(["ACTIVE", "ARCHIVED", "ALL"]).has(status)) {
    return res.status(400).json({ message: "Client status filter is invalid." });
  }

  const conditions = ["c.organization_id = ?"];
  const parameters = [organizationId];
  const member = req.clientOrganization.role === "member";
  if (member) {
    conditions.push(`EXISTS (SELECT 1 FROM cases cs JOIN case_assignments a
      ON a.organization_id=cs.organization_id AND a.case_id=cs.id
      WHERE cs.organization_id=c.organization_id AND cs.client_id=c.id AND a.user_id=? AND a.is_active=1)`);
    parameters.push(req.clientOrganization.userId);
  }
  if (type) {
    conditions.push("c.client_type = ?");
    parameters.push(type);
  }
  if (status !== "ALL") {
    conditions.push("c.status = ?");
    parameters.push(status);
  }
  if (search && member) {
    const like = `%${search}%`;
    conditions.push("(c.client_name LIKE ? OR c.email LIKE ? OR c.phone LIKE ?)");
    parameters.push(like, like, like);
  } else if (search) {
    const escapedSearch = search.replace(/[\\%_]/g, "\\$&");
    const like = `%${escapedSearch}%`;
    const normalizedSearch = search.toUpperCase().replace(/\s+/g, "");
    let panFingerprint = null;
    if (/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(normalizedSearch)) {
      try {
        panFingerprint = fingerprintTaxIdentifier(normalizedSearch, "pan");
      } catch (error) {
        return respondToDatabaseError(error, res, "Search clients");
      }
    }
    conditions.push("(c.client_name LIKE ? OR c.email LIKE ? OR c.phone LIKE ? OR c.pan_last_four LIKE ? OR c.pan_fingerprint = ?)");
    parameters.push(like, like, like, like, panFingerprint);
  }

  const where = conditions.join(" AND ");
  try {
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total FROM clients c WHERE ${where}`,
      parameters,
    );
    const [clients] = await pool.query(
      `SELECT c.id, c.client_type, c.client_name, c.email, c.phone,
              CASE WHEN c.pan_last_four IS NULL THEN NULL ELSE CONCAT('XXXXXX', c.pan_last_four) END AS pan_masked,
              (SELECT COUNT(*) FROM cases cs WHERE cs.organization_id = c.organization_id AND cs.client_id = c.id AND cs.status <> 'ARCHIVED'
                ${member ? "AND EXISTS (SELECT 1 FROM case_assignments a WHERE a.organization_id=cs.organization_id AND a.case_id=cs.id AND a.user_id=? AND a.is_active=1)" : ""}) AS case_count,
              c.status, c.created_at, c.updated_at, c.created_by_user_id,
              u.first_name AS created_by_first_name, u.last_name AS created_by_last_name
       FROM clients c
       JOIN \`user\` u ON u.id = c.created_by_user_id
       WHERE ${where}
       ORDER BY c.updated_at DESC, c.id DESC
       LIMIT ? OFFSET ?`,
      [...(member ? [req.clientOrganization.userId] : []), ...parameters, limit, offset],
    );
    const total = Number(countRows[0]?.total || 0);
    return res.status(200).json({
      data: clients.map((client) => ({
        ...client,
        pan_masked: member ? null : client.pan_masked,
        case_count: Number(client.case_count),
        can_manage: canManageClient(req.clientOrganization),
        created_by: [client.created_by_first_name, client.created_by_last_name].filter(Boolean).join(" ") || "Team member",
      })),
      pagination: { total, limit, offset, hasMore: offset + clients.length < total },
    });
  } catch (error) {
    return respondToDatabaseError(error, res, "List clients");
  }
};

export const createClient = async (req, res) => {
  const client = parseClient(req.body, res);
  if (!client) return;
  const { id: organizationId, userId } = req.clientOrganization;

  let connection;
  let transactionStarted = false;
  try {
    const { pan, gstin } = prepareTaxFields(client);
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const [result] = await connection.query(
      `INSERT INTO clients
       (organization_id, client_type, client_name, email, phone, pan_number, pan_fingerprint, pan_last_four,
        gstin, gstin_fingerprint, gstin_last_four, address, city, state, pincode, notes, status, created_by_user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`,
      [organizationId, client.client_type, client.client_name, nullable(client.email), nullable(client.phone),
        pan.ciphertext, pan.fingerprint, pan.lastFour, gstin.ciphertext, gstin.fingerprint, gstin.lastFour,
        nullable(client.address), nullable(client.city), nullable(client.state), nullable(client.pincode),
        nullable(client.notes), userId],
    );
    await logActivity(connection, {
      organizationId,
      clientId: result.insertId,
      userId,
      action: "CREATED",
      details: { clientType: client.client_type },
    });
    await connection.commit();
    transactionStarted = false;
    return res.status(201).json({ message: "Client created.", data: { id: result.insertId } });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    return respondToDatabaseError(error, res, "Create client");
  } finally {
    connection?.release();
  }
};

export const getClient = async (req, res) => {
  const clientId = parseId(req.params.id);
  if (!clientId) return res.status(400).json({ message: "Client id is invalid." });

  try {
    const [rows] = await pool.query(
      `SELECT c.id, c.client_type, c.client_name, c.email, c.phone,
              c.pan_number, c.pan_last_four, c.gstin, c.gstin_last_four,
              c.address, c.city, c.state, c.pincode, c.notes, c.status,
              c.created_at, c.updated_at, c.created_by_user_id,
              u.first_name AS created_by_first_name, u.last_name AS created_by_last_name
       FROM clients c
       JOIN \`user\` u ON u.id = c.created_by_user_id
       WHERE c.organization_id = ? AND c.id = ?
       LIMIT 1`,
      [req.clientOrganization.id, clientId],
    );
    const client = rows[0];
    if (!client) return res.status(404).json({ message: "Client not found." });

    if (req.clientOrganization.role === "member") {
      const { id, client_name, client_type, email, phone, status, created_at, updated_at } = client;
      return res.json({ data: { id, client_name, client_type, email, phone, status, created_at, updated_at,
        can_manage: false, can_view_tax: false, activity: [], cases: [], documents: [], invoices: [], quotations: [] } });
    }
    const [activity] = await pool.query(
      `SELECT a.id, a.action, a.details, a.created_at,
              COALESCE(NULLIF(TRIM(CONCAT_WS(' ', actor.first_name, actor.last_name)), ''), 'Team member') AS actor_name
       FROM client_activity a
       LEFT JOIN \`user\` actor ON actor.id = a.actor_user_id
       WHERE a.organization_id = ? AND a.client_id = ?
       ORDER BY a.created_at DESC, a.id DESC`,
      [req.clientOrganization.id, clientId],
    );
    const canViewTaxIdentifiers = canManageClient(req.clientOrganization);
    return res.status(200).json({
      data: {
        ...client,
        pan_number: canViewTaxIdentifiers ? decryptTaxIdentifier(client.pan_number, "pan") : null,
        gstin: canViewTaxIdentifiers ? decryptTaxIdentifier(client.gstin, "gstin") : null,
        pan_masked: client.pan_last_four ? `XXXXXX${client.pan_last_four}` : null,
        gstin_masked: client.gstin_last_four ? `${"X".repeat(11)}${client.gstin_last_four}` : null,
        can_view_tax: canViewTaxIdentifiers,
        can_manage: canManageClient(req.clientOrganization),
        created_by: [client.created_by_first_name, client.created_by_last_name].filter(Boolean).join(" ") || "Team member",
        case_count: 0,
        cases: [],
        documents: [],
        quotations: [],
        invoices: [],
        activity: activity.map((event) => ({
          ...event,
          details: typeof event.details === "string" ? JSON.parse(event.details) : event.details,
        })),
      },
    });
  } catch (error) {
    return respondToDatabaseError(error, res, "Get client");
  }
};

export const updateClient = async (req, res) => {
  const clientId = parseId(req.params.id);
  if (!clientId) return res.status(400).json({ message: "Client id is invalid." });
  const client = parseClient(req.body, res);
  if (!client) return;
  const organization = req.clientOrganization;
  let connection;
  let transactionStarted = false;
  try {
    const { pan, gstin } = prepareTaxFields(client);
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const [rows] = await connection.query(
      `SELECT created_by_user_id, status FROM clients
       WHERE organization_id = ? AND id = ? LIMIT 1 FOR UPDATE`,
      [organization.id, clientId],
    );
    const existing = rows[0];
    if (!existing) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ message: "Client not found." });
    }
    if (!canManageClient(organization)) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(403).json({ message: "You can only update client records you created." });
    }
    if (existing.status !== "ACTIVE") {
      await connection.rollback();
      transactionStarted = false;
      return res.status(409).json({ message: "Restore this client before editing its details." });
    }

    const fields = Object.keys(client);
    await connection.query(
      `UPDATE clients
       SET client_type = ?, client_name = ?, email = ?, phone = ?, pan_number = ?, pan_fingerprint = ?, pan_last_four = ?,
           gstin = ?, gstin_fingerprint = ?, gstin_last_four = ?, address = ?, city = ?, state = ?, pincode = ?, notes = ?, updated_at = CURRENT_TIMESTAMP
       WHERE organization_id = ? AND id = ?`,
      [client.client_type, client.client_name, nullable(client.email), nullable(client.phone), pan.ciphertext,
        pan.fingerprint, pan.lastFour, gstin.ciphertext, gstin.fingerprint, gstin.lastFour, nullable(client.address),
        nullable(client.city), nullable(client.state), nullable(client.pincode), nullable(client.notes), organization.id, clientId],
    );
    await logActivity(connection, {
      organizationId: organization.id,
      clientId,
      userId: organization.userId,
      action: "UPDATED",
      details: { fields },
    });
    await connection.commit();
    transactionStarted = false;
    return res.status(200).json({ message: "Client details updated." });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    return respondToDatabaseError(error, res, "Update client");
  } finally {
    connection?.release();
  }
};

const changeClientStatus = async (req, res, newStatus) => {
  const clientId = parseId(req.params.id);
  if (!clientId) return res.status(400).json({ message: "Client id is invalid." });
  const organization = req.clientOrganization;
  let connection;
  let transactionStarted = false;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const [rows] = await connection.query(
      `SELECT created_by_user_id, status FROM clients
       WHERE organization_id = ? AND id = ? LIMIT 1 FOR UPDATE`,
      [organization.id, clientId],
    );
    const client = rows[0];
    if (!client) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ message: "Client not found." });
    }
    if (!canManageClient(organization)) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(403).json({ message: "You can only manage client records you created." });
    }
    if (client.status === newStatus) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(409).json({ message: `This client is already ${newStatus.toLowerCase()}.` });
    }
    await connection.query(
      `UPDATE clients SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE organization_id = ? AND id = ?`,
      [newStatus, organization.id, clientId],
    );
    await logActivity(connection, {
      organizationId: organization.id,
      clientId,
      userId: organization.userId,
      action: newStatus === "ARCHIVED" ? "ARCHIVED" : "RESTORED",
    });
    await connection.commit();
    transactionStarted = false;
    return res.status(200).json({ message: newStatus === "ARCHIVED" ? "Client archived." : "Client restored." });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    return respondToDatabaseError(error, res, "Update client status");
  } finally {
    connection?.release();
  }
};

export const archiveClient = (req, res) => changeClientStatus(req, res, "ARCHIVED");
export const restoreClient = (req, res) => changeClientStatus(req, res, "ACTIVE");
