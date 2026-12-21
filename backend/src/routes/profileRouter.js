import express from "express"
import { getCurrentUser, updateCurrentUser } from "../controllers/getCurrentUser.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

const profileRouter= express.Router();

profileRouter.get("/me", authMiddleware, getCurrentUser);
profileRouter.patch("/me", authMiddleware, updateCurrentUser);

export default profileRouter