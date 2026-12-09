import pool from "../config/db.js";

export const listOrganizations = async (req, res) => {
  try {
    const [organizations] = await pool.query(
      `SELECT o.id, o.name, o.created_at, om.role
       FROM organization o
       INNER JOIN organization_member om ON om.organization_id = o.id
       WHERE om.user_id = ? AND om.status = 'active'
       ORDER BY o.created_at DESC`,
      [req.loggedInUser.id],
    );

    return res.status(200).json({ data: organizations });
  } catch (error) {
    console.error("List organizations failed:", error.message);
    return res.status(500).json({ message: "Unable to load organizations right now." });
  }
};

export const createOrganization = async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!name || name.length > 150) {
    return res.status(400).json({ message: "Enter an organization name (up to 150 characters)." });
  }

  let connection;
  let transactionStarted = false;

  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;

    const [organizationResult] = await connection.query(
      "INSERT INTO organization (name, created_by_user_id) VALUES (?, ?)",
      [name, req.loggedInUser.id],
    );
    const [users] = await connection.query(
      "SELECT email FROM `user` WHERE id = ? LIMIT 1",
      [req.loggedInUser.id],
    );
    if (!users.length) throw new Error("Authenticated user no longer exists");
    await connection.query(
      `INSERT INTO organization_member
         (organization_id, user_id, invite_email, role, status, added_by_user_id)
       VALUES (?, ?, ?, 'owner', 'active', ?)`,
      [organizationResult.insertId, req.loggedInUser.id, users[0].email.toLowerCase(), req.loggedInUser.id],
    );

    await connection.commit();
    transactionStarted = false;

    return res.status(201).json({
      message: "Organization created.",
      data: {
        id: organizationResult.insertId,
        name,
        role: "owner",
      },
    });
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Organization creation rollback failed:", rollbackError.message);
      }
    }

    console.error("Create organization failed:", error.message);
    return res.status(500).json({ message: "Unable to create the organization right now." });
  } finally {
    connection?.release();
  }
};
