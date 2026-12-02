
import express from "express";
import { signup, login, logout, verifyEmail } from "../controllers/authRouterLogic.js";
import { refreshAccessToken } from "../controllers/refreshTokenLogic.js";

const authRouter= express.Router();

authRouter.post("/signup",signup)
authRouter.post("/login",login)
authRouter.post("/logout",logout)
authRouter.post("/refresh",refreshAccessToken)
authRouter.get("/verify-email",verifyEmail)


export default authRouter;
