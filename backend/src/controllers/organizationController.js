import { delegable, permissionsFor } from "../middleware/workspaceAccess.js";
import pool from "../config/db.js";
import transporter from "../config/email.js";
import { generateVerificationToken, hashVerificationToken } from "../utils/token.js";

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const APP_URL = (process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/$/, "");

const escapeHtml = (value) => value.replace(/[&<>"']/g, (character) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
})[character]);

const parseId = (value) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

const getMembership = async (organizationId, userId) => {
  const [rows] = await pool.query(
    `SELECT role FROM organization_member
     WHERE organization_id = ? AND user_id = ? AND status = 'active' LIMIT 1`,
    [organizationId, userId],
  );
  return rows[0] || null;
};

export const getOnboarding = async (req, res) => {
  const [[user]] = await pool.query(
    "SELECT email, first_name, onboarded_at FROM user WHERE id = ? AND email_verified = 1",
    [req.loggedInUser.id],
  );
  if (!user) return res.status(403).json({ message: "Verify your email to continue." });
  const [invitations] = await pool.query(
    `SELECT m.id, m.role, o.name, CONCAT_WS(' ', u.first_name, u.last_name) AS inviter,
            SHA2(m.invitation_token_hash, 256) AS revision
     FROM organization_member m JOIN organization o ON o.id = m.organization_id
     JOIN user u ON u.id = m.added_by_user_id
     WHERE m.invite_email = ? AND CAST(LOWER(m.invite_email) AS BINARY) = CAST(LOWER(?) AS BINARY)
       AND m.status = 'pending' AND m.invitation_expires_at > ?
       AND m.invitation_token_hash IS NOT NULL AND o.is_personal = 0
     ORDER BY m.created_at DESC`,
    [user.email, user.email, new Date()],
  );
  res.json({ data: { required: !user.onboarded_at, email: user.email, firstName: user.first_name, invitations } });
};

export const createOrganization = async (req, res) => {
  const onboarding = req.route.path === "/onboarding";
  const personal = onboarding && req.body?.mode === "personal";
  if (onboarding && !["personal", "organization"].includes(req.body?.mode)) {
    return res.status(400).json({ message: "Choose a workspace type." });
  }
  const name = personal ? "Personal workspace" : typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!name || name.length > 150) {
    return res.status(400).json({ message: "Organization name is required (up to 150 characters)." });
  }

  const connection = await pool.getConnection();
  let transactionStarted = false;
  try {
    await connection.beginTransaction();
    transactionStarted = true;
    const [owners] = await connection.query(
      "SELECT LOWER(email) AS email, onboarded_at FROM user WHERE id = ? AND email_verified = 1 FOR UPDATE",
      [req.loggedInUser.id],
    );
    if (!owners.length || (onboarding && owners[0].onboarded_at)) {
      await connection.rollback();
      return res.status(owners.length ? 409 : 403).json({
        message: owners.length ? "Setup already completed. Refresh to continue." : "Verify your email to continue.",
      });
    }
    const [organizationResult] = await connection.query(
      "INSERT INTO organization (name, created_by_user_id, is_personal) VALUES (?, ?, ?)",
      [name, req.loggedInUser.id, personal],
    );
    await connection.query(
      `INSERT INTO organization_member (organization_id, user_id, invite_email, role, added_by_user_id)
       VALUES (?, ?, ?, 'owner', ?)`,
      [organizationResult.insertId, req.loggedInUser.id, owners[0].email, req.loggedInUser.id],
    );
    const [createdOrganizations] = await connection.query(
      "SELECT created_at FROM organization WHERE id = ? LIMIT 1",
      [organizationResult.insertId],
    );
    await connection.query("UPDATE user SET onboarded_at = UTC_TIMESTAMP() WHERE id = ? AND onboarded_at IS NULL", [req.loggedInUser.id]);
    await connection.commit();
    transactionStarted = false;

    return res.status(201).json({
      message: "Organization created.",
      data: {
        id: organizationResult.insertId,
        name,
        role: "owner",
        created_at: createdOrganizations[0]?.created_at || new Date(),
      },
    });
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch {
        console.error("Could not roll back organization creation");
      }
    }
    console.error("Create organization failed:", error.message);
    return res.status(500).json({ message: "Unable to create the organization right now." });
  } finally {
    connection.release();
  }
};

export const listOrganizations = async (req, res) => {
  try {
    const [organizations] = await pool.query(
      `SELECT o.id, o.name, o.created_at, o.is_personal, om.role, om.permissions
       FROM organization o
       JOIN organization_member om ON om.organization_id = o.id
       WHERE om.user_id = ? AND om.status = 'active'
       ORDER BY o.name ASC`,
      [req.loggedInUser.id],
    );
    return res.status(200).json({ data: organizations.map(org => ({ ...org, permissions: permissionsFor(org) })) });
  } catch (error) {
    console.error("List organizations failed:", error.message);
    return res.status(500).json({ message: "Unable to load organizations right now." });
  }
};

export const listOrganizationMembers = async (req, res) => {
  const organizationId = parseId(req.params.organizationId);
  if (!organizationId) return res.status(400).json({ message: "Invalid organization id." });

  try {
    const membership = await getMembership(organizationId, req.loggedInUser.id);
    if (!membership) return res.status(403).json({ message: "You are not a member of this organization." });

    const [members] = await pool.query(
      `SELECT om.id AS membership_id, u.id,
              COALESCE(u.first_name, om.invite_first_name) AS first_name,
              COALESCE(u.last_name, om.invite_last_name) AS last_name,
              COALESCE(u.email, om.invite_email) AS email,
              om.role, IF(? = 'owner', om.permissions, NULL) AS grants_json, om.status, om.created_at AS joined_at,
              om.invitation_expires_at
       FROM organization_member om
       LEFT JOIN user u ON u.id = om.user_id
       WHERE om.organization_id = ?
         AND (om.status = 'active' OR (om.status = 'pending' AND ? IN ('owner', 'admin')))
         AND (? <> 'member' OR om.user_id = ? OR EXISTS (
           SELECT 1 FROM case_assignments mine JOIN case_assignments peer
             ON peer.organization_id=mine.organization_id AND peer.case_id=mine.case_id
           WHERE mine.organization_id=om.organization_id AND mine.user_id=? AND peer.user_id=om.user_id
             AND mine.is_active=1 AND peer.is_active=1))
       ORDER BY FIELD(om.status, 'active', 'pending'),
                FIELD(om.role, 'owner', 'admin', 'member'), u.first_name, u.last_name`,
      [membership.role, organizationId, membership.role, membership.role, req.loggedInUser.id, req.loggedInUser.id],
    );
    const membersWithInvitationState = members.map((member) => ({
      ...member,
      status: member.status === "pending" &&
        new Date(member.invitation_expires_at).getTime() <= Date.now()
        ? "expired"
        : member.status,
      can_remove: String(member.id) !== String(req.loggedInUser.id) &&
        member.role !== "owner" &&
        (membership.role === "owner" || (membership.role === "admin" && member.role === "member")),
      can_change_role: membership.role === "owner" &&
        member.role !== "owner" && member.status === "active",
    }));
    return res.status(200).json({
      data: membersWithInvitationState,
      currentUserId: req.loggedInUser.id,
    });
  } catch (error) {
    console.error("List organization members failed:", error.message);
    return res.status(500).json({ message: "Unable to load organization members right now." });
  }
};

export const createOrganizationInvitation = async (req, res) => {
  const organizationId = parseId(req.params.organizationId);
  if (!organizationId) return res.status(400).json({ message: "Invalid organization id." });

  const firstName = typeof req.body?.first_name === "string" ? req.body.first_name.trim() : "";
  const lastName = typeof req.body?.last_name === "string" ? req.body.last_name.trim() : "";
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const role = req.body?.role === undefined ? "member" : req.body.role;
  if (!firstName || firstName.length > 100) {
    return res.status(400).json({ message: "Enter a first name (up to 100 characters)." });
  }
  if (!lastName || lastName.length > 100) {
    return res.status(400).json({ message: "Enter a last name (up to 100 characters)." });
  }
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ message: "Enter a valid email address." });
  }
  if (!new Set(["admin", "member"]).has(role)) {
    return res.status(400).json({ message: "Role must be admin or member." });
  }

  try {
    const requesterMembership = await getMembership(organizationId, req.loggedInUser.id);
    if (!requesterMembership || !["owner", "admin"].includes(requesterMembership.role)) {
      return res.status(403).json({ message: "Only organization owners and admins can add members." });
    }
    if (role === "admin" && requesterMembership.role !== "owner") {
      return res.status(403).json({ message: "Only the organization owner can add an admin." });
    }

    const [organizations] = await pool.query(
      "SELECT name FROM organization WHERE id = ? AND is_personal = 0 LIMIT 1",
      [organizationId],
    );
    if (!organizations.length) return res.status(404).json({ message: "Organization not found." });

    const [existingRows] = await pool.query(
      `SELECT id, role, status, invitation_expires_at
       FROM organization_member
       WHERE organization_id = ? AND invite_email = ?
       LIMIT 1`,
      [organizationId, email],
    );
    const existing = existingRows[0];
    if (existing?.role === "admin" && existing.status === "pending" && requesterMembership.role !== "owner") {
      return res.status(403).json({ message: "Only owners can change an admin invitation." });
    }
    if (existing?.status === "active") {
      return res.status(409).json({ message: "This person is already a member of the organization." });
    }
    const rawToken = generateVerificationToken();
    const tokenHash = hashVerificationToken(rawToken);
    const expiresAt = new Date(Date.now() + INVITATION_TTL_MS);
    let invitationId;

    if (existing) {
      await pool.query(
        `UPDATE organization_member
         SET invite_first_name = ?, invite_last_name = ?,
             role = ?, permissions = NULL, status = 'pending', added_by_user_id = ?,
             invitation_token_hash = ?, invitation_expires_at = ?, accepted_at = NULL,
             user_id = NULL
         WHERE id = ?`,
        [firstName, lastName, role, req.loggedInUser.id, tokenHash, expiresAt, existing.id],
      );
      invitationId = existing.id;
    } else {
      const [result] = await pool.query(
        `INSERT INTO organization_member
           (organization_id, user_id, invite_email, invite_first_name, invite_last_name,
            role, status, added_by_user_id,
            invitation_token_hash, invitation_expires_at)
         VALUES (?, NULL, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
        [organizationId, email, firstName, lastName, role, req.loggedInUser.id, tokenHash, expiresAt],
      );
      invitationId = result.insertId;
    }

    const invitationUrl = `${APP_URL}/accept-invitation?token=${encodeURIComponent(rawToken)}`;
    const organizationName = escapeHtml(organizations[0].name);
    const safeFirstName = escapeHtml(firstName);
    const safeLastName = escapeHtml(lastName);
    const safeEmail = escapeHtml(email);
    try {
      await transporter.sendMail({
        from: `"Firmora" <${process.env.EMAIL_USER}>`,
        to: email,
        subject: `Invitation to join ${organizations[0].name}`,
        html: `
          <h2>You're invited to join ${organizationName}</h2>
          <p>Hello ${safeFirstName} ${safeLastName},</p>
          <p>You were invited to join <strong>${organizationName}</strong> as a ${role}. The invitation is addressed to ${safeEmail}.</p>
          <p><a href="${invitationUrl}">Review and accept invitation</a></p>
          <p>This invitation expires in 7 days. If you weren't expecting it, you can ignore this email.</p>
        `,
      });
    } catch (emailError) {
      await pool.query(
        `UPDATE organization_member
         SET status = 'revoked', permissions = NULL, invitation_token_hash = NULL, invitation_expires_at = NULL
         WHERE id = ? AND invitation_token_hash = ?`,
        [invitationId, tokenHash],
      );
      console.error("Send organization invitation failed:", emailError.message);
      return res.status(502).json({ message: "The invitation email could not be sent. Please try again." });
    }

    return res.status(existing ? 200 : 201).json({
      message: existing ? `Invitation resent to ${email}.` : `Invitation sent to ${email}.`,
    });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "An invitation or membership already exists for this email." });
    }
    console.error("Create organization invitation failed:", error.message);
    return res.status(500).json({ message: "Unable to send this invitation right now." });
  }
};

export const updateOrganizationMemberRole = async (req, res) => {
  const organizationId = parseId(req.params.organizationId);
  const membershipId = parseId(req.params.membershipId);
  const role = req.body?.role;
  if (!organizationId || !membershipId) {
    return res.status(400).json({ message: "Invalid organization or membership id." });
  }
  if (!new Set(["admin", "member"]).has(role)) {
    return res.status(400).json({ message: "Role must be admin or member." });
  }

  let connection;
  let transactionStarted = false;
  try {
    const requesterMembership = await getMembership(organizationId, req.loggedInUser.id);
    if (requesterMembership?.role !== "owner") {
      return res.status(403).json({ message: "Only owners can change roles." });
    }
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const [targets] = await connection.query(
      `SELECT user_id, role FROM organization_member
       WHERE id = ? AND organization_id = ? AND status = 'active'
       LIMIT 1 FOR UPDATE`,
      [membershipId, organizationId],
    );
    const target = targets[0];
    if (!target || target.role === "owner") {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ message: "Active non-owner member not found." });
    }
    if (target.role === role) {
      await connection.rollback();
      return res.status(409).json({ message: "This role is already assigned." });
    }
    await connection.query(
      "UPDATE organization_member SET role = ?, permissions = NULL WHERE id = ? AND organization_id = ?",
      [role, membershipId, organizationId],
    );
    await connection.commit();
    transactionStarted = false;
    return res.status(200).json({ message: "Member role updated.", data: { membership_id: membershipId, role } });
  } catch (error) {
    if (transactionStarted) {
      try { await connection.rollback(); } catch { console.error("Could not roll back member role update"); }
    }
    console.error("Update organization member role failed:", error.message);
    return res.status(500).json({ message: "Unable to update this member's role right now." });
  } finally {
    connection?.release();
  }
};

export const removeOrganizationMember = async (req, res) => {
  const organizationId = parseId(req.params.organizationId);
  const membershipId = parseId(req.params.membershipId);
  if (!organizationId || !membershipId) {
    return res.status(400).json({ message: "Invalid organization or membership id." });
  }

  try {
    const requesterMembership = await getMembership(organizationId, req.loggedInUser.id);
    if (!requesterMembership || !["owner", "admin"].includes(requesterMembership.role)) {
      return res.status(403).json({ message: "Only organization owners and admins can remove members." });
    }

    const connection = await pool.getConnection();
    let transactionStarted = false;
    try {
      await connection.beginTransaction();
      transactionStarted = true;
      const [rows] = await connection.query(
        `SELECT id, user_id, role, status
         FROM organization_member
         WHERE id = ? AND organization_id = ? AND status IN ('active', 'pending')
         LIMIT 1 FOR UPDATE`,
        [membershipId, organizationId],
      );
      const target = rows[0];
      if (!target) {
        await connection.rollback();
        transactionStarted = false;
        return res.status(404).json({ message: "Active member or pending invitation not found." });
      }
      if (target.role === "owner") {
        await connection.rollback();
        transactionStarted = false;
        return res.status(403).json({ message: "The organization owner cannot be removed." });
      }
      if (String(target.user_id) === String(req.loggedInUser.id)) {
        await connection.rollback();
        transactionStarted = false;
        return res.status(409).json({ message: "You cannot remove your own organization access." });
      }
      if (requesterMembership.role === "admin" && target.role !== "member") {
        await connection.rollback();
        transactionStarted = false;
        return res.status(403).json({ message: "Admins can remove members, but not other admins." });
      }

      await connection.query(
        `UPDATE organization_member
         SET status = 'revoked', permissions = NULL, invitation_token_hash = NULL, invitation_expires_at = NULL
         WHERE id = ?`,
        [membershipId],
      );
      await connection.commit();
      transactionStarted = false;
      return res.status(200).json({
        message: target.status === "pending" ? "Invitation revoked." : "Member removed from the organization.",
      });
    } catch (error) {
      if (transactionStarted) {
        try {
          await connection.rollback();
        } catch {
          console.error("Could not roll back organization member removal");
        }
      }
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error("Remove organization member failed:", error.message);
    return res.status(500).json({ message: "Unable to remove this member right now." });
  }
};

export const getOrganizationInvitation = async (req, res) => {
  const { token } = req.params;
  if (!/^[a-f0-9]{64}$/i.test(token)) {
    return res.status(404).json({ message: "This invitation is invalid or has expired." });
  }

  try {
    const [rows] = await pool.query(
      `SELECT om.invite_email, om.role, om.invitation_expires_at,
              o.name AS organization_name,
              COALESCE(NULLIF(TRIM(CONCAT_WS(' ', inviter.first_name, inviter.last_name)), ''), 'A team member') AS inviter_name
       FROM organization_member om
       JOIN organization o ON o.id = om.organization_id
       LEFT JOIN \`user\` inviter ON inviter.id = om.added_by_user_id
       WHERE om.invitation_token_hash = ? AND om.status = 'pending'
       LIMIT 1`,
      [hashVerificationToken(token)],
    );
    const invitation = rows[0];
    if (!invitation || new Date(invitation.invitation_expires_at).getTime() <= Date.now()) {
      return res.status(404).json({ message: "This invitation is invalid or has expired." });
    }
    return res.status(200).json({
      data: {
        email: invitation.invite_email,
        role: invitation.role,
        organizationName: invitation.organization_name,
        inviterName: invitation.inviter_name,
        expiresAt: invitation.invitation_expires_at,
      },
    });
  } catch (error) {
    console.error("Read organization invitation failed:", error.message);
    return res.status(500).json({ message: "Unable to load this invitation right now." });
  }
};

export const acceptOrganizationInvitation = async (req, res) => {
  const { token } = req.params;
  const pendingId = parseId(req.params.invitationId);
  const revision = req.body?.revision;
  if (pendingId ? !/^[a-f0-9]{64}$/i.test(revision) : !/^[a-f0-9]{64}$/i.test(token)) {
    return res.status(404).json({ message: "This invitation is invalid or has expired." });
  }

  const connection = await pool.getConnection();
  let transactionStarted = false;
  try {
    await connection.beginTransaction();
    transactionStarted = true;

    const [userRows] = await connection.query(
      "SELECT id, email, email_verified FROM `user` WHERE id = ? LIMIT 1 FOR UPDATE",
      [req.loggedInUser.id],
    );
    const user = userRows[0];
    if (!user || !user.email_verified) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(403).json({ message: "Verify your email before accepting an organization invitation." });
    }

    const [rows] = await connection.query(
      `SELECT om.id, om.organization_id, om.invite_email, om.role,
              om.status, om.invitation_expires_at, o.name AS organization_name
       FROM organization_member om
       JOIN organization o ON o.id = om.organization_id
       WHERE o.is_personal = 0 AND om.status = 'pending' AND om.invitation_expires_at > ?
         AND ${pendingId ? "om.id = ? AND SHA2(om.invitation_token_hash, 256) = ? AND om.invite_email = ?" : "om.invitation_token_hash = ?"}
       LIMIT 1 FOR UPDATE`,
      pendingId ? [new Date(), pendingId, revision, user.email] : [new Date(), hashVerificationToken(token)],
    );
    const invitation = rows[0];
    if (!invitation) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(404).json({ message: "This invitation is invalid or has expired." });
    }

    if (user.email.toLowerCase() !== invitation.invite_email.toLowerCase()) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(403).json({ message: `Sign in with ${invitation.invite_email} to accept this invitation.` });
    }

    await connection.query(
      `UPDATE organization_member
       SET user_id = ?, status = 'active', accepted_at = NOW(),
           invitation_token_hash = NULL, invitation_expires_at = NULL
       WHERE id = ? AND status = 'pending'`,
      [user.id, invitation.id],
    );
    await connection.query("UPDATE user SET onboarded_at = UTC_TIMESTAMP() WHERE id = ? AND onboarded_at IS NULL", [user.id]);
    await connection.commit();
    transactionStarted = false;
    return res.status(200).json({
      message: `You joined ${invitation.organization_name}.`,
      data: { organizationId: invitation.organization_id, role: invitation.role },
    });
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch {
        console.error("Could not roll back invitation acceptance");
      }
    }
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "You are already a member of this organization." });
    }
    console.error("Accept organization invitation failed:", error.message);
    return res.status(500).json({ message: "Unable to accept this invitation right now." });
  } finally {
    connection.release();
  }
};

export const updatePermissions = async (req, res) => {
  const organizationId = parseId(req.params.organizationId);
  const membershipId = parseId(req.params.membershipId);
  const { permissions } = req.body || {};
  if (!organizationId || !membershipId || !Array.isArray(permissions) ||
      permissions.some(key => !delegable.includes(key))) {
    return res.status(400).json({ message: "Invalid permission selection." });
  }
  const actor = req.loggedInUser.id;
  const db = await pool.getConnection();
  try {
    await db.beginTransaction();
    const [[target]] = await db.query(
      `SELECT target.permissions FROM organization_member target
       JOIN organization_member actor ON actor.organization_id=target.organization_id
       WHERE actor.user_id=? AND actor.role='owner' AND actor.status='active'
         AND target.organization_id=? AND target.id=? AND target.role='admin'
         AND target.status='active' FOR UPDATE`, [actor, organizationId, membershipId],
    );
    if (!target) {
      await db.rollback();
      return res.status(403).json({ message: "Only owners can delegate access to active admins." });
    }
    const grants = JSON.stringify([...new Set(permissions)]);
    await db.query("UPDATE organization_member SET permissions=? WHERE id=?", [grants, membershipId]);
    await db.query(
      `INSERT INTO organization_permission_history
       (organization_id, membership_id, changed_by, old_permissions, new_permissions) VALUES (?,?,?,?,?)`,
      [organizationId, membershipId, actor, JSON.stringify(target.permissions || []), grants],
    );
    await db.commit();
    return res.sendStatus(204);
  } catch (error) {
    await db.rollback();
    console.error("Update permissions failed:", error.message);
    return res.status(500).json({ message: "Could not update permissions." });
  } finally {
    db.release();
  }
};

export const leaveOrganization = async (req, res) => {
  const id = parseId(req.params.organizationId);
  if (!id) return res.sendStatus(400);
  const [result] = await pool.query(
    `UPDATE organization_member SET status='revoked', permissions=NULL
     WHERE organization_id=? AND user_id=? AND role IN ('admin','member') AND status='active'`,
    [id, req.loggedInUser.id],
  );
  if (!result.affectedRows) return res.status(403).json({ message: "Owners must transfer ownership before leaving." });
  return res.sendStatus(204);
};
