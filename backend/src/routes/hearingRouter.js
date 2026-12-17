import { assignedHearing } from "../middleware/workspaceAccess.js";
import express from "express";
import {
  adjournHearing,
  cancelHearing,
  completeHearing,
  getHearingDetails,
  getHearingHistory,
  listCalendarHearings,
  listHearings,
  rescheduleHearing,
  updateHearing,
} from "../controllers/hearingController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireClientOrganization } from "../middleware/clientOrganizationAccess.js";

const hearingRouter = express.Router();
hearingRouter.use(authMiddleware, requireClientOrganization);
hearingRouter.get("/calendar", listCalendarHearings);
hearingRouter.get("/", listHearings);
hearingRouter.use("/:id", assignedHearing);
hearingRouter.get("/:id/history", getHearingHistory);
hearingRouter.patch("/:id/reschedule", rescheduleHearing);
hearingRouter.patch("/:id/complete", completeHearing);
hearingRouter.patch("/:id/cancel", cancelHearing);
hearingRouter.patch("/:id/adjourn", adjournHearing);
hearingRouter.get("/:id", getHearingDetails);
hearingRouter.put("/:id", updateHearing);

export default hearingRouter;
