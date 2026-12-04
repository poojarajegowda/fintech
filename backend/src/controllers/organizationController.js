import pool from "../config/db.js";

const parseId = (value) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

const getMembership = async (organizationId, userId) => {
  const [rows] = await pool.query(
    `SELECT role FROM organization_member
     WHERE organization_id = ? AND user_id = ? LIMIT 1`,
    [organizationId, userId],
  );
  return rows[0] || null;
};

export const createOrganization = async (req, res) => {
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  if (!name || name.length > 150) {
    return res.status(400).json({ message: "Organization name is required (up to 150 characters)." });
  }

  const connection = await pool.getConnection();
  let transactionStarted = false;
  try {
    await connection.beginTransaction();
    transactionStarted = true;
    const [organizationResult] = await connection.query(
      "INSERT INTO organization (name, created_by_user_id) VALUES (?, ?)",
      [name, req.loggedInUser.id],
    );
    await connection.query(
      `INSERT INTO organization_member (organization_id, user_id, role, added_by_user_id)
       VALUES (?, ?, 'owner', ?)`,
      [organizationResult.insertId, req.loggedInUser.id, req.loggedInUser.id],
    );
    await connection.commit();
    transactionStarted = false;

    return res.status(201).json({
      message: "Organization created.",
      data: { id: organizationResult.insertId, name, role: "owner" },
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
      `SELECT o.id, o.name, o.created_at, om.role
       FROM organization o
       JOIN organization_member om ON om.organization_id = o.id
       WHERE om.user_id = ?
       ORDER BY o.name ASC`,
      [req.loggedInUser.id],
    );
    return res.status(200).json({ data: organizations });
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
      `SELECT u.id, u.first_name, u.last_name, u.email, om.role, om.created_at AS joined_at
       FROM organization_member om
       JOIN user u ON u.id = om.user_id
       WHERE om.organization_id = ?
       ORDER BY FIELD(om.role, 'owner', 'admin', 'member'), u.first_name, u.last_name`,
      [organizationId],
    );
    return res.status(200).json({ data: members });
  } catch (error) {
    console.error("List organization members failed:", error.message);
    return res.status(500).json({ message: "Unable to load organization members right now." });
  }
};

export const addOrganizationMember = async (req, res) => {
  const organizationId = parseId(req.params.organizationId);
  if (!organizationId) return res.status(400).json({ message: "Invalid organization id." });

  const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const role = req.body.role === undefined ? "member" : req.body.role;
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

    const [users] = await pool.query(
      "SELECT id, email_verified FROM `user` WHERE email = ? LIMIT 1",
      [email],
    );
    if (!users.length || !users[0].email_verified) {
      return res.status(404).json({ message: "This person needs a verified account before you can add them." });
    }

    await pool.query(
      `INSERT INTO organization_member (organization_id, user_id, role, added_by_user_id)
       VALUES (?, ?, ?, ?)`,
      [organizationId, users[0].id, role, req.loggedInUser.id],
    );
    return res.status(201).json({ message: "Member added to the organization." });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "This user is already a member of the organization." });
    }
    console.error("Add organization member failed:", error.message);
    return res.status(500).json({ message: "Unable to add this member right now." });
  }
};
