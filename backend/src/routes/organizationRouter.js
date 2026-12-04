import express from "express";
import {
  addOrganizationMember,
  createOrganization,
  listOrganizationMembers,
  listOrganizations,
} from "../controllers/organizationController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

const organizationRouter = express.Router();

organizationRouter.use(authMiddleware);
organizationRouter.get("/", listOrganizations);
organizationRouter.post("/", createOrganization);
organizationRouter.get("/:organizationId/members", listOrganizationMembers);
organizationRouter.post("/:organizationId/members", addOrganizationMember);

export default organizationRouter;
