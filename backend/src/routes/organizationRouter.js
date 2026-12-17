import express from "express";
import {
  acceptOrganizationInvitation,
  createOrganization,
  createOrganizationInvitation,
  getOrganizationInvitation,
  getOnboarding,
  listOrganizationMembers,
  listOrganizations,
  removeOrganizationMember,
  updateOrganizationMemberRole,
} from "../controllers/organizationController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

const organizationRouter = express.Router();

organizationRouter.get("/invitations/:token", getOrganizationInvitation);
organizationRouter.post("/invitations/:token/accept", authMiddleware, acceptOrganizationInvitation);

organizationRouter.use(authMiddleware);
organizationRouter.get("/onboarding", getOnboarding);
organizationRouter.post("/onboarding", createOrganization);
organizationRouter.post("/pending/:invitationId/accept", acceptOrganizationInvitation);
organizationRouter.get("/", listOrganizations);
organizationRouter.post("/", createOrganization);
organizationRouter.post("/:organizationId/invitations", createOrganizationInvitation);
organizationRouter.patch("/:organizationId/members/:membershipId/role", updateOrganizationMemberRole);
organizationRouter.delete("/:organizationId/members/:membershipId", removeOrganizationMember);
organizationRouter.get("/:organizationId/members", listOrganizationMembers);

export default organizationRouter;
