import { assignedClient, requireManager } from "../middleware/workspaceAccess.js";
import express from "express";
import {
  archiveClient,
  createClient,
  getClient,
  listClients,
  restoreClient,
  updateClient,
} from "../controllers/clientController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireClientOrganization } from "../middleware/clientOrganizationAccess.js";

import { clientInvoices, requireFinance } from "../controllers/invoiceController.js";

const clientRouter = express.Router();

clientRouter.use(authMiddleware, requireClientOrganization);
clientRouter.get("/", listClients);
clientRouter.post("/", requireManager, createClient);
clientRouter.get("/:id/invoices", requireFinance, clientInvoices);
clientRouter.get("/:id", assignedClient, getClient);
clientRouter.put("/:id", requireManager, updateClient);
clientRouter.patch("/:id/archive", requireManager, archiveClient);
clientRouter.patch("/:id/restore", requireManager, restoreClient);

export default clientRouter;
