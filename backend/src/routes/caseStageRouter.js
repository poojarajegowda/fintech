import express from "express";
import { createCaseStage, deactivateCaseStage, listCaseStages, updateCaseStage } from "../controllers/caseStageController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireClientOrganization } from "../middleware/clientOrganizationAccess.js";

const router = express.Router();
router.use(authMiddleware, requireClientOrganization);
router.get("/", listCaseStages);
router.post("/", createCaseStage);
router.put("/:id", updateCaseStage);
router.patch("/:id/deactivate", deactivateCaseStage);

export default router;
