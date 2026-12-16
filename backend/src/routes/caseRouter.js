import express from "express";
import {
  archiveCase,
  createCase,
  getCase,
  listCases,
  updateCase,
  updateCaseStatus,
  updateCaseStage,
  getCaseStageHistory,
  getCaseStatusHistory,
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
import { createHearing, listCaseHearings } from "../controllers/hearingController.js";
import { listCaseTasks } from "../controllers/taskController.js";
import { listCaseQuotations } from "../controllers/quotationController.js";

import { caseInvoices, requireFinance } from "../controllers/invoiceController.js";

import { caseActivity } from "../controllers/notificationController.js";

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
caseRouter.get("/:id/hearings", listCaseHearings);
caseRouter.post("/:id/hearings", createHearing);
caseRouter.get("/:id/tasks", listCaseTasks);
caseRouter.get("/:id/activity", caseActivity);
caseRouter.get("/:id/invoices", requireFinance, caseInvoices);
caseRouter.get("/:id/quotations", requireFinance, listCaseQuotations);
caseRouter.get("/:id", getCase);
caseRouter.patch("/:id/stage", updateCaseStage);
caseRouter.get("/:id/stage-history", getCaseStageHistory);
caseRouter.get("/:id/status-history", getCaseStatusHistory);
caseRouter.put("/:id", updateCase);
caseRouter.patch("/:id/status", updateCaseStatus);
caseRouter.patch("/:id/archive", archiveCase);

export default caseRouter;
