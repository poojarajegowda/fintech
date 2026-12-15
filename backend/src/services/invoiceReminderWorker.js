import cron from "node-cron";
import pool from "../config/db.js";
import transporter from "../config/email.js";

let job;
export const processInvoiceReminders=async()=>{
  try {
    await pool.query("UPDATE invoice_reminders SET status='PENDING' WHERE status='PROCESSING' AND updated_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 15 MINUTE) AND attempt_count<4");
    await pool.query("UPDATE invoice_reminders SET status='FAILED' WHERE status='PROCESSING' AND updated_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 15 MINUTE) AND attempt_count>=4");
    const [due]=await pool.query("SELECT id FROM invoice_reminders WHERE status='PENDING' AND remind_at<=UTC_TIMESTAMP() AND attempt_count<4 ORDER BY remind_at LIMIT 20");
    for(const row of due) {
      const [claim]=await pool.query("UPDATE invoice_reminders SET status='PROCESSING',attempt_count=attempt_count+1 WHERE id=? AND status='PENDING'",[row.id]);
      if(!claim.affectedRows)continue;
      try {
        const [[r]]=await pool.query("SELECT i.invoice_number,i.lifecycle_status,i.sent_at,DATE_FORMAT(i.due_date,'%Y-%m-%d') due_date,i.total_amount,COALESCE((SELECT SUM(p.payment_amount) FROM payments p WHERE p.invoice_id=i.id AND p.status='RECORDED'),0) received,cl.email,cl.client_name,o.name FROM invoice_reminders r JOIN invoices i ON i.id=r.invoice_id AND i.organization_id=r.organization_id JOIN clients cl ON cl.id=i.client_id AND cl.organization_id=i.organization_id JOIN organization o ON o.id=i.organization_id WHERE r.id=? AND r.status='PROCESSING'",[row.id]);
        if(!r||r.lifecycle_status!=="ISSUED"||!r.sent_at||Number(r.total_amount)<=Number(r.received)||!r.email){
          await pool.query("UPDATE invoice_reminders SET status='CANCELLED' WHERE id=? AND status='PROCESSING'",[row.id]);continue;
        }
        await transporter.sendMail({from:r.name+" <"+process.env.EMAIL_USER+">",to:r.email,subject:"Payment reminder · "+r.invoice_number,text:"Hello "+r.client_name+",\n\nThe outstanding balance for "+r.invoice_number+" is INR "+(Number(r.total_amount)-Number(r.received)).toFixed(2)+". Due date: "+r.due_date+".\nPlease contact the firm if you have already paid."});
        await pool.query("UPDATE invoice_reminders SET status='SENT',sent_at=UTC_TIMESTAMP(),last_error=NULL WHERE id=? AND status='PROCESSING'",[row.id]);
      }catch(e){
        await pool.query("UPDATE invoice_reminders SET status=IF(attempt_count>=4,'FAILED','PENDING'),last_error=? WHERE id=? AND status='PROCESSING'",[String(e.message).slice(0,500),row.id]);
      }
    }
  }catch(e){console.error("Invoice reminder worker:",e.message);}
};
export const startInvoiceReminderWorker=()=>{
  if(!job)job=cron.schedule("* * * * *",processInvoiceReminders,{noOverlap:true});
  return job;
};
