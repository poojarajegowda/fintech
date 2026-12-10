import express from "express";
import {
  archiveCase,
  createCase,
  getCase,
  listCases,
  updateCase,
  updateCaseStatus,
} from "../controllers/caseController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireClientOrganization } from "../middleware/clientOrganizationAccess.js";

const caseRouter = express.Router();

caseRouter.use(authMiddleware, requireClientOrganization);
caseRouter.get("/", listCases);
caseRouter.post("/", createCase);
caseRouter.get("/:id", getCase);
caseRouter.put("/:id", updateCase);
caseRouter.patch("/:id/status", updateCaseStatus);
caseRouter.patch("/:id/archive", archiveCase);

export default caseRouter;
