import crypto from "crypto"
import pool from "../config/db.js";

export const logout = async (req, res) => {
  try {
    const {refreshToken} = req.cookies;

    if (refreshToken) {
      const refreshTokenHash = crypto
        .createHash("sha256")
        .update(refreshToken)
        .digest("hex");

      await pool.query(
        `UPDATE user
         SET refresh_token_hash = NULL,
             refresh_token_expires_at = NULL
         WHERE refresh_token_hash = ?`,
        [refreshTokenHash]
      );
    }

    res.clearCookie("accessToken");
    res.clearCookie("refreshToken");

    return res.status(200).json({
      message: "Logged out successfully"
    });

  } catch (error) {
    console.error("Logout error:", error);

    return res.status(500).json({
      message: "Something went wrong"
    });
  }
};