import { randomUUID } from "node:crypto";

export const notificationTypes = {
  CASE_ASSIGNED: { label:"Case assignment", module:"CASES", email:true },
  CASE_STAGE_CHANGED: { label:"Case stage updates", module:"CASES", email:false },
  CASE_STATUS_CHANGED: { label:"Case closed or reopened", module:"CASES", email:false },
  HEARING_SCHEDULED: { label:"Hearing scheduled", module:"HEARINGS", email:false },
  HEARING_REMINDER: { label:"Hearing reminders", module:"HEARINGS", email:true },
  HEARING_RESCHEDULED: { label:"Hearing rescheduled", module:"HEARINGS", email:false },
  TASK_ASSIGNED: { label:"Task assignment", module:"TASKS", email:false },
  TASK_DEADLINE: { label:"Task deadline approaching", module:"TASKS", email:false },
  TASK_OVERDUE: { label:"Overdue tasks", module:"TASKS", email:true },
  QUOTATION_RESPONSE: { label:"Quotation responses", module:"QUOTATIONS", email:true },
  INVOICE_OVERDUE: { label:"Overdue invoices", module:"INVOICES", email:true },
  PAYMENT_RECORDED: { label:"Payment updates", module:"PAYMENTS", email:false },
};
export const enqueueNotification = async (db, {orgId,type,entityId,actorId=null,recipientId=null,caseId=null,key=null,value=null}) => {
  if(!notificationTypes[type]) throw new Error("Unknown notification type");
  await db.query(
    "INSERT INTO notification_outbox(organization_id,event_type,dedupe_key,payload) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE id=id",
    [orgId,type,key||randomUUID(),JSON.stringify({entityId,actorId,recipientId,caseId,value})]
  );
};
