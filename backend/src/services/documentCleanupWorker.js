import cron from "node-cron";
import { cleanupAbandonedUploads } from "../controllers/documentController.js";

export const startDocumentCleanupWorker = () => {
  cron.schedule("17 * * * *", () => {
    cleanupAbandonedUploads().catch((error) => console.error("Document cleanup worker failed:", error.message));
  });
};
