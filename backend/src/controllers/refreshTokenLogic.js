import jwt from "jsonwebtoken";
import crypto from "crypto";
import { generateAccessToken,generateRefreshToken } from "../utils/token.js";
import pool from "../config/db.js";


export const refreshAccessToken = async (req, res) => {
  try {
    // 1. Get refresh token from HttpOnly cookie
    const {refreshToken} = req.cookies

    if (!refreshToken) {
      return res.status(401).json({
        message: "Refresh token missing"
      });
    }

    // 2. Verify refresh token using its secret
    const decoded = jwt.verify(
      refreshToken,
      process.env.REFRESH_TOKEN_SECRET
    );

    // 3. Hash the received refresh token
    const refreshTokenHash = crypto
      .createHash("sha256")
      .update(refreshToken)
      .digest("hex");

    // 4. Check token against database
    const [users] = await pool.query(
      `SELECT id, refresh_token_expires_at
       FROM user
       WHERE id = ? AND refresh_token_hash = ?`,
      [decoded.id, refreshTokenHash]
    );

    if (users.length === 0) {
      return res.status(401).json({
        message: "Invalid refresh token"
      });
    }

    const user = users[0];

    // 5. Check database expiry
    if (
      !user.refresh_token_expires_at ||
      new Date(user.refresh_token_expires_at) < new Date()
    ) {
      return res.status(401).json({
        message: "Refresh token expired"
      });
    }

    // 6. Generate a new access token and rotates the refresh token
    const newAccessToken = generateAccessToken(user);
const newRefreshToken = generateRefreshToken(user);

const newRefreshTokenHash = crypto
  .createHash("sha256")
  .update(newRefreshToken)
  .digest("hex");

const newRefreshExpiry = new Date(
  Date.now() + 7 * 24 * 60 * 60 * 1000
);

await pool.query(
  `UPDATE user
   SET refresh_token_hash = ?,
       refresh_token_expires_at = ?
   WHERE id = ?`,
  [newRefreshTokenHash, newRefreshExpiry, user.id]
);

    // 7. Store new access token in cookie
    res.cookie("accessToken", newAccessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 15*60*1000
    });

    //store the new refresh cookie

    res.cookie("refreshToken", newRefreshToken, {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  maxAge: 7 * 24 * 60 * 60 * 1000
});

    return res.status(200).json({
      message: "Access token refreshed successfully"
    });

  } catch (error) {
    console.error("Refresh token error:", error);

    return res.status(401).json({
      message: "Invalid or expired refresh token"
    });
  }
};