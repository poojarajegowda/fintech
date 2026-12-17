import { enqueueNotification } from "../services/notificationEvents.js";
import pool from "../config/db.js";
import transporter from "../config/email.js";

const idValue = (value) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};
const textValue = (value, max = 2000) => typeof value === "string" ? value.trim().slice(0, max) : "";
const sqlUtc = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 19).replace("T", " ");
};
const asIsoUtc = (column) => `DATE_FORMAT(${column}, '%Y-%m-%dT%H:%i:%s.000Z')`;
const allCaseRole = (role) => ["owner", "admin"].includes(role);
const badId = (res) => res.status(400).json({ message: "Hearing id is invalid." });
const getTimezone = async (organizationId, connection = pool) => {
  const [rows] = await connection.query("SELECT timezone FROM organization_settings WHERE organization_id = ? LIMIT 1", [organizationId]);
  return rows[0]?.timezone || "Asia/Kolkata";
};
const localDateParts = (value, timezone) => Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
  timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
}).formatToParts(value).filter((part) => part.type !== "literal").map(({ type, value: partValue }) => [type, partValue]));
const localDateTimeToUtc = (date, time, timezone) => {
  const [year, month, day] = date.split("-").map(Number);
  const [hour = 0, minute = 0, second = 0] = time.split(":").map(Number);
  const target = Date.UTC(year, month - 1, day, hour, minute, second);
  let guess = target;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = localDateParts(new Date(guess), timezone);
    const represented = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
    guess += target - represented;
  }
  return new Date(guess);
};
const localDayRange = (date, timezone) => {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const nextDate = next.toISOString().slice(0, 10);
  return [sqlUtc(localDateTimeToUtc(date, "00:00:00", timezone)), sqlUtc(localDateTimeToUtc(nextDate, "00:00:00", timezone))];
};
const respond = (error, res, operation) => {
  if (error.code === "ER_DUP_ENTRY") return res.status(409).json({ message: "This hearing reminder already exists." });
  console.error(`${operation} failed:`, error.message);
  return res.status(500).json({ message: "Unable to complete this hearing request right now." });
};

const hearingSelect = `
  SELECT h.id, h.organization_id, h.case_id, h.title, ${asIsoUtc("h.hearing_datetime")} AS hearing_datetime,
         h.authority, h.hearing_mode, h.location, h.meeting_link, h.assigned_to, h.reminder_minutes,
         h.instructions, h.outcome, h.remarks, h.additional_information, h.required_documents,
         ${asIsoUtc("h.submission_deadline")} AS submission_deadline, h.status,
         ${asIsoUtc("h.completed_at")} AS completed_at, ${asIsoUtc("h.created_at")} AS created_at,
         ${asIsoUtc("h.updated_at")} AS updated_at,
         c.case_number, c.case_title, c.case_type, c.status AS case_status,
         cl.id AS client_id, cl.client_name,
         u.first_name AS assigned_first_name, u.last_name AS assigned_last_name, u.email AS assigned_email
  FROM hearings h
  JOIN cases c ON c.organization_id = h.organization_id AND c.id = h.case_id
  JOIN clients cl ON cl.organization_id = c.organization_id AND cl.id = c.client_id
  JOIN \`user\` u ON u.id = h.assigned_to`;

const getHearing = async (organizationId, hearingId, connection = pool) => {
  const [rows] = await connection.query(`${hearingSelect} WHERE h.organization_id = ? AND h.id = ? LIMIT 1 ${connection === pool ? "" : "FOR UPDATE"}`, [organizationId, hearingId]);
  return rows[0] || null;
};

const getCase = async (connection, organizationId, caseId, userId, lock = false) => {
  const [rows] = await connection.query(
    `SELECT c.id, c.status, c.created_by_user_id, c.assigned_to_user_id,
            EXISTS (SELECT 1 FROM case_assignments ca WHERE ca.organization_id = c.organization_id
              AND ca.case_id = c.id AND ca.user_id = ? AND ca.is_active = 1) AS is_assigned_member
     FROM cases c WHERE c.organization_id = ? AND c.id = ? LIMIT 1 ${lock ? "FOR UPDATE" : ""}`,
    [userId, organizationId, caseId],
  );
  return rows[0] || null;
};

const canManageCase = (organization, item) => allCaseRole(organization.role) || Boolean(item.is_assigned_member);
const canManageHearing = (organization, hearing) => allCaseRole(organization.role) ||
  Number(hearing.assigned_to) === Number(organization.userId);

const hearingScope = ({ role, userId }) => role === "member"
  ? { sql: " AND h.assigned_to = ?", values: [userId] }
  : { sql: "", values: [] };

const verifyAssignee = async (connection, organizationId, userId) => {
  const [members] = await connection.query(
    `SELECT user_id FROM organization_member WHERE organization_id = ? AND user_id = ? AND status = 'active' LIMIT 1`,
    [organizationId, userId],
  );
  return members.length > 0;
};

const addHistory = async (connection, organizationId, hearingId, action, oldValues, newValues, remarks, changedBy) => {
  await connection.query(
    `INSERT INTO hearing_history (organization_id, hearing_id, action, old_values, new_values, remarks, changed_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [organizationId, hearingId, action, oldValues ? JSON.stringify(oldValues) : null, newValues ? JSON.stringify(newValues) : null, remarks || null, changedBy],
  );
  if(action==="CREATED" || action==="RESCHEDULED") await enqueueNotification(connection,{
    orgId:organizationId,type:action==="CREATED"?"HEARING_SCHEDULED":"HEARING_RESCHEDULED",entityId:hearingId,actorId:changedBy
  });
};

const writeReminder = async (connection, { organizationId, hearingId, userId, hearingDate, reminderMinutes }) => {
  if (!reminderMinutes) return;
  const requested = new Date(new Date(`${hearingDate.replace(" ", "T")}Z`).getTime() - reminderMinutes * 60_000);
  const now = new Date();
  const remindAt = requested < now ? now : requested;
  await connection.query(
    `INSERT INTO hearing_reminders (organization_id, hearing_id, user_id, remind_at, channel, status)
     VALUES (?, ?, ?, ?, 'EMAIL', 'PENDING')`,
    [organizationId, hearingId, userId, sqlUtc(remindAt)],
  );
};

const parseHearingInput = (body, { requireDate = true } = {}) => {
  const title = textValue(body?.title, 200);
  const date = requireDate ? sqlUtc(body?.hearing_datetime) : null;
  const assignedTo = idValue(body?.assigned_to);
  const mode = textValue(body?.hearing_mode || "OFFLINE", 20).toUpperCase();
  const reminder = body?.reminder_minutes === "" || body?.reminder_minutes == null ? null : Number(body.reminder_minutes);
  if (!title) return { error: "Enter a hearing title." };
  if (requireDate && !date) return { error: "Enter a valid hearing date and time." };
  if (!assignedTo) return { error: "Select an active employee from this organization." };
  if (!["ONLINE", "OFFLINE"].includes(mode)) return { error: "Select Online or Offline hearing mode." };
  if (reminder !== null && ![60, 1440, 10080].includes(reminder)) return { error: "Select a supported reminder interval." };
  const meetingLink = textValue(body?.meeting_link, 1000);
  if (mode === "ONLINE" && meetingLink && !/^https?:\/\//i.test(meetingLink)) return { error: "Enter a valid meeting link starting with http:// or https://." };
  return {
    values: {
      title, hearing_datetime: date, authority: textValue(body?.authority, 200) || null,
      hearing_mode: mode, location: textValue(body?.location, 500) || null,
      meeting_link: meetingLink || null, assigned_to: assignedTo, reminder_minutes: reminder,
      instructions: textValue(body?.instructions) || null,
    },
  };
};

export const listHearings = async (req, res) => {
  const organizationId = req.clientOrganization.id;
  const search = textValue(req.query.search, 120);
  const view = textValue(req.query.view, 30).toLowerCase();
  const caseId = req.query.case_id ? idValue(req.query.case_id) : null;
  const assignedTo = req.query.assigned_to ? idValue(req.query.assigned_to) : null;
  const status = textValue(req.query.status, 20).toUpperCase();
  let timezone;
  try { timezone = await getTimezone(organizationId); } catch (error) { return respond(error, res, "Read organization timezone"); }
  const validDate = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  if (req.query.from && !validDate(req.query.from) || req.query.to && !validDate(req.query.to)) return res.status(400).json({ message: "Enter valid date filters." });
  if (req.query.from && req.query.to && req.query.from > req.query.to) return res.status(400).json({ message: "The start date must be before the end date." });
  const from = req.query.from ? localDayRange(String(req.query.from), timezone)[0] : null;
  const to = req.query.to ? sqlUtc(new Date(new Date(localDayRange(String(req.query.to), timezone)[1].replace(" ", "T") + "Z").getTime() - 1000)) : null;
  const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 500);
  const scope = hearingScope(req.clientOrganization);
  const conditions = ["h.organization_id = ?" + scope.sql];
  const params = [organizationId, ...scope.values];
  const today = localDateParts(new Date(), timezone);
  const todayString = `${today.year}-${today.month}-${today.day}`;
  const [todayStart, tomorrowStart] = localDayRange(todayString, timezone);
  if (view === "today") { conditions.push("h.hearing_datetime >= ? AND h.hearing_datetime < ?"); params.push(todayStart, tomorrowStart); }
  else if (view === "upcoming") conditions.push("h.status = 'SCHEDULED' AND h.hearing_datetime >= UTC_TIMESTAMP()");
  else if (view === "past") conditions.push("h.hearing_datetime < UTC_TIMESTAMP()");
  else if (view === "needs-updates") conditions.push("((h.status = 'SCHEDULED' AND h.hearing_datetime < UTC_TIMESTAMP()) OR (h.status = 'COMPLETED' AND (h.outcome IS NULL OR TRIM(h.outcome) = '')))");
  else if (view === "overdue") conditions.push("h.status = 'SCHEDULED' AND h.hearing_datetime < UTC_TIMESTAMP()");
  if (caseId) { conditions.push("h.case_id = ?"); params.push(caseId); }
  if (req.query.case_id && !caseId) return res.status(400).json({ message: "Case filter is invalid." });
  if (assignedTo) { conditions.push("h.assigned_to = ?"); params.push(assignedTo); }
  if (req.query.assigned_to && !assignedTo) return res.status(400).json({ message: "Employee filter is invalid." });
  if (status && status !== "ALL") {
    if (!["SCHEDULED", "COMPLETED", "ADJOURNED", "CANCELLED"].includes(status)) return res.status(400).json({ message: "Hearing status filter is invalid." });
    conditions.push("h.status = ?"); params.push(status);
  }
  if (from) { conditions.push("h.hearing_datetime >= ?"); params.push(from); }
  if (to) { conditions.push("h.hearing_datetime <= ?"); params.push(to); }
  if (search) {
    const like = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
    conditions.push("(h.title LIKE ? OR c.case_number LIKE ? OR c.case_title LIKE ? OR cl.client_name LIKE ? OR CONCAT(u.first_name, ' ', u.last_name) LIKE ?)");
    params.push(like, like, like, like, like);
  }
  try {
    const [rows] = await pool.query(`${hearingSelect} WHERE ${conditions.join(" AND ")} ORDER BY h.hearing_datetime ASC LIMIT ?`, [...params, limit]);
    const [[summary]] = await pool.query(
      `SELECT
        SUM(h.status = 'SCHEDULED' AND h.hearing_datetime >= ? AND h.hearing_datetime < DATE_ADD(?, INTERVAL 1 DAY)) AS today_count,
        SUM(h.status = 'SCHEDULED' AND h.hearing_datetime >= UTC_TIMESTAMP() AND h.hearing_datetime < DATE_ADD(UTC_TIMESTAMP(), INTERVAL 7 DAY)) AS upcoming_count,
        SUM(h.status = 'COMPLETED') AS completed_count,
        SUM(h.status = 'SCHEDULED' AND h.hearing_datetime < UTC_TIMESTAMP()) AS overdue_count
       FROM hearings h WHERE h.organization_id = ?${scope.sql}`,
      [todayStart, tomorrowStart, organizationId, ...scope.values],
    );
    return res.status(200).json({ data: rows, timezone, summary: Object.fromEntries(Object.entries(summary).map(([key, value]) => [key, Number(value || 0)])) });
  } catch (error) { return respond(error, res, "List hearings"); }
};

export const listCalendarHearings = async (req, res) => {
  const fromDate = textValue(req.query.from, 10); const toDate = textValue(req.query.to, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate) || fromDate > toDate) return res.status(400).json({ message: "Enter a valid calendar date range." });
  try {
    const timezone = await getTimezone(req.clientOrganization.id);
    const from = localDayRange(fromDate, timezone)[0]; const to = sqlUtc(new Date(new Date(localDayRange(toDate, timezone)[1].replace(" ", "T") + "Z").getTime() - 1000));
    const scope = hearingScope(req.clientOrganization);
    const conditions = ["h.organization_id = ?" + scope.sql, "h.hearing_datetime >= ?", "h.hearing_datetime <= ?"];
    const params = [req.clientOrganization.id, ...scope.values, from, to];
    const caseId = req.query.case_id ? idValue(req.query.case_id) : null;
    const assignedTo = req.query.assigned_to ? idValue(req.query.assigned_to) : null;
    if (req.query.case_id && !caseId) return res.status(400).json({ message: "Case filter is invalid." });
    if (req.query.assigned_to && !assignedTo) return res.status(400).json({ message: "Employee filter is invalid." });
    if (caseId) { conditions.push("h.case_id = ?"); params.push(caseId); }
    if (assignedTo) { conditions.push("h.assigned_to = ?"); params.push(assignedTo); }
    const status = textValue(req.query.status, 20).toUpperCase();
    if (status && status !== "ALL") {
      if (!["SCHEDULED", "COMPLETED", "ADJOURNED", "CANCELLED"].includes(status)) return res.status(400).json({ message: "Hearing status filter is invalid." });
      conditions.push("h.status = ?"); params.push(status);
    }
    const search = textValue(req.query.search, 120);
    if (search) {
      const like = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
      conditions.push("(h.title LIKE ? OR c.case_number LIKE ? OR c.case_title LIKE ? OR cl.client_name LIKE ? OR CONCAT(u.first_name, ' ', u.last_name) LIKE ?)");
      params.push(like, like, like, like, like);
    }
    const [rows] = await pool.query(
      `${hearingSelect} WHERE ${conditions.join(" AND ")} ORDER BY h.hearing_datetime ASC`, params,
    );
    return res.status(200).json({ data: rows, timezone });
  } catch (error) { return respond(error, res, "Load hearing calendar"); }
};

export const createHearing = async (req, res) => {
  const caseId = idValue(req.params.id);
  if (!caseId) return res.status(400).json({ message: "Case id is invalid." });
  const parsed = parseHearingInput(req.body);
  if (parsed.error) return res.status(400).json({ message: parsed.error });
  const organization = req.clientOrganization;
  let connection; let started = false;
  try {
    connection = await pool.getConnection(); await connection.beginTransaction(); started = true;
    const item = await getCase(connection, organization.id, caseId, organization.userId, true);
    if (!item) { await connection.rollback(); started = false; return res.status(404).json({ message: "Case not found." }); }
    if (!canManageCase(organization, item) || (organization.role === "member" && parsed.values.assigned_to !== Number(organization.userId))) { await connection.rollback(); started = false; return res.status(403).json({ message: "You do not have permission to schedule a hearing for this case." }); }
    if (["CLOSED", "ARCHIVED"].includes(item.status)) { await connection.rollback(); started = false; return res.status(409).json({ message: "Restore or reopen the case before scheduling a hearing." }); }
    if (!(await verifyAssignee(connection, organization.id, parsed.values.assigned_to))) { await connection.rollback(); started = false; return res.status(400).json({ message: "The assigned employee must be an active member of this organization." }); }
    const v = parsed.values;
    const [result] = await connection.query(
      `INSERT INTO hearings (organization_id, case_id, title, hearing_datetime, authority, hearing_mode,
        location, meeting_link, assigned_to, reminder_minutes, instructions, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [organization.id, caseId, v.title, v.hearing_datetime, v.authority, v.hearing_mode, v.location, v.meeting_link, v.assigned_to, v.reminder_minutes, v.instructions, organization.userId],
    );
    await writeReminder(connection, { organizationId: organization.id, hearingId: result.insertId, userId: v.assigned_to, hearingDate: v.hearing_datetime, reminderMinutes: v.reminder_minutes });
    await addHistory(connection, organization.id, result.insertId, "CREATED", null, v, "Hearing scheduled.", organization.userId);
    await connection.commit(); started = false;
    return res.status(201).json({ message: "Hearing scheduled.", data: await getHearing(organization.id, result.insertId) });
  } catch (error) { if (started) await connection.rollback(); return respond(error, res, "Schedule hearing"); }
  finally { connection?.release(); }
};

export const listCaseHearings = async (req, res) => {
  const caseId = idValue(req.params.id);
  if (!caseId) return res.status(400).json({ message: "Case id is invalid." });
  try {
    const item = await getCase(pool, req.clientOrganization.id, caseId, req.clientOrganization.userId);
    if (!item) return res.status(404).json({ message: "Case not found." });
    const scope = hearingScope(req.clientOrganization);
    const [rows] = await pool.query(`${hearingSelect} WHERE h.organization_id = ? AND h.case_id = ?${scope.sql} ORDER BY h.hearing_datetime DESC`, [req.clientOrganization.id, caseId, ...scope.values]);
    return res.status(200).json({ data: rows, timezone: await getTimezone(req.clientOrganization.id) });
  } catch (error) { return respond(error, res, "List case hearings"); }
};

export const getHearingDetails = async (req, res) => {
  const hearingId = idValue(req.params.id); if (!hearingId) return badId(res);
  try {
    const item = await getHearing(req.clientOrganization.id, hearingId);
    if (!item) return res.status(404).json({ message: "Hearing not found." });
    return res.status(200).json({ data: { ...item, can_manage: canManageHearing(req.clientOrganization, item) }, timezone: await getTimezone(req.clientOrganization.id) });
  } catch (error) { return respond(error, res, "Get hearing"); }
};

export const updateHearing = async (req, res) => {
  const hearingId = idValue(req.params.id); if (!hearingId) return badId(res);
  const parsed = parseHearingInput({ ...req.body, hearing_datetime: "2000-01-01T00:00:00Z" });
  if (parsed.error) return res.status(400).json({ message: parsed.error });
  const org = req.clientOrganization; let connection; let started = false;
  try {
    connection = await pool.getConnection(); await connection.beginTransaction(); started = true;
    const old = await getHearing(org.id, hearingId, connection);
    if (!old) { await connection.rollback(); started = false; return res.status(404).json({ message: "Hearing not found." }); }
    if (!canManageHearing(org, old)) { await connection.rollback(); started = false; return res.status(403).json({ message: "You do not have permission to update this hearing." }); }
    if (["COMPLETED", "CANCELLED"].includes(old.status)) { await connection.rollback(); started = false; return res.status(409).json({ message: "Completed or cancelled hearings cannot be edited." }); }
    const v = parsed.values;
    if (!allCaseRole(org.role) && v.assigned_to !== Number(org.userId)) { await connection.rollback(); return res.sendStatus(403); }
    if (!(await verifyAssignee(connection, org.id, v.assigned_to))) { await connection.rollback(); started = false; return res.status(400).json({ message: "The assigned employee must be an active member of this organization." }); }
    await connection.query(
      `UPDATE hearings SET title = ?, authority = ?, hearing_mode = ?, location = ?, meeting_link = ?,
        assigned_to = ?, reminder_minutes = ?, instructions = ? WHERE organization_id = ? AND id = ?`,
      [v.title, v.authority, v.hearing_mode, v.location, v.meeting_link, v.assigned_to, v.reminder_minutes, v.instructions, org.id, hearingId],
    );
    await connection.query("UPDATE hearing_reminders SET status = 'CANCELLED' WHERE organization_id = ? AND hearing_id = ? AND status IN ('PENDING','FAILED')", [org.id, hearingId]);
    await writeReminder(connection, { organizationId: org.id, hearingId, userId: v.assigned_to, hearingDate: old.hearing_datetime.slice(0, 19).replace("T", " "), reminderMinutes: v.reminder_minutes });
    await addHistory(connection, org.id, hearingId, "UPDATED", old, v, textValue(req.body?.remarks) || "Hearing details updated.", org.userId);
    await connection.commit(); started = false;
    return res.status(200).json({ message: "Hearing updated.", data: await getHearing(org.id, hearingId) });
  } catch (error) { if (started) await connection.rollback(); return respond(error, res, "Update hearing"); }
  finally { connection?.release(); }
};

export const rescheduleHearing = async (req, res) => {
  const hearingId = idValue(req.params.id); if (!hearingId) return badId(res);
  const newDate = sqlUtc(req.body?.hearing_datetime); const reason = textValue(req.body?.reason);
  if (!newDate) return res.status(400).json({ message: "Enter the revised hearing date and time." });
  if (!reason) return res.status(400).json({ message: "Enter a reason for rescheduling." });
  const org = req.clientOrganization; let connection; let started = false;
  try {
    connection = await pool.getConnection(); await connection.beginTransaction(); started = true;
    const old = await getHearing(org.id, hearingId, connection);
    if (!old) { await connection.rollback(); started = false; return res.status(404).json({ message: "Hearing not found." }); }
    if (!canManageHearing(org, old)) { await connection.rollback(); started = false; return res.status(403).json({ message: "You do not have permission to reschedule this hearing." }); }
    if (old.status !== "SCHEDULED") { await connection.rollback(); started = false; return res.status(409).json({ message: "Only scheduled hearings can be rescheduled." }); }
    await connection.query("UPDATE hearings SET hearing_datetime = ? WHERE organization_id = ? AND id = ?", [newDate, org.id, hearingId]);
    await connection.query("UPDATE hearing_reminders SET status = 'CANCELLED' WHERE organization_id = ? AND hearing_id = ? AND status IN ('PENDING','FAILED')", [org.id, hearingId]);
    await writeReminder(connection, { organizationId: org.id, hearingId, userId: old.assigned_to, hearingDate: newDate, reminderMinutes: old.reminder_minutes });
    await addHistory(connection, org.id, hearingId, "RESCHEDULED", { hearing_datetime: old.hearing_datetime }, { hearing_datetime: newDate }, reason, org.userId);
    await connection.commit(); started = false;
    return res.status(200).json({ message: "Hearing rescheduled. The original date is preserved in history.", data: await getHearing(org.id, hearingId) });
  } catch (error) { if (started) await connection.rollback(); return respond(error, res, "Reschedule hearing"); }
  finally { connection?.release(); }
};

const transitionHearing = async (req, res, action, status) => {
  const hearingId = idValue(req.params.id); if (!hearingId) return badId(res);
  const org = req.clientOrganization; const remarks = textValue(req.body?.remarks) || textValue(req.body?.reason);
  let connection; let started = false;
  try {
    connection = await pool.getConnection(); await connection.beginTransaction(); started = true;
    const old = await getHearing(org.id, hearingId, connection);
    if (!old) { await connection.rollback(); started = false; return res.status(404).json({ message: "Hearing not found." }); }
    if (!canManageHearing(org, old)) { await connection.rollback(); started = false; return res.status(403).json({ message: "You do not have permission to update this hearing." }); }
    if (old.status !== "SCHEDULED" && old.status !== "ADJOURNED") { await connection.rollback(); started = false; return res.status(409).json({ message: "This hearing can no longer be changed." }); }
    let update = { status };
    let nextHearingId = null;
    if (status === "COMPLETED") {
      const outcome = textValue(req.body?.outcome);
      if (!outcome) { await connection.rollback(); started = false; return res.status(400).json({ message: "Enter the hearing outcome before completing it." }); }
      update = {
        status, outcome, remarks: textValue(req.body?.remarks) || null,
        additional_information: textValue(req.body?.additional_information) || null,
        required_documents: textValue(req.body?.required_documents) || null,
        submission_deadline: req.body?.submission_deadline ? sqlUtc(req.body.submission_deadline) : null,
        completed_at: new Date().toISOString().slice(0, 19).replace("T", " "),
      };
      if (req.body?.submission_deadline && !update.submission_deadline) { await connection.rollback(); started = false; return res.status(400).json({ message: "Enter a valid submission deadline." }); }
    } else if (!remarks) { await connection.rollback(); started = false; return res.status(400).json({ message: "Enter a reason for this hearing update." }); }
    const setSql = Object.keys(update).map((key) => `${key} = ?`).join(", ");
    await connection.query(`UPDATE hearings SET ${setSql} WHERE organization_id = ? AND id = ?`, [...Object.values(update), org.id, hearingId]);
    if (status !== "SCHEDULED") await connection.query("UPDATE hearing_reminders SET status = 'CANCELLED' WHERE organization_id = ? AND hearing_id = ? AND status IN ('PENDING','FAILED')", [org.id, hearingId]);
    if (status === "COMPLETED" || status === "ADJOURNED") {
      const nextDate = sqlUtc(req.body?.next_hearing_datetime);
      if (req.body?.next_hearing_datetime && !nextDate) { await connection.rollback(); started = false; return res.status(400).json({ message: "Enter a valid next hearing date and time." }); }
      if (nextDate) {
        const [nextResult] = await connection.query(
          `INSERT INTO hearings (organization_id, case_id, title, hearing_datetime, authority, hearing_mode,
            location, meeting_link, assigned_to, reminder_minutes, instructions, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [org.id, old.case_id, textValue(req.body?.next_hearing_title, 200) || "Follow-up hearing", nextDate,
            old.authority, old.hearing_mode, old.location, old.meeting_link, old.assigned_to, old.reminder_minutes,
            old.instructions, org.userId],
        );
        nextHearingId = nextResult.insertId;
        await writeReminder(connection, { organizationId: org.id, hearingId: nextHearingId, userId: old.assigned_to, hearingDate: nextDate, reminderMinutes: old.reminder_minutes });
        await addHistory(connection, org.id, nextHearingId, "CREATED", null, { hearing_datetime: nextDate, title: textValue(req.body?.next_hearing_title, 200) || "Follow-up hearing" }, `Follow-up created from hearing ${hearingId}.`, org.userId);
      }
    }
    await addHistory(connection, org.id, hearingId, action, { status: old.status }, { ...update, ...(nextHearingId ? { next_hearing_id: nextHearingId } : {}) }, remarks, org.userId);
    await connection.commit(); started = false;
    return res.status(200).json({ message: `Hearing marked ${status.toLowerCase()}.`, data: await getHearing(org.id, hearingId), next_hearing: nextHearingId ? await getHearing(org.id, nextHearingId) : null });
  } catch (error) { if (started) await connection.rollback(); return respond(error, res, `Mark hearing ${status.toLowerCase()}`); }
  finally { connection?.release(); }
};

export const completeHearing = (req, res) => transitionHearing(req, res, "COMPLETED", "COMPLETED");
export const adjournHearing = (req, res) => transitionHearing(req, res, "ADJOURNED", "ADJOURNED");
export const cancelHearing = (req, res) => transitionHearing(req, res, "CANCELLED", "CANCELLED");

export const getHearingHistory = async (req, res) => {
  const hearingId = idValue(req.params.id); if (!hearingId) return badId(res);
  try {
    if (!(await getHearing(req.clientOrganization.id, hearingId))) return res.status(404).json({ message: "Hearing not found." });
    const [rows] = await pool.query(
      `SELECT hh.id, hh.action, hh.old_values, hh.new_values, hh.remarks, ${asIsoUtc("hh.changed_at")} AS changed_at,
        u.first_name, u.last_name FROM hearing_history hh JOIN \`user\` u ON u.id = hh.changed_by
       WHERE hh.organization_id = ? AND hh.hearing_id = ? ORDER BY hh.changed_at DESC, hh.id DESC`,
      [req.clientOrganization.id, hearingId],
    );
    return res.status(200).json({ data: rows });
  } catch (error) { return respond(error, res, "List hearing history"); }
};

export const processDueHearingReminders = async () => {
  let connection;
  try {
    connection = await pool.getConnection(); await connection.beginTransaction();
    const [rows] = await connection.query(
      `SELECT r.id, r.organization_id, r.hearing_id, r.user_id, r.attempt_count, COALESCE(os.timezone, 'Asia/Kolkata') AS timezone,
              u.email, u.first_name, h.title, h.hearing_datetime, h.instructions, c.case_number, c.case_title
       FROM hearing_reminders r JOIN \`user\` u ON u.id = r.user_id
       JOIN hearings h ON h.organization_id = r.organization_id AND h.id = r.hearing_id AND h.assigned_to = r.user_id
       JOIN organization_member m ON m.organization_id = r.organization_id AND m.user_id = r.user_id AND m.status = 'active'
       JOIN cases c ON c.organization_id = h.organization_id AND c.id = h.case_id
       LEFT JOIN organization_settings os ON os.organization_id = r.organization_id
       WHERE (r.status = 'PENDING' OR (r.status = 'PROCESSING' AND r.updated_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 5 MINUTE)))
         AND r.remind_at <= UTC_TIMESTAMP() AND h.status = 'SCHEDULED'
       ORDER BY r.remind_at LIMIT 25 FOR UPDATE SKIP LOCKED`,
    );
    for (const row of rows) await connection.query("UPDATE hearing_reminders SET status = 'PROCESSING', attempt_count = attempt_count + 1 WHERE id = ?", [row.id]);
    await connection.commit();
    connection.release(); connection = null;
    for (const row of rows) {
      try {
        const when = new Date(`${String(row.hearing_datetime).replace(" ", "T")}Z`).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: row.timezone || "Asia/Kolkata" });
        await transporter.sendMail({
          from: process.env.EMAIL_USER,
          to: row.email,
          subject: `Hearing reminder: ${row.case_number}`,
          text: `Hello ${row.first_name || "there"},\n\nYour hearing “${row.title}” for ${row.case_number} · ${row.case_title} is scheduled for ${when} (${row.timezone || "Asia/Kolkata"}).\n\nPreparation instructions: ${row.instructions || "No instructions provided."}\n\nFirmora`,
        });
        await pool.query("UPDATE hearing_reminders SET status = 'SENT', sent_at = UTC_TIMESTAMP(), last_error = NULL WHERE id = ? AND status = 'PROCESSING'", [row.id]);
      } catch (error) {
        const nextStatus = Number(row.attempt_count) + 1 >= 3 ? "FAILED" : "PENDING";
        await pool.query("UPDATE hearing_reminders SET status = ?, last_error = ? WHERE id = ? AND status = 'PROCESSING'", [nextStatus, textValue(error.message, 1000), row.id]);
        console.error("Send hearing reminder failed:", error.message);
      }
    }
  } catch (error) {
    if (connection) { try { await connection.rollback(); } catch { /* no-op */ } }
    console.error("Process hearing reminders failed:", error.message);
  } finally { connection?.release(); }
};
