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

const clientRouter = express.Router();

clientRouter.use(authMiddleware, requireClientOrganization);
clientRouter.get("/", listClients);
clientRouter.post("/", createClient);
clientRouter.get("/:id", getClient);
clientRouter.put("/:id", updateClient);
clientRouter.patch("/:id/archive", archiveClient);
clientRouter.patch("/:id/restore", restoreClient);

export default clientRouter;
