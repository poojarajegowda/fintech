
import express from "express";
import { signup, login, verifyEmail } from "../controllers/authRouterLogic.js";
import { refreshAccessToken } from "../controllers/refreshTokenLogic.js";
import { logout } from "../controllers/logoutLogic.js";

const authRouter= express.Router();

authRouter.post("/signup",signup)
authRouter.post("/login",login)
authRouter.post("/logout",logout)
authRouter.get("/verify-email",verifyEmail)
authRouter.post("/refresh-token",refreshAccessToken)


export default authRouter;