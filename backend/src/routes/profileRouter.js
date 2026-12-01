import express from "express"
import { getCurrentUser } from "../controllers/getCurrentUser.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

const profileRouter= express.Router();

profileRouter.get("/me",authMiddleware,getCurrentUser)

export default profileRouter