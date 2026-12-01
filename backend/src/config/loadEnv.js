import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const envPaths = [
  new URL("../../.env", import.meta.url),
  new URL("../.env", import.meta.url),
];

for (const envUrl of envPaths) {
  const envPath = fileURLToPath(envUrl);
  if (existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }
}
