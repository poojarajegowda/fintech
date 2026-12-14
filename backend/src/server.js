import express from "express"
import dotenv from "dotenv"
import authRouter from "./routes/authRouter.js";
import cookieParser from "cookie-parser";
import profileRouter from "./routes/profileRouter.js";
import cors from "cors"
import passwordRouter from "./routes/passwordRouter.js";
import organizationRouter from "./routes/organizationRouter.js";
import clientRouter from "./routes/clientRouter.js";
import caseRouter from "./routes/caseRouter.js";
import caseStageRouter from "./routes/caseStageRouter.js";


dotenv.config();

const app= express();
app.use(cors({
  origin: "http://localhost:5173",
  credentials: true,
  allowedHeaders: ["Content-Type", "Authorization", "X-Organization-Id"],
}));

app.use(express.json());
app.use(cookieParser());



app.use("/auth",authRouter);
app.use("/auth",profileRouter);
app.use("/auth",passwordRouter);
app.use("/organizations", organizationRouter);
app.use("/clients", clientRouter);
app.use("/cases", caseRouter);
app.use("/case-stages", caseStageRouter);



app.get("/",(req,res)=>{
    res.status(200).json({
        message:"API is running"
    })
    })

    const PORT= process.env.PORT || 3000;

    app.listen(PORT,()=>{
        console.log(`App started running on port ${PORT}`)
    })



