
import express from "express";
import { signup, login, logout, verifyEmail } from "../controllers/authRouterLogic.js";

const authRouter= express.Router();

authRouter.post("/signup",signup)
authRouter.post("/login",login)
authRouter.post("/logout",logout)
authRouter.get("/verify-email",verifyEmail)


export default authRouter;