import { enqueueNotification } from "./notificationEvents.js";
export class CaseAssignmentError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const ensureActiveMember = async (connection, organizationId, userId) => {
  const [members] = await connection.query(
    `SELECT user_id FROM organization_member
     WHERE organization_id = ? AND user_id = ? AND status = 'active'
     LIMIT 1 FOR UPDATE`,
    [organizationId, userId],
  );
  if (!members.length) throw new CaseAssignmentError(400, "Every assigned employee must be an active member of this organization.");
};

const logAssignmentHistory = async (connection, {
  organizationId,
  caseId,
  userId,
  action,
  oldRole = null,
  newRole = null,
  changedBy,
}) => {
  await connection.query(
    `INSERT INTO case_assignment_history
     (organization_id, case_id, user_id, action, old_role, new_role, changed_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [organizationId, caseId, userId, action, oldRole, newRole, changedBy],
  );
  if(action==="ASSIGNED" || action==="ROLE_CHANGED" && newRole==="PRIMARY") {
    await enqueueNotification(connection,{orgId:organizationId,type:"CASE_ASSIGNED",entityId:caseId,caseId,actorId:changedBy,recipientId:userId});
  }
};

const findActiveAssignment = async (connection, organizationId, caseId, userId) => {
  const [rows] = await connection.query(
    `SELECT id, assignment_role FROM case_assignments
     WHERE organization_id = ? AND case_id = ? AND user_id = ? AND is_active = 1
     LIMIT 1 FOR UPDATE`,
    [organizationId, caseId, userId],
  );
  return rows[0] || null;
};

export const setPrimaryAssignment = async (connection, {
  organizationId,
  caseId,
  userId,
  changedBy,
}) => {
  await ensureActiveMember(connection, organizationId, userId);
  const [primaryRows] = await connection.query(
    `SELECT id, user_id FROM case_assignments
     WHERE organization_id = ? AND case_id = ? AND assignment_role = 'PRIMARY' AND is_active = 1
     LIMIT 1 FOR UPDATE`,
    [organizationId, caseId],
  );
  const currentPrimary = primaryRows[0] || null;
  if (String(currentPrimary?.user_id) === String(userId)) return currentPrimary.id;

  if (currentPrimary) {
    await connection.query(
      "UPDATE case_assignments SET assignment_role = 'SUPPORTING' WHERE id = ? AND organization_id = ?",
      [currentPrimary.id, organizationId],
    );
    await logAssignmentHistory(connection, {
      organizationId, caseId, userId: currentPrimary.user_id, action: "ROLE_CHANGED",
      oldRole: "PRIMARY", newRole: "SUPPORTING", changedBy,
    });
  }

  const existing = await findActiveAssignment(connection, organizationId, caseId, userId);
  if (existing) {
    await connection.query(
      "UPDATE case_assignments SET assignment_role = 'PRIMARY' WHERE id = ? AND organization_id = ?",
      [existing.id, organizationId],
    );
    await logAssignmentHistory(connection, {
      organizationId, caseId, userId, action: "ROLE_CHANGED",
      oldRole: existing.assignment_role, newRole: "PRIMARY", changedBy,
    });
  } else {
    const [result] = await connection.query(
      `INSERT INTO case_assignments
       (organization_id, case_id, user_id, assignment_role, assigned_by)
       VALUES (?, ?, ?, 'PRIMARY', ?)`,
      [organizationId, caseId, userId, changedBy],
    );
    await logAssignmentHistory(connection, {
      organizationId, caseId, userId, action: "ASSIGNED", newRole: "PRIMARY", changedBy,
    });
    await connection.query(
      "UPDATE cases SET assigned_to_user_id = ?, updated_at = CURRENT_TIMESTAMP WHERE organization_id = ? AND id = ?",
      [userId, organizationId, caseId],
    );
    return result.insertId;
  }

  await connection.query(
    "UPDATE cases SET assigned_to_user_id = ?, updated_at = CURRENT_TIMESTAMP WHERE organization_id = ? AND id = ?",
    [userId, organizationId, caseId],
  );
  return existing.id;
};

export const addSupportingAssignment = async (connection, {
  organizationId,
  caseId,
  userId,
  changedBy,
}) => {
  await ensureActiveMember(connection, organizationId, userId);
  const existing = await findActiveAssignment(connection, organizationId, caseId, userId);
  if (existing) throw new CaseAssignmentError(409, "This employee is already assigned to the case.");
  const [result] = await connection.query(
    `INSERT INTO case_assignments
     (organization_id, case_id, user_id, assignment_role, assigned_by)
     VALUES (?, ?, ?, 'SUPPORTING', ?)`,
    [organizationId, caseId, userId, changedBy],
  );
  await logAssignmentHistory(connection, {
    organizationId, caseId, userId, action: "ASSIGNED", newRole: "SUPPORTING", changedBy,
  });
  return result.insertId;
};

export const createInitialCaseAssignments = async (connection, {
  organizationId,
  caseId,
  primaryUserId,
  supportingUserIds,
  assignedBy,
}) => {
  await setPrimaryAssignment(connection, {
    organizationId, caseId, userId: primaryUserId, changedBy: assignedBy,
  });
  for (const userId of supportingUserIds) {
    await addSupportingAssignment(connection, {
      organizationId, caseId, userId, changedBy: assignedBy,
    });
  }
};

export const syncSupportingAssignments = async (connection, {
  organizationId,
  caseId,
  primaryUserId,
  supportingUserIds,
  changedBy,
}) => {
  const desired = new Set(supportingUserIds.map(String));
  for (const userId of supportingUserIds) {
    await ensureActiveMember(connection, organizationId, userId);
  }
  const [current] = await connection.query(
    `SELECT id, user_id, assignment_role FROM case_assignments
     WHERE organization_id = ? AND case_id = ? AND is_active = 1
     FOR UPDATE`,
    [organizationId, caseId],
  );
  for (const assignment of current) {
    if (assignment.assignment_role === "SUPPORTING" && !desired.has(String(assignment.user_id))) {
      await connection.query(
        `UPDATE case_assignments SET is_active = 0, removed_at = CURRENT_TIMESTAMP
         WHERE id = ? AND organization_id = ?`,
        [assignment.id, organizationId],
      );
      await logAssignmentHistory(connection, {
        organizationId, caseId, userId: assignment.user_id, action: "REMOVED",
        oldRole: "SUPPORTING", changedBy,
      });
    }
  }
  for (const userId of supportingUserIds) {
    if (String(userId) === String(primaryUserId)) continue;
    const active = current.find((assignment) => String(assignment.user_id) === String(userId) && assignment.assignment_role === "SUPPORTING");
    if (!active) {
      await addSupportingAssignment(connection, { organizationId, caseId, userId, changedBy });
    }
  }
};

export const changeAssignmentRole = async (connection, {
  organizationId,
  caseId,
  assignmentId,
  role,
  changedBy,
}) => {
  const [rows] = await connection.query(
    `SELECT id, user_id, assignment_role FROM case_assignments
     WHERE id = ? AND organization_id = ? AND case_id = ? AND is_active = 1
     LIMIT 1 FOR UPDATE`,
    [assignmentId, organizationId, caseId],
  );
  const assignment = rows[0];
  if (!assignment) throw new CaseAssignmentError(404, "Active case assignment not found.");
  if (assignment.assignment_role === role) return;
  if (role === "PRIMARY") {
    await setPrimaryAssignment(connection, {
      organizationId, caseId, userId: assignment.user_id, changedBy,
    });
    return;
  }
  const [primaryRows] = await connection.query(
    `SELECT id FROM case_assignments
     WHERE organization_id = ? AND case_id = ? AND assignment_role = 'PRIMARY' AND is_active = 1
     LIMIT 1 FOR UPDATE`,
    [organizationId, caseId],
  );
  if (String(primaryRows[0]?.id) === String(assignment.id)) {
    throw new CaseAssignmentError(409, "Assign another employee as primary before changing this role.");
  }
  await connection.query(
    "UPDATE case_assignments SET assignment_role = 'SUPPORTING' WHERE id = ? AND organization_id = ?",
    [assignment.id, organizationId],
  );
  await logAssignmentHistory(connection, {
    organizationId, caseId, userId: assignment.user_id, action: "ROLE_CHANGED",
    oldRole: assignment.assignment_role, newRole: "SUPPORTING", changedBy,
  });
};

export const removeCaseAssignment = async (connection, {
  organizationId,
  caseId,
  assignmentId,
  changedBy,
}) => {
  const [rows] = await connection.query(
    `SELECT id, user_id, assignment_role FROM case_assignments
     WHERE id = ? AND organization_id = ? AND case_id = ? AND is_active = 1
     LIMIT 1 FOR UPDATE`,
    [assignmentId, organizationId, caseId],
  );
  const assignment = rows[0];
  if (!assignment) throw new CaseAssignmentError(404, "Active case assignment not found.");
  if (assignment.assignment_role === "PRIMARY") {
    throw new CaseAssignmentError(409, "Assign another employee as primary before removing this employee.");
  }
  await connection.query(
    `UPDATE case_assignments SET is_active = 0, removed_at = CURRENT_TIMESTAMP
     WHERE id = ? AND organization_id = ?`,
    [assignment.id, organizationId],
  );
  await logAssignmentHistory(connection, {
    organizationId, caseId, userId: assignment.user_id, action: "REMOVED",
    oldRole: assignment.assignment_role, changedBy,
  });
};
