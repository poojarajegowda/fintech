import express from "express";
import {
  archiveCase,
  createCase,
  getCase,
  listCases,
  updateCase,
  updateCaseStatus,
} from "../controllers/caseController.js";
import {
  addCaseAssignments,
  deleteCaseAssignment,
  getCaseAssignmentHistory,
  getCaseAssignments,
  listMyAssignedCases,
  updateCaseAssignment,
} from "../controllers/caseAssignmentController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireClientOrganization } from "../middleware/clientOrganizationAccess.js";

const caseRouter = express.Router();

caseRouter.use(authMiddleware, requireClientOrganization);
caseRouter.get("/my-assigned", listMyAssignedCases);
caseRouter.get("/", listCases);
caseRouter.post("/", createCase);
caseRouter.get("/:id/assignments", getCaseAssignments);
caseRouter.post("/:id/assignments", addCaseAssignments);
caseRouter.get("/:id/assignment-history", getCaseAssignmentHistory);
caseRouter.put("/:id/assignments/:assignmentId", updateCaseAssignment);
caseRouter.delete("/:id/assignments/:assignmentId", deleteCaseAssignment);
caseRouter.get("/:id", getCase);
caseRouter.put("/:id", updateCase);
caseRouter.patch("/:id/status", updateCaseStatus);
caseRouter.patch("/:id/archive", archiveCase);

export default caseRouter;
