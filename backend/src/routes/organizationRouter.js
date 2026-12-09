import express from "express";
import { createOrganization, listOrganizations } from "../controllers/organizationController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

const organizationRouter = express.Router();

organizationRouter.use(authMiddleware);
organizationRouter.get("/", listOrganizations);
organizationRouter.post("/", createOrganization);

export default organizationRouter;
