import pool from "../config/db.js";
import { signupSchema } from "../validations/authValidations.js";

const profileSchema = signupSchema.pick({ first_name: true, last_name: true }).strict();

export async function getCurrentUser(req, res) {
  try {
    const [[user]] = await pool.query(
      "SELECT first_name, last_name, email FROM user WHERE id = ?",
      [req.loggedInUser.id],
    );
    if (!user) return res.status(404).json({ message: "User not found." });

    const full_name = [user.first_name, user.last_name].filter(Boolean).join(" ");
    return res.json({ status: true, data: { ...user, full_name } });
  } catch {
    return res.status(500).json({ message: "Could not load your profile." });
  }
}

export async function updateCurrentUser(req, res) {
  const result = profileSchema.safeParse(req.body);
  if (!result.success) {
    const issue = result.error.issues[0];
    return res.status(400).json({ message: issue.code === "unrecognized_keys" ? "Only names can be edited." : issue.message });
  }

  const { first_name, last_name } = result.data;
  if (first_name.length > 100 || last_name.length > 50) {
    return res.status(400).json({ message: "Use up to 100 characters for your first name and 50 for your last name." });
  }
  try {
    await pool.query("UPDATE user SET first_name = ?, last_name = ? WHERE id = ?", [
      first_name, last_name, req.loggedInUser.id,
    ]);
    return getCurrentUser(req, res);
  } catch {
    return res.status(500).json({ message: "Could not save your profile. Please try again." });
  }
}
