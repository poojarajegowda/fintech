import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";

const getMasterKey = () => {
  const value = process.env.CLIENT_DATA_ENCRYPTION_KEY || "";
  if (!/^[a-f0-9]{64}$/i.test(value)) {
    const error = new Error("CLIENT_DATA_ENCRYPTION_KEY must be a 32-byte hexadecimal key.");
    error.code = "CLIENT_CRYPTO_CONFIG";
    throw error;
  }
  return Buffer.from(value, "hex");
};

const deriveKey = (purpose) => Buffer.from(hkdfSync(
  "sha256",
  getMasterKey(),
  Buffer.from("pcrc-client-records-v1"),
  Buffer.from(purpose),
  32,
));

const normalizeIdentifier = (value) => value.trim().toUpperCase().replace(/\s+/g, "");

export const encryptTaxIdentifier = (value, fieldName) => {
  if (!value) return { ciphertext: null, fingerprint: null, lastFour: null };
  const normalized = normalizeIdentifier(value);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveKey("tax-encryption"), iv);
  cipher.setAAD(Buffer.from(`pcrc:${fieldName}:v1`));
  const ciphertext = Buffer.concat([cipher.update(normalized, "utf8"), cipher.final()]);
  const payload = Buffer.concat([iv, cipher.getAuthTag(), ciphertext]);
  const fingerprint = createHmac("sha256", deriveKey("tax-index"))
    .update(`${fieldName}:${normalized}`)
    .digest();
  return { ciphertext: payload, fingerprint, lastFour: normalized.slice(-4) };
};

export const decryptTaxIdentifier = (payload, fieldName) => {
  if (!payload) return null;
  const value = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  if (value.length < 29) throw new Error("Stored tax identifier is invalid.");
  const iv = value.subarray(0, 12);
  const authTag = value.subarray(12, 28);
  const ciphertext = value.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", deriveKey("tax-encryption"), iv);
  decipher.setAAD(Buffer.from(`pcrc:${fieldName}:v1`));
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
};

export const fingerprintTaxIdentifier = (value, fieldName) => {
  if (!value) return null;
  const normalized = normalizeIdentifier(value);
  return createHmac("sha256", deriveKey("tax-index"))
    .update(`${fieldName}:${normalized}`)
    .digest();
};
