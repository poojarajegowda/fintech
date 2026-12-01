import { randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
import { z } from "zod";
import pool from "../config/db.js";
import transporter from "../config/email.js";
import { hashVerificationToken } from "../utils/token.js";
import { passwordResetSchema } from "../validations/authValidations.js";

const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
});

const genericRequestMessage =
  "If an account exists for that email, we’ll send a password reset link.";
const RESET_TOKEN_LIFETIME_MS = 15 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const requestBuckets = new Map();

const consumeRateLimit = (key, maxRequests) => {
  const now = Date.now();
  let bucket = requestBuckets.get(key);

  if (!bucket || bucket.expiresAt <= now) {
    bucket = { count: 0, expiresAt: now + RATE_LIMIT_WINDOW_MS };
    requestBuckets.set(key, bucket);
  }

  bucket.count += 1;

  if (requestBuckets.size > 5000) {
    for (const [bucketKey, value] of requestBuckets) {
      if (value.expiresAt <= now) requestBuckets.delete(bucketKey);
    }
  }

  return bucket.count <= maxRequests;
};

const getClientKey = (req) => req.ip || req.socket?.remoteAddress || "unknown";

const createResetUrl = (token) => {
  const configuredUrl = process.env.FRONTEND_URL;
  const baseUrl =
    configuredUrl ||
    (process.env.NODE_ENV === "production" ? null : "http://localhost:5173");

  if (!baseUrl) {
    throw new Error("FRONTEND_URL must be set in production");
  }

  const resetUrl = new URL("/reset-password", baseUrl);
  resetUrl.searchParams.set("token", token);
  return resetUrl.toString();
};

const sendResetEmail = async ({ userId, email, token }) => {
  try {
    const resetUrl = createResetUrl(token);
    await transporter.sendMail({
      from: `"Fintech App" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: "Reset your password",
      text: `We received a request to reset your password. This link expires in 15 minutes and can only be used once: ${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
      html: `
        <p>We received a request to reset your password.</p>
        <p><a href="${resetUrl}">Reset your password</a></p>
        <p>This link expires in 15 minutes and can only be used once.</p>
        <p>If you did not request this, you can ignore this email.</p>
      `,
    });
  } catch (error) {
    try {
      await pool.query(
        `UPDATE user
         SET password_reset_token_hash = NULL,
             password_reset_expires_at = NULL,
             password_reset_requested_at = NULL
         WHERE id = ? AND password_reset_token_hash = ?`,
        [userId, hashVerificationToken(token)],
      );
    } catch {
      console.error("Could not clear an undelivered password reset token");
    }

    console.error("Password reset email delivery failed:", error.message);
  }
};

export const requestPasswordReset = async (req, res) => {
  if (!consumeRateLimit(`request:${getClientKey(req)}`, 5)) {
    return res.status(429).json({
      message: "Too many reset requests. Please try again later.",
    });
  }

  const parsed = forgotPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      message: parsed.error.issues[0]?.message || "Enter a valid email address",
    });
  }

  try {
    const email = parsed.data.email.toLowerCase();
    const [users] = await pool.query(
      `SELECT id, email
       FROM user
       WHERE LOWER(email) = ? AND email_verified = TRUE
       LIMIT 1`,
      [email],
    );

    if (users.length > 0) {
      const user = users[0];
      const token = randomBytes(32).toString("hex");
      const tokenHash = hashVerificationToken(token);
      const expiresAt = new Date(Date.now() + RESET_TOKEN_LIFETIME_MS);

      const [updated] = await pool.query(
        `UPDATE user
         SET password_reset_token_hash = ?,
             password_reset_expires_at = ?,
             password_reset_requested_at = NOW()
         WHERE id = ?
           AND (password_reset_requested_at IS NULL
             OR password_reset_requested_at <= DATE_SUB(NOW(), INTERVAL 1 MINUTE))`,
        [tokenHash, expiresAt, user.id],
      );

      if (updated.affectedRows === 1) {
        void sendResetEmail({ userId: user.id, email: user.email, token });
      }
    }

    return res.status(202).json({ message: genericRequestMessage });
  } catch (error) {
    console.error("Password reset request failed:", error.message);
    return res.status(500).json({
      message: "Unable to process the reset request right now. Please try again.",
    });
  }
};

export const resetPassword = async (req, res) => {
  if (!consumeRateLimit(`reset:${getClientKey(req)}`, 20)) {
    return res.status(429).json({
      message: "Too many reset attempts. Please try again later.",
    });
  }

  const parsed = passwordResetSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      message: parsed.error.issues[0]?.message || "Invalid password reset request",
      errors: parsed.error.issues.map((issue) => ({
        field: issue.path[0],
        message: issue.message,
      })),
    });
  }

  const { token, password } = parsed.data;
  const tokenHash = hashVerificationToken(token);
  let connection;
  let transactionStarted = false;

  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;

    const [users] = await connection.query(
      `SELECT id, email
       FROM user
       WHERE password_reset_token_hash = ?
         AND password_reset_expires_at > NOW()
       LIMIT 1
       FOR UPDATE`,
      [tokenHash],
    );

    if (users.length === 0) {
      await connection.rollback();
      transactionStarted = false;
      return res.status(400).json({
        message: "This reset link is invalid or expired. Please request a new one.",
      });
    }

    const user = users[0];
    const passwordHash = await bcrypt.hash(password, 12);
    await connection.query(
      `UPDATE user
       SET password_hash = ?,
           password_reset_token_hash = NULL,
           password_reset_expires_at = NULL,
           password_reset_requested_at = NULL,
           auth_version = auth_version + 1
       WHERE id = ?`,
      [passwordHash, user.id],
    );

    await connection.commit();
    transactionStarted = false;

    void transporter
      .sendMail({
        from: `"Fintech App" <${process.env.EMAIL_USER}>`,
        to: user.email,
        subject: "Your password was changed",
        text: "Your password was changed. If you did not make this change, contact support immediately.",
        html: "<p>Your password was changed.</p><p>If you did not make this change, contact support immediately.</p>",
      })
      .catch(() => console.error("Password change notification email failed"));

    return res.status(200).json({
      message: "Password reset successfully. Please sign in with your new password.",
    });
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch {
        console.error("Could not roll back a password reset transaction");
      }
    }
    console.error("Password reset failed:", error.message);
    return res.status(500).json({
      message: "Unable to reset the password right now. Please try again.",
    });
  } finally {
    connection?.release();
  }
};
