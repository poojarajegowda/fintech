import { requireManager } from "../middleware/workspaceAccess.js";
import express from "express";
import { addTaskComment, createTask, getTaskComments, getTaskDetails, getTaskHistory, listCaseTasks, listMyTasks, listTasks, reassignTask, updateTask, updateTaskStatus } from "../controllers/taskController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireClientOrganization } from "../middleware/clientOrganizationAccess.js";

const taskRouter = express.Router();
taskRouter.use(authMiddleware, requireClientOrganization);
taskRouter.get("/my-tasks", listMyTasks);
taskRouter.get("/", listTasks);
taskRouter.post("/", createTask);
taskRouter.get("/:id/comments", getTaskComments);
taskRouter.post("/:id/comments", addTaskComment);
taskRouter.get("/:id/history", getTaskHistory);
taskRouter.patch("/:id/status", updateTaskStatus);
taskRouter.patch("/:id/assign", requireManager, reassignTask);
taskRouter.get("/:id", getTaskDetails);
taskRouter.put("/:id", requireManager, updateTask);
export default taskRouter;
