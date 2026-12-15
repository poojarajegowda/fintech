import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

const key = () => {
  const value = process.env.CLIENT_DATA_ENCRYPTION_KEY || "";
  if (!/^[a-f0-9]{64}$/i.test(value)) throw new Error("CLIENT_DATA_ENCRYPTION_KEY must be configured.");
  return Buffer.from(hkdfSync("sha256", Buffer.from(value, "hex"), Buffer.from("pcrc-invoices-v1"), Buffer.from("billing-snapshot"), 32));
};
export const sealBilling = (data) => {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(data), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
};
export const openBilling = (payload) => {
  const value = Buffer.from(payload);
  const cipher = createDecipheriv("aes-256-gcm", key(), value.subarray(0,12));
  cipher.setAuthTag(value.subarray(12,28));
  return JSON.parse(Buffer.concat([cipher.update(value.subarray(28)), cipher.final()]).toString("utf8"));
};
