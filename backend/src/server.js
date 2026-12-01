import express from "express"
import "./config/loadEnv.js";
import authRouter from "./routes/authRouter.js";
import cookieParser from "cookie-parser";
import profileRouter from "./routes/profileRouter.js";
import cors from "cors"
import passwordRouter from "./routes/passwordRouter.js";

const app= express();
app.use(cors({
  origin: "http://localhost:5173",
  credentials: true
}));

app.use(express.json());
app.use(cookieParser());



app.use("/auth",authRouter);
app.use("/auth",passwordRouter)
app.use("/auth",profileRouter);


app.get("/",(req,res)=>{
    res.status(200).json({
        message:"API is running"
    })
    })

    const PORT= process.env.PORT || 3000;

    app.listen(PORT,()=>{
        console.log(`App started running on port ${PORT}`)
    })



