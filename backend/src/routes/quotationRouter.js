import { requireAny } from "../middleware/workspaceAccess.js";
import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireClientOrganization } from "../middleware/clientOrganizationAccess.js";
import {
  createQuotation, listQuotations, getQuotation, editQuotation, reviseQuotation, sendQuotation,
  getVersions, verifyApproval, respondToApproval, createEngagement, listEngagements, updateEngagementAuthorization, cancelQuotation,
} from "../controllers/quotationController.js";

import { fromQuotation } from "../controllers/invoiceController.js";

export const approvalRouter = express.Router();
approvalRouter.post("/verify", verifyApproval);
approvalRouter.post("/respond", respondToApproval);

export const quotationRouter = express.Router();
quotationRouter.use(authMiddleware, requireClientOrganization, requireAny("quotations"));
quotationRouter.get("/", (req,res)=>listQuotations(req,res));
quotationRouter.post("/", createQuotation);
quotationRouter.post("/:id/invoices", requireAny("invoices"), fromQuotation);
quotationRouter.get("/:id", getQuotation);
quotationRouter.put("/:id", editQuotation);
quotationRouter.post("/:id/send", sendQuotation);
quotationRouter.patch("/:id/cancel", cancelQuotation);
quotationRouter.post("/:id/revisions", reviseQuotation);
quotationRouter.get("/:id/versions", getVersions);

export const engagementRouter = express.Router();
engagementRouter.use(authMiddleware, requireClientOrganization, requireAny("quotations"));
engagementRouter.get("/", listEngagements);
engagementRouter.post("/", createEngagement);
engagementRouter.patch("/:id/authorization", updateEngagementAuthorization);
