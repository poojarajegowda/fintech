import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireClientOrganization } from "../middleware/clientOrganizationAccess.js";
import {
  archiveDocument, confirmUpload, createDownloadUrl, getDocument, getDocumentActivity,
  getDocumentVersions, initiateUpload, listDocuments, restoreDocument,
  updateDocument,
} from "../controllers/documentController.js";

const router = express.Router();
router.use(authMiddleware, requireClientOrganization);
router.post("/upload-url", initiateUpload);
router.get("/", listDocuments);
router.post("/:id/confirm-upload", confirmUpload);
router.get("/:id", getDocument);
router.put("/:id", updateDocument);
router.get("/:id/download-url", createDownloadUrl);
router.post("/:id/versions", initiateUpload);
router.get("/:id/versions", getDocumentVersions);
router.patch("/:id/archive", archiveDocument);
router.patch("/:id/restore", restoreDocument);
router.get("/:id/activity", getDocumentActivity);
export default router;
