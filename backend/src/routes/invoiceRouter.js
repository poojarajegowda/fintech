import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requireClientOrganization } from "../middleware/clientOrganizationAccess.js";
import { requireFinance, createInvoice, listInvoices, summary, getInvoice, editInvoice, issueInvoice, cancelInvoice, sendInvoice, invoicePdf, recordPayment, getPayments } from "../controllers/invoiceController.js";

export const invoiceRouter=express.Router();
invoiceRouter.use(authMiddleware,requireClientOrganization,requireFinance);
invoiceRouter.get("/summary",summary);
invoiceRouter.get("/outstanding",(req,res)=>listInvoices(req,res,{payment:"OUTSTANDING"}));
invoiceRouter.get("/",(req,res)=>listInvoices(req,res));
invoiceRouter.post("/",createInvoice);
invoiceRouter.get("/:id",getInvoice);
invoiceRouter.put("/:id",editInvoice);
invoiceRouter.post("/:id/issue",issueInvoice);
invoiceRouter.post("/:id/cancel",cancelInvoice);
invoiceRouter.post("/:id/send",sendInvoice);
invoiceRouter.get("/:id/pdf",invoicePdf);
invoiceRouter.get("/:id/payments",getPayments);
invoiceRouter.post("/:id/payments",recordPayment);
