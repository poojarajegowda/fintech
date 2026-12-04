import express from "express";
import {
  acceptOrganizationInvitation,
  createOrganization,
  createOrganizationInvitation,
  getOrganizationInvitation,
  listOrganizationMembers,
  listOrganizations,
} from "../controllers/organizationController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

const organizationRouter = express.Router();

organizationRouter.get("/invitations/:token", getOrganizationInvitation);
organizationRouter.post("/invitations/:token/accept", authMiddleware, acceptOrganizationInvitation);

organizationRouter.use(authMiddleware);
organizationRouter.get("/", listOrganizations);
organizationRouter.post("/", createOrganization);
organizationRouter.get("/:organizationId/members", listOrganizationMembers);
organizationRouter.post("/:organizationId/invitations", createOrganizationInvitation);

export default organizationRouter;
