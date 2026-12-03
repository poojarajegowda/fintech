import crypto from "crypto"
import jwt from "jsonwebtoken";

export const generateVerificationToken = () => {
    return crypto.randomBytes(32).toString("hex")

}

export const hashVerificationToken = (token) => {
  return crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");
};



export const generateAccessToken = (user) => {
  return jwt.sign(
    { id: user.id },
    process.env.ACCESS_TOKEN_SECRET,
    { expiresIn: "15m" }
  );
};

export const generateRefreshToken = (user) => {
  return jwt.sign(
    { id: user.id },
    process.env.REFRESH_TOKEN_SECRET,
    { expiresIn: "7d" }
  );
};