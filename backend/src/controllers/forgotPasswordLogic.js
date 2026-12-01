import pool from "../config/db.js";
import transporter from "../config/email.js";
import { generateVerificationToken, hashVerificationToken } from "../utils/token.js";
import bcrypt from "bcrypt"

export const forgotPassword = async (req, res) => {
  const { email } = req.body;

  try {
    const [users] = await pool.query(
      "SELECT id FROM user WHERE email = ?",
      [email]
    );

    if (users.length === 0) {
      return res.status(404).json({
        message: "Email not found"
      });
    }

    const resetToken = generateVerificationToken();

const hashedToken = hashVerificationToken(resetToken);

const expiryTime = new Date(Date.now() + 15 * 60 * 1000);

const resetLink =
  `http://localhost:5173/reset-password?token=${resetToken}`;

await pool.query(
  `UPDATE user
   SET password_reset_token_hash = ?,
       password_reset_expires_at = ?
   WHERE id = ?`,
  [hashedToken, expiryTime, users[0].id]
);

await transporter.sendMail({
  from: `"Fintech App" <${process.env.EMAIL_USER}>`,
  to: email,
  subject: "Reset your password",
  html: `
    <h2>Password Reset</h2>
    <p>We received a request to reset your password.</p>
    <p>Click the link below to create a new password:</p>
    <a href="${resetLink}">Reset Password</a>
    <p>This link expires in 15 minutes.</p>
  `
});

    return res.status(200).json({
      message: "Email found"
    });

  } catch (error) {
    console.error("Forgot password error:", error);

    return res.status(500).json({
      message: "Something went wrong"
    });
  }
};


export const resetPassword = async (req, res) => {
  const { token ,password } = req.body;

  if (!token) {
    return res.status(400).json({
      message: "Reset token is required"
    });
  }

  if (!password) {
  return res.status(400).json({
    message: "New password is required"
  });
}

  try {
    const hashedToken = hashVerificationToken(token);

    const [users] = await pool.query(
      `SELECT id, password_reset_expires_at
       FROM user
       WHERE password_reset_token_hash = ?`,
      [hashedToken]
    );

    if (users.length === 0) {
      return res.status(400).json({
        message: "Invalid or expired reset link"
      });
    }

    const user = users[0];

    if (new Date(user.password_reset_expires_at) < new Date()) {
      return res.status(400).json({
        message: "Reset link has expired"
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

await pool.query(
  `UPDATE user
   SET password_hash = ?,
       password_reset_token_hash = NULL,
       password_reset_expires_at = NULL
   WHERE id = ?`,
  [hashedPassword, user.id]
);

return res.status(200).json({
  message: "Password reset successfully. Please login."
});

  } catch (error) {
    console.error("Reset password error:", error);

    return res.status(500).json({
      message: "Something went wrong"
    });
  }
};