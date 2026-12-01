import express from "express";
import {
  requestPasswordReset,
  resetPassword,
} from "../controllers/passwordRouterLogic.js";

const passwordRouter = express.Router();

passwordRouter.post("/forgot-password", requestPasswordReset);
passwordRouter.post("/reset-password", resetPassword);

export default passwordRouter;
