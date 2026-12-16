import { createServer } from "node:http";
import { attachNotificationSocket } from "./services/notificationSocket.js";
import { startNotificationWorker } from "./services/notificationWorker.js";
import { notificationRouter, preferencesRouter, activityRouter } from "./routes/notificationRouter.js";
import { homeRouter, dashboardRouter } from "./routes/dashboardRouter.js";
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
import hearingRouter from "./routes/hearingRouter.js";
import taskRouter from "./routes/taskRouter.js";
import { invoiceRouter } from "./routes/invoiceRouter.js";
import { startInvoiceReminderWorker } from "./services/invoiceReminderWorker.js";
import { approvalRouter, quotationRouter, engagementRouter } from "./routes/quotationRouter.js";


dotenv.config();

const app= express();
app.use(cors({
  origin: "http://localhost:5173",
    credentials: true,
}));

app.use(express.json());
app.use(cookieParser());



app.use("/auth",authRouter);
app.use("/auth",profileRouter);
app.use("/auth",passwordRouter);
app.use("/organizations", organizationRouter);
app.use("/home", homeRouter);
app.use("/organizations", dashboardRouter);
app.use("/clients", clientRouter);
app.use("/cases", caseRouter);
app.use("/case-stages", caseStageRouter);
app.use("/hearings", hearingRouter);
app.use("/tasks", taskRouter);
app.use("/notifications", notificationRouter);
app.use("/notification-preferences", preferencesRouter);
app.use("/activity", activityRouter);
app.use("/invoices", invoiceRouter);
import { reversePayment } from "./controllers/invoiceController.js";
import { requireFinance } from "./controllers/invoiceController.js";
import { authMiddleware } from "./middleware/authMiddleware.js";
import { requireClientOrganization } from "./middleware/clientOrganizationAccess.js";
app.post("/payments/:id/reverse", authMiddleware, requireClientOrganization, requireFinance, reversePayment);
app.use("/quotations/approval", approvalRouter);
app.use("/quotations", quotationRouter);
app.use("/engagements", engagementRouter);



app.get("/",(req,res)=>{
    res.status(200).json({
        message:"API is running"
    })
    })

    const PORT= process.env.PORT || 3000;

    const server = createServer(app);
    const io = attachNotificationSocket(server);
    app.set("notificationIo",io);
    server.listen(PORT,()=>{
        console.log(`App started running on port ${PORT}`)
        startNotificationWorker(io);
        startInvoiceReminderWorker();
    })



