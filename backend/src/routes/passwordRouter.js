import express from "express";
import { forgotPassword ,resetPassword} from "../controllers/forgotPasswordLogic.js";

const passwordRouter= express.Router();

passwordRouter.post("/forgotPassword",forgotPassword)
passwordRouter.post("/resetPassword",resetPassword)

export default passwordRouter