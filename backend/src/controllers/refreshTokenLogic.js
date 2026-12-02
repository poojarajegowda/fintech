import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import pool from "../config/db.js";
import {
  generateVerificationToken,
  hashVerificationToken,
} from "../utils/token.js";

export const ACCESS_TOKEN_MAX_AGE_MS = 15 * 60 * 1000;
const REFRESH_IDLE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const REFRESH_ABSOLUTE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const secure = process.env.NODE_ENV === "production";

export const createAccessToken = (userId) =>
  jwt.sign({ id: userId }, process.env.SECRET_KEY, { expiresIn: "15m" });

export const setAccessCookie = (res, accessToken) => {
  res.cookie("token", accessToken, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_TOKEN_MAX_AGE_MS,
  });
};

export const setRefreshCookie = (res, refreshToken, expiresAt) => {
  res.cookie("refreshToken", refreshToken, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/auth",
    maxAge: Math.max(0, expiresAt.getTime() - Date.now()),
  });
};

export const clearAuthCookies = (res) => {
  res.clearCookie("token", {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
  });
  res.clearCookie("refreshToken", {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/auth",
  });
};

export const createRefreshSession = async (user) => {
  const refreshToken = generateVerificationToken();
  const tokenHash = hashVerificationToken(refreshToken);
  const now = Date.now();
  const expiresAt = new Date(now + REFRESH_IDLE_TTL_MS);
  const familyExpiresAt = new Date(now + REFRESH_ABSOLUTE_TTL_MS);
  const familyId = randomUUID();
  const credentialHash = hashVerificationToken(user.password_hash);

  await pool.query(
    `INSERT INTO refresh_tokens
       (user_id, family_id, token_hash, credential_hash, expires_at, family_expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [user.id, familyId, tokenHash, credentialHash, expiresAt, familyExpiresAt],
  );

  return { refreshToken, expiresAt };
};

const revokeFamily = async (connection, familyId) => {
  await connection.query(
    `UPDATE refresh_tokens
     SET revoked_at = COALESCE(revoked_at, NOW())
     WHERE family_id = ?`,
    [familyId],
  );
};

export const rotateRefreshToken = async (rawToken) => {
  const tokenHash = hashVerificationToken(rawToken);
  const connection = await pool.getConnection();
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;

    const [tokens] = await connection.query(
      `SELECT id, user_id, family_id, credential_hash, expires_at,
              family_expires_at, revoked_at
       FROM refresh_tokens
       WHERE token_hash = ?
       LIMIT 1
       FOR UPDATE`,
      [tokenHash],
    );

    if (tokens.length === 0) {
      await connection.rollback();
      transactionStarted = false;
      return { status: "invalid" };
    }

    const current = tokens[0];
    const isExpired =
      new Date(current.expires_at).getTime() <= Date.now() ||
      new Date(current.family_expires_at).getTime() <= Date.now();

    if (current.revoked_at || isExpired) {
      await revokeFamily(connection, current.family_id);
      await connection.commit();
      transactionStarted = false;
      return { status: current.revoked_at ? "reused" : "expired" };
    }

    const [users] = await connection.query(
      "SELECT id, email_verified, password_hash FROM user WHERE id = ? LIMIT 1",
      [current.user_id],
    );

    if (
      users.length === 0 ||
      !users[0].email_verified ||
      hashVerificationToken(users[0].password_hash) !== current.credential_hash
    ) {
      await revokeFamily(connection, current.family_id);
      await connection.commit();
      transactionStarted = false;
      return { status: "invalid" };
    }

    const nextRefreshToken = generateVerificationToken();
    const nextTokenHash = hashVerificationToken(nextRefreshToken);
    const familyExpiresAt = new Date(current.family_expires_at);
    const nextExpiresAt = new Date(
      Math.min(Date.now() + REFRESH_IDLE_TTL_MS, familyExpiresAt.getTime()),
    );

    await connection.query(
      `UPDATE refresh_tokens
       SET revoked_at = NOW(), replaced_by_token_hash = ?
       WHERE id = ? AND revoked_at IS NULL`,
      [nextTokenHash, current.id],
    );

    await connection.query(
      `INSERT INTO refresh_tokens
         (user_id, family_id, token_hash, credential_hash, expires_at, family_expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        current.user_id,
        current.family_id,
        nextTokenHash,
        current.credential_hash,
        nextExpiresAt,
        familyExpiresAt,
      ],
    );

    await connection.commit();
    transactionStarted = false;

    return {
      status: "ok",
      userId: current.user_id,
      refreshToken: nextRefreshToken,
      refreshExpiresAt: nextExpiresAt,
    };
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch {
        console.error("Could not roll back refresh-token rotation");
      }
    }
    throw error;
  } finally {
    connection.release();
  }
};

export const revokeRefreshSession = async (rawToken) => {
  if (!rawToken) return;

  const tokenHash = hashVerificationToken(rawToken);
  const [tokens] = await pool.query(
    "SELECT family_id FROM refresh_tokens WHERE token_hash = ? LIMIT 1",
    [tokenHash],
  );

  if (tokens.length > 0) {
    await pool.query(
      `UPDATE refresh_tokens
       SET revoked_at = COALESCE(revoked_at, NOW())
       WHERE family_id = ?`,
      [tokens[0].family_id],
    );
  }
};

export const refreshAccessToken = async (req, res) => {
  const refreshToken = req.cookies?.refreshToken;
  if (!refreshToken) {
    clearAuthCookies(res);
    return res.status(401).json({ message: "Refresh token is missing or expired" });
  }

  try {
    const result = await rotateRefreshToken(refreshToken);
    if (result.status !== "ok") {
      clearAuthCookies(res);
      return res.status(401).json({ message: "Session expired. Please sign in again." });
    }

    const accessToken = createAccessToken(result.userId);
    setAccessCookie(res, accessToken);
    setRefreshCookie(res, result.refreshToken, result.refreshExpiresAt);

    return res.status(200).json({ message: "Session refreshed" });
  } catch (error) {
    console.error("Refresh-token rotation failed:", error.message);
    return res.status(500).json({ message: "Unable to refresh the session right now" });
  }
};
