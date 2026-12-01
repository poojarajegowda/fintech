import jwt from "jsonwebtoken";
import pool from "../config/db.js";

export const authMiddleware = async (req, res, next) => {
  const token = req.cookies?.token;

  if (!token) {
    return res.status(401).json({ message: "Please log in" });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.SECRET_KEY);
  } catch {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token. Please log in again.",
    });
  }

  try {
    const [users] = await pool.query(
      "SELECT auth_version FROM user WHERE id = ?",
      [decoded.id],
    );
    if (
      users.length === 0 ||
      (Number(decoded.auth_version) || 0) !== Number(users[0].auth_version)
    ) {
      return res.status(401).json({
        success: false,
        message: "Your session has expired. Please log in again.",
      });
    }

    req.loggedInUser = decoded;
    return next();
  } catch (error) {
    console.error("Session validation failed:", error.message);
    return res.status(503).json({
      message: "Unable to verify your session right now. Please try again.",
    });
  }
};


