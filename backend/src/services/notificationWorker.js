import cron from "node-cron";
import pool from "../config/db.js";
import mailer from "../config/email.js";
import { unread, visibility } from "./notificationAccess.js";
import { enqueueNotification, notificationTypes } from "./notificationEvents.js";

const parse = value => typeof value==="string"?JSON.parse(value):value;
const room = (org,user) => "org:"+org+":user:"+user;
export { room as notificationRoom };
const caseLabel = c => c ? c.case_number+" · "+c.case_title : "Case";
const when = value => new Date(String(value).replace(" ","T")+(String(value).endsWith("Z")?"":"Z")).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"});

async function describe(db,org,type,p) {
  const entity=p.entityId;
  let title,message,entityType,caseId=p.caseId||null, recipients=[];
  if(type.startsWith("CASE_")) {
    const [[c]]=await db.query("SELECT id,case_number,case_title,status,current_stage FROM cases WHERE organization_id=? AND id=?",[org,entity]);
    if(!c)return null;
    caseId=c.id;entityType="case";
    if(type==="CASE_ASSIGNED") {
      const [[a]]=await db.query("SELECT user_id FROM case_assignments WHERE organization_id=? AND case_id=? AND user_id=? AND is_active=1",[org,c.id,p.recipientId]);
      if(!a)return null;
      recipients=[a.user_id];title="New case assigned";message=caseLabel(c);
    } else {
      const [team]=await db.query("SELECT user_id FROM case_assignments WHERE organization_id=? AND case_id=? AND is_active=1",[org,c.id]);
      recipients=team.map(t=>t.user_id);
      title=type==="CASE_STAGE_CHANGED"?"Case stage changed":"Case status changed";
      message=caseLabel(c)+" · "+(p.value||(type==="CASE_STAGE_CHANGED"?c.current_stage:c.status));
    }
  } else if(type.startsWith("HEARING_")) {
    const [[h]]=await db.query("SELECT h.id,h.case_id,h.title,h.hearing_datetime,h.assigned_to,h.status,c.case_number,c.case_title FROM hearings h JOIN cases c ON c.id=h.case_id AND c.organization_id=h.organization_id WHERE h.organization_id=? AND h.id=?",[org,entity]);
    if(!h||h.status!=="SCHEDULED")return null;
    caseId=h.case_id;entityType="hearing";recipients=[h.assigned_to];
    title=type==="HEARING_SCHEDULED"?"Hearing scheduled":type==="HEARING_RESCHEDULED"?"Hearing rescheduled":"Upcoming hearing";
    message=h.title+" · "+h.case_number+" · "+when(h.hearing_datetime);
  } else if(type.startsWith("TASK_")) {
    const [[t]]=await db.query("SELECT t.id,t.case_id,t.title,t.assigned_to,t.status,c.case_number FROM tasks t JOIN cases c ON c.id=t.case_id AND c.organization_id=t.organization_id WHERE t.organization_id=? AND t.id=?",[org,entity]);
    if(!t||type!=="TASK_ASSIGNED"&&["COMPLETED","CANCELLED"].includes(t.status))return null;
    if(type==="TASK_ASSIGNED"&&p.recipientId&&Number(p.recipientId)!==Number(t.assigned_to))return null;
    caseId=t.case_id;entityType="task";recipients=[t.assigned_to];
    title=type==="TASK_ASSIGNED"?"New task assigned":type==="TASK_OVERDUE"?"Task overdue":"Task deadline approaching";
    message=t.title+" · "+t.case_number;
  } else if(type==="QUOTATION_RESPONSE") {
    const [[q]]=await db.query("SELECT id,case_id,created_by,quotation_number,status FROM quotations WHERE organization_id=? AND id=?",[org,entity]);
    if(!q)return null;
    caseId=q.case_id;entityType="quotation";recipients=[q.created_by];
    if(caseId){const [team]=await db.query("SELECT user_id FROM case_assignments WHERE organization_id=? AND case_id=? AND is_active=1",[org,caseId]);recipients.push(...team.map(t=>t.user_id));}
    title="Quotation response";message=q.quotation_number+" · "+(p.value||q.status).toLowerCase().replaceAll("_"," ");
  } else if(type==="INVOICE_OVERDUE"||type==="PAYMENT_RECORDED") {
    const [[i]]=await db.query("SELECT id,case_id,invoice_number,lifecycle_status,total_amount,COALESCE((SELECT SUM(payment_amount) FROM payments WHERE invoice_id=invoices.id AND status='RECORDED'),0) received FROM invoices WHERE organization_id=? AND id=?",[org,entity]);
    if(!i||i.lifecycle_status!=="ISSUED"||type==="INVOICE_OVERDUE"&&Number(i.received)>=Number(i.total_amount))return null;
    caseId=i.case_id;entityType="invoice";title=type==="INVOICE_OVERDUE"?"Invoice overdue":"Payment recorded";message=i.invoice_number;
  } else return null;
  const roleQuery=type==="CASE_STAGE_CHANGED"||type==="CASE_STATUS_CHANGED"||type==="TASK_OVERDUE"||type==="QUOTATION_RESPONSE"
    ?"role='owner'":type==="INVOICE_OVERDUE"||type==="PAYMENT_RECORDED"?"role IN ('owner','admin')":null;
  if(roleQuery){const [owners]=await db.query("SELECT user_id FROM organization_member WHERE organization_id=? AND status='active' AND "+roleQuery,[org]);recipients.push(...owners.map(o=>o.user_id));}
  return {title,message,entityType,entity,caseId,recipients:[...new Set(recipients.map(Number))]};
}

async function processEvent(row,io) {
  const db=await pool.getConnection();const delivered=[];
  try {
    await db.beginTransaction();
    const p=parse(row.payload),d=await describe(db,row.organization_id,row.event_type,p);
    if(d)for(const user of d.recipients) {
      const [[member]]=await db.query("SELECT m.user_id,m.role, u.email FROM organization_member m JOIN `user` u ON u.id=m.user_id WHERE m.organization_id=? AND m.user_id=? AND m.status='active' LIMIT 1",[row.organization_id,user]);
      if(!member)continue;
      // Financial events are restricted to billing staff, even if roles changed after enqueueing.
      if(["INVOICE_OVERDUE","PAYMENT_RECORDED"].includes(row.event_type)){
        const [[finance]]=await db.query("SELECT 1 ok FROM organization_member WHERE organization_id=? AND user_id=? AND status='active' AND role IN ('owner','admin')",[row.organization_id,user]);
        if(!finance)continue;
      }
      const [[pref]]=await db.query("SELECT in_app_enabled,email_enabled FROM notification_preferences WHERE organization_id=? AND user_id=? AND notification_type=?",[row.organization_id,user,row.event_type]);
      const inApp=pref?Boolean(pref.in_app_enabled):true,email=pref?Boolean(pref.email_enabled):notificationTypes[row.event_type].email;
      if(!inApp&&!email)continue;
      const [insert]=await db.query("INSERT INTO notifications(organization_id,recipient_id,actor_id,outbox_id,notification_type,title,message,entity_type,entity_id,case_id,in_app_enabled) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)",
        [row.organization_id,user,p.actorId||null,row.id,row.event_type,d.title,d.message,d.entityType,d.entity,d.caseId,inApp?1:0]);
      const notificationId=insert.insertId;
      if(email&&member.email)await db.query("INSERT INTO notification_outbox(organization_id,event_type,dedupe_key,payload) VALUES(?,'EMAIL_DELIVERY',?,?) ON DUPLICATE KEY UPDATE id=id",
        [row.organization_id,"email:"+notificationId,JSON.stringify({notificationId})]);
      if(inApp)delivered.push({user,role:member.role});
    }
    await db.query("UPDATE notification_outbox SET status='COMPLETED',processed_at=UTC_TIMESTAMP(),last_error=NULL WHERE id=? AND status='PROCESSING'",[row.id]);
    await db.commit();
  }catch(e){await db.rollback();throw e;}finally{db.release();}
  // The inbox is authoritative if a process or socket disconnects after commit.
  for(const {user,role} of delivered) {
    const [[member]]=await pool.query("SELECT role FROM organization_member WHERE organization_id=? AND user_id=? AND status='active'",[row.organization_id,user]);
    if(!member)continue;
    const count=await unread({id:row.organization_id,userId:user,role:member.role||role});
    io.to(room(row.organization_id,user)).emit("notification:new",{organizationId:row.organization_id});
    io.to(room(row.organization_id,user)).emit("notification:unread-count",{organizationId:row.organization_id,count});
  }
}

async function deliverEmail(row) {
  const p=parse(row.payload);
  const [[n]]=await pool.query("SELECT n.title,n.message,n.recipient_id,u.email,n.notification_type,m.role FROM notifications n JOIN `user` u ON u.id=n.recipient_id JOIN organization_member m ON m.organization_id=n.organization_id AND m.user_id=n.recipient_id AND m.status='active' WHERE n.organization_id=? AND n.id=?",[row.organization_id,p.notificationId]);
  if(!n||!n.email)return;
  const access=visibility({id:row.organization_id,userId:n.recipient_id,role:n.role});
  const [[allowed]]=await pool.query("SELECT n.id FROM notifications n WHERE n.id=? AND n.organization_id=? AND "+access.sql,[p.notificationId,row.organization_id,...access.args]);
  if(!allowed)return;
  if(["INVOICE_OVERDUE","PAYMENT_RECORDED"].includes(n.notification_type)&&!["owner","admin"].includes(n.role))return;
  const [[pref]]=await pool.query("SELECT email_enabled FROM notification_preferences WHERE organization_id=? AND user_id=(SELECT recipient_id FROM notifications WHERE id=?) AND notification_type=?",[row.organization_id,p.notificationId,n.notification_type]);
  if(pref&&!pref.email_enabled)return;
  await mailer.sendMail({from:process.env.EMAIL_USER,to:n.email,subject:n.title,text:n.message+"\n\nOpen your Firmora workspace for details."});
}

async function scheduleEvents() {
  const db=await pool.getConnection();
  try {
    await db.beginTransaction();
    // Existing reminder schedules are consumed into the notification outbox.
    for(const [table,field,kind] of [["hearing_reminders","hearing_id","HEARING_REMINDER"],["task_reminders","task_id","TASK_DEADLINE"]]) {
      const [rows]=await db.query("SELECT id,organization_id,"+field+" entity_id FROM "+table+" WHERE status IN ('PENDING','FAILED') AND remind_at<=UTC_TIMESTAMP() ORDER BY id LIMIT 100 FOR UPDATE SKIP LOCKED");
      for(const r of rows) {
        await enqueueNotification(db,{orgId:r.organization_id,type:kind,entityId:r.entity_id,key:table+":"+r.id});
        await db.query("UPDATE "+table+" SET status='SENT',sent_at=UTC_TIMESTAMP(),last_error=NULL WHERE id=?",[r.id]);
      }
    }
    const [tasks]=await db.query("SELECT t.id,t.organization_id,DATE_FORMAT(t.due_at,'%Y%m%d%H%i%s') due_key FROM tasks t LEFT JOIN notification_outbox o ON o.organization_id=t.organization_id AND o.dedupe_key=CONCAT('task-overdue:',t.id,':',DATE_FORMAT(t.due_at,'%Y%m%d%H%i%s')) WHERE t.status NOT IN ('COMPLETED','CANCELLED') AND t.due_at<UTC_TIMESTAMP() AND o.id IS NULL ORDER BY t.due_at LIMIT 100");
    for(const t of tasks)await enqueueNotification(db,{orgId:t.organization_id,type:"TASK_OVERDUE",entityId:t.id,key:"task-overdue:"+t.id+":"+t.due_key});
    const [hearings]=await db.query("SELECT h.id,h.organization_id,DATE_FORMAT(h.hearing_datetime,'%Y%m%d%H%i%s') due_key FROM hearings h LEFT JOIN notification_outbox o ON o.organization_id=h.organization_id AND o.dedupe_key=CONCAT('hearing-due:',h.id,':',DATE_FORMAT(h.hearing_datetime,'%Y%m%d%H%i%s')) WHERE h.reminder_minutes IS NULL AND h.status='SCHEDULED' AND h.hearing_datetime>UTC_TIMESTAMP() AND h.hearing_datetime<=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 DAY) AND o.id IS NULL ORDER BY h.hearing_datetime LIMIT 100");
    for(const h of hearings)await enqueueNotification(db,{orgId:h.organization_id,type:"HEARING_REMINDER",entityId:h.id,key:"hearing-due:"+h.id+":"+h.due_key});
    const [upcoming]=await db.query("SELECT t.id,t.organization_id,DATE_FORMAT(t.due_at,'%Y%m%d%H%i%s') due_key FROM tasks t LEFT JOIN notification_outbox o ON o.organization_id=t.organization_id AND o.dedupe_key=CONCAT('task-due:',t.id,':',DATE_FORMAT(t.due_at,'%Y%m%d%H%i%s')) WHERE t.reminder_minutes IS NULL AND t.status NOT IN ('COMPLETED','CANCELLED') AND t.due_at>UTC_TIMESTAMP() AND t.due_at<=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 DAY) AND o.id IS NULL ORDER BY t.due_at LIMIT 100");
    for(const t of upcoming)await enqueueNotification(db,{orgId:t.organization_id,type:"TASK_DEADLINE",entityId:t.id,key:"task-due:"+t.id+":"+t.due_key});
    const [invoices]=await db.query("SELECT i.id,i.organization_id FROM invoices i LEFT JOIN notification_outbox o ON o.organization_id=i.organization_id AND o.dedupe_key=CONCAT('invoice-overdue:',i.id) WHERE i.lifecycle_status='ISSUED' AND i.due_date<DATE(UTC_TIMESTAMP()+INTERVAL 330 MINUTE) AND i.total_amount>COALESCE((SELECT SUM(p.payment_amount) FROM payments p WHERE p.invoice_id=i.id AND p.status='RECORDED'),0) AND o.id IS NULL ORDER BY i.due_date LIMIT 100");
    for(const i of invoices)await enqueueNotification(db,{orgId:i.organization_id,type:"INVOICE_OVERDUE",entityId:i.id,key:"invoice-overdue:"+i.id});
    await db.commit();
  }catch(e){await db.rollback();throw e;}finally{db.release();}
}

export function startNotificationWorker(io) {
  let scanning=false,processing=false,mailing=false;
  const scan=async()=>{if(scanning)return;scanning=true;try{await scheduleEvents();}catch(e){console.error("Notification schedule:",e.message);}finally{scanning=false;}};
  const drain=async(emailOnly)=>{
    if(emailOnly?mailing:processing)return;
    if(emailOnly)mailing=true;else processing=true;
    try{
      await pool.query("UPDATE notification_outbox SET status=IF(retry_count>=5,'FAILED','PENDING'),next_retry_at=UTC_TIMESTAMP() WHERE status='PROCESSING' AND processing_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 15 MINUTE)");
      const [rows]=await pool.query("SELECT * FROM notification_outbox WHERE status='PENDING' AND (next_retry_at IS NULL OR next_retry_at<=UTC_TIMESTAMP()) AND event_type "+(emailOnly?"=":"<>")+" 'EMAIL_DELIVERY' ORDER BY id LIMIT 100");
      for(const row of rows) {
        const [claim]=await pool.query("UPDATE notification_outbox SET status='PROCESSING',processing_at=UTC_TIMESTAMP(),retry_count=retry_count+1 WHERE id=? AND status='PENDING'",[row.id]);
        if(!claim.affectedRows)continue;
        try{
          if(emailOnly){
            await deliverEmail(row);
            await pool.query("UPDATE notification_outbox SET status='COMPLETED',processed_at=UTC_TIMESTAMP(),last_error=NULL WHERE id=?",[row.id]);
          } else await processEvent(row,io);
        }catch(e){
          await pool.query("UPDATE notification_outbox SET status=IF(retry_count>=5,'FAILED','PENDING'),next_retry_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 MINUTE),last_error=? WHERE id=? AND status='PROCESSING'",[String(e.message).slice(0,500),row.id]);
        }
      }
    }catch(e){console.error("Notification outbox:",e.message);}
    finally{if(emailOnly)mailing=false;else processing=false;}
  };
  void scan();
  const schedule=cron.schedule("* * * * *",scan,{noOverlap:true});
  const timer=setInterval(()=>{void drain(false);void drain(true);},2000);
  timer.unref();
  return {stop(){schedule.stop();clearInterval(timer);}};
}
