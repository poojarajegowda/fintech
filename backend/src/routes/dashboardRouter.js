import express from "express";
import pool from "../config/db.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

const home = express.Router();
const workspace = express.Router();
home.use(authMiddleware);
workspace.use(authMiddleware);
const privileged = role => ["owner", "admin"].includes(role);
const query = async (sql, args = []) => (await pool.query(sql, args))[0];
const number = value => Number(value || 0);
const today = "DATE(UTC_TIMESTAMP() + INTERVAL 330 MINUTE)";
// Calendar boundaries are expressed in UTC for the firm's default Asia/Kolkata timezone.
const day = "(UTC_TIMESTAMP() + INTERVAL 330 MINUTE)";
const start = "(TIMESTAMP(DATE(" + day + ")) - INTERVAL 330 MINUTE)";
const week = "(" + start + " - INTERVAL WEEKDAY(" + day + ") DAY)";
const caseScope = (o, alias = "c") => privileged(o.role) ? ["1=1", []] : [
  `(${alias}.created_by_user_id=? OR ${alias}.assigned_to_user_id=? OR EXISTS
    (SELECT 1 FROM case_assignments ca WHERE ca.organization_id=${alias}.organization_id AND ca.case_id=${alias}.id AND ca.user_id=? AND ca.is_active=1))`,
  [o.userId,o.userId,o.userId]
];
const taskScope = o => privileged(o.role) ? ["1=1",[]] : ["(t.assigned_to=? OR t.created_by=? OR EXISTS(SELECT 1 FROM case_assignments ca WHERE ca.organization_id=t.organization_id AND ca.case_id=t.case_id AND ca.user_id=? AND ca.is_active=1))",[o.userId,o.userId,o.userId]];
const hearingScope = o => privileged(o.role) ? ["1=1",[]] : ["(h.assigned_to=? OR EXISTS(SELECT 1 FROM case_assignments ca WHERE ca.organization_id=h.organization_id AND ca.case_id=h.case_id AND ca.user_id=? AND ca.is_active=1))",[o.userId,o.userId]];
const getOrg = async (req,res,next) => {
  const id=Number(req.params.id);
  if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({message:"Invalid organization."});
  const [m]=await query("SELECT role FROM organization_member WHERE organization_id=? AND user_id=? AND status='active' LIMIT 1",[id,req.loggedInUser.id]);
  if(!m)return res.status(403).json({message:"Organization access denied."});
  req.dashboardOrg={id,role:m.role,userId:req.loggedInUser.id};next();
};
const safe = fn => async(req,res,next)=>{try{await fn(req,res,next);}catch(e){console.error("Dashboard request:",e.message);res.status(500).json({message:"Unable to load this dashboard section."});}};
workspace.use("/:id/dashboard",safe(getOrg));
workspace.use("/:id/analytics",safe(getOrg));
workspace.use("/:id/dashboard",(req,res,next)=>req.dashboardOrg.role==="owner"?next():res.status(403).json({message:"The organisation dashboard is available to the owner only."}));
const finance = (req,res,next)=>privileged(req.dashboardOrg.role)?next():res.status(403).json({message:"Financial and organisation reports require owner or admin access."});
const send = fn => safe(async(req,res)=>res.json({data:await fn(req.dashboardOrg,req)}));
async function summary(o) {
  const [cs,cp]=caseScope(o),[ts,tp]=taskScope(o),[hs,hp]=hearingScope(o);
  const [[c],[t],[h],[cl]]=await Promise.all([
    query(`SELECT SUM(c.status='ACTIVE') active,SUM(c.status='CLOSED') closed FROM cases c WHERE c.organization_id=? AND ${cs}`,[o.id,...cp]),
    query(`SELECT SUM(t.status NOT IN ('COMPLETED','CANCELLED')) pending,SUM(t.status NOT IN ('COMPLETED','CANCELLED') AND t.due_at<UTC_TIMESTAMP()) overdue FROM tasks t WHERE t.organization_id=? AND ${ts}`,[o.id,...tp]),
    query(`SELECT SUM(h.status='SCHEDULED' AND h.hearing_datetime>=${week} AND h.hearing_datetime<${week}+INTERVAL 7 DAY) week_count FROM hearings h WHERE h.organization_id=? AND ${hs}`,[o.id,...hp]),
    query("SELECT COUNT(*) total FROM clients WHERE organization_id=? AND status='ACTIVE'",[o.id])
  ]);
  return {clients:number(cl.total),activeCases:number(c.active),closedCases:number(c.closed),pendingTasks:number(t.pending),overdueTasks:number(t.overdue),hearingsWeek:number(h.week_count)};
}
async function distribution(o) {
 const [scope,p]=caseScope(o);
 return query(`SELECT s.id,s.stage_name,s.case_type,COUNT(*) count FROM cases c JOIN case_stages s ON s.id=c.current_stage_id AND s.organization_id=c.organization_id WHERE c.organization_id=? AND c.status='ACTIVE' AND ${scope} GROUP BY s.id,s.stage_name,s.case_type,s.stage_order ORDER BY s.stage_order,s.stage_name`,[o.id,...p]);
}
async function workload(o) {
 return query(`SELECT u.id,CONCAT_WS(' ',u.first_name,u.last_name) name,
 (SELECT COUNT(DISTINCT a.case_id) FROM case_assignments a JOIN cases c ON c.id=a.case_id AND c.organization_id=a.organization_id WHERE a.organization_id=m.organization_id AND a.user_id=m.user_id AND a.is_active=1 AND c.status IN ('ACTIVE','ON_HOLD')) cases,
 (SELECT COUNT(*) FROM tasks t WHERE t.organization_id=m.organization_id AND t.assigned_to=m.user_id AND t.status NOT IN ('COMPLETED','CANCELLED')) tasks
 FROM organization_member m JOIN \`user\` u ON u.id=m.user_id WHERE m.organization_id=? AND m.status='active' ORDER BY cases DESC,tasks DESC LIMIT 50`,[o.id]);
}
async function financials(o,range={}) {
 const p=[o.id],filter=range.from&&range.to?" AND i.invoice_date BETWEEN ? AND ?":"";
 if(filter)p.push(range.from,range.to);
 const base=` FROM invoices i LEFT JOIN (SELECT invoice_id,SUM(payment_amount) paid FROM payments WHERE status='RECORDED' GROUP BY invoice_id) p ON p.invoice_id=i.id WHERE i.organization_id=? AND i.lifecycle_status='ISSUED' ${filter}`;
 const paymentFilter=range.from&&range.to?" AND p.payment_date BETWEEN ? AND ?":"";
 const paymentParams=filter?[o.id,range.from,range.to]:[o.id];
 const [totals,billed,received]=await Promise.all([
 query("SELECT COALESCE(SUM(i.total_amount),0) billed,COALESCE(SUM(GREATEST(i.total_amount-COALESCE(p.paid,0),0)),0) outstanding"+base,p),
 query("SELECT DATE_FORMAT(i.invoice_date,'%Y-%m') month,SUM(i.total_amount) billed"+base+" GROUP BY month ORDER BY month",p),
 query("SELECT DATE_FORMAT(p.payment_date,'%Y-%m') month,SUM(p.payment_amount) received FROM payments p JOIN invoices i ON i.id=p.invoice_id AND i.organization_id=p.organization_id WHERE i.organization_id=? AND i.lifecycle_status='ISSUED' AND p.status='RECORDED'"+paymentFilter+" GROUP BY month ORDER BY month",paymentParams)
 ]);
 const months=new Map();
 for(const r of billed)months.set(r.month,{month:r.month,billed:number(r.billed),received:0});
 for(const r of received){const m=months.get(r.month)||{month:r.month,billed:0,received:0};m.received=number(r.received);months.set(r.month,m);}
 return {billed:number(totals[0].billed),received:received.reduce((n,r)=>n+number(r.received),0),outstanding:number(totals[0].outstanding),months:[...months.values()].sort((a,b)=>a.month.localeCompare(b.month))};
}
async function hearings(o) {
 const [s,p]=hearingScope(o);
 return query(`SELECT h.id,h.title,h.hearing_datetime,h.assigned_to,c.case_number,c.id case_id,cl.client_name FROM hearings h JOIN cases c ON c.id=h.case_id AND c.organization_id=h.organization_id JOIN clients cl ON cl.id=c.client_id WHERE h.organization_id=? AND h.status='SCHEDULED' AND h.hearing_datetime>=UTC_TIMESTAMP() AND ${s} ORDER BY h.hearing_datetime LIMIT 8`,[o.id,...p]);
}
async function attention(o) {
 const [ts,tp]=taskScope(o),[hs,hp]=hearingScope(o);
 const [[t],[h],[q],[i],[c]]=await Promise.all([
 query(`SELECT COUNT(*) n FROM tasks t WHERE t.organization_id=? AND t.status NOT IN ('COMPLETED','CANCELLED') AND t.due_at<UTC_TIMESTAMP() AND ${ts}`,[o.id,...tp]),
 query(`SELECT COUNT(*) n FROM hearings h WHERE h.organization_id=? AND h.status='SCHEDULED' AND h.hearing_datetime>=UTC_TIMESTAMP() AND h.hearing_datetime<UTC_TIMESTAMP()+INTERVAL 24 HOUR AND ${hs}`,[o.id,...hp]),
 query("SELECT COUNT(*) n FROM quotations WHERE organization_id=? AND status='SENT'",[o.id]),
 query("SELECT COUNT(*) n FROM invoices i WHERE i.organization_id=? AND i.lifecycle_status='ISSUED' AND i.due_date<"+today+" AND i.total_amount>COALESCE((SELECT SUM(p.payment_amount) FROM payments p WHERE p.invoice_id=i.id AND p.status='RECORDED'),0)",[o.id]),
 query("SELECT COUNT(*) n FROM cases WHERE organization_id=? AND status='ACTIVE' AND assigned_to_user_id IS NULL",[o.id])
 ]);
 return {overdueTasks:number(t.n),hearings24h:number(h.n),pendingApprovals:number(q.n),overdueInvoices:number(i.n),unassignedCases:number(c.n)};
}
workspace.get("/:id/dashboard/summary",send(summary));
workspace.get("/:id/dashboard/case-distribution",send(distribution));
workspace.get("/:id/dashboard/workload",finance,send(workload));
workspace.get("/:id/dashboard/financials",finance,send(o=>financials(o)));
workspace.get("/:id/dashboard/upcoming-hearings",send(hearings));
workspace.get("/:id/dashboard/attention",finance,send(attention));
workspace.get("/:id/dashboard/deadlines",send(o=>{
 const [scope,p]=taskScope(o);
 return query(`SELECT t.id,t.title,t.due_at,c.case_number FROM tasks t JOIN cases c ON c.id=t.case_id AND c.organization_id=t.organization_id WHERE t.organization_id=? AND t.status NOT IN ('COMPLETED','CANCELLED') AND t.due_at>=UTC_TIMESTAMP() AND ${scope} ORDER BY t.due_at LIMIT 8`,[o.id,...p]);
}));
workspace.get("/:id/dashboard/finance-queue",finance,send(async o=>{
 const [quotes,invoices]=await Promise.all([
 query("SELECT id,quotation_number,status FROM quotations WHERE organization_id=? AND status='SENT' ORDER BY updated_at DESC LIMIT 8",[o.id]),
 query("SELECT i.id,i.invoice_number,i.due_date,GREATEST(i.total_amount-COALESCE((SELECT SUM(p.payment_amount) FROM payments p WHERE p.invoice_id=i.id AND p.status='RECORDED'),0),0) balance FROM invoices i WHERE i.organization_id=? AND i.lifecycle_status='ISSUED' AND i.total_amount>COALESCE((SELECT SUM(p.payment_amount) FROM payments p WHERE p.invoice_id=i.id AND p.status='RECORDED'),0) ORDER BY i.due_date LIMIT 8",[o.id])
 ]);return {quotes,invoices};
}));
workspace.get("/:id/dashboard/recent-activity",finance,send(o=>query("SELECT a.id,a.action,a.case_id,a.created_at,c.case_number,CONCAT_WS(' ',u.first_name,u.last_name) actor FROM case_activity a JOIN cases c ON c.id=a.case_id AND c.organization_id=a.organization_id LEFT JOIN \`user\` u ON u.id=a.actor_user_id WHERE a.organization_id=? ORDER BY a.created_at DESC,a.id DESC LIMIT 8",[o.id])));
const validDate = v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
workspace.get("/:id/analytics/:report",finance,safe(async(req,res)=>{
 const o=req.dashboardOrg,{report}=req.params;
 const now=new Date(Date.now()+330*60000),to=req.query.to||now.toISOString().slice(0,10),from=req.query.from||new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-5,1)).toISOString().slice(0,10);
 if(!validDate(from)||!validDate(to)||from>to)return res.status(400).json({message:"Enter a valid date range."});
 const type=typeof req.query.case_type==="string"?req.query.case_type.slice(0,100):"", stage=Number(req.query.stage)||0,employee=Number(req.query.employee)||0;
 const filters=["c.organization_id=?"],p=[o.id];
 if(type){filters.push("c.case_type=?");p.push(type);}
 if(stage>0){filters.push("c.current_stage_id=?");p.push(stage);}
 if(employee>0){filters.push("EXISTS(SELECT 1 FROM case_assignments a WHERE a.organization_id=c.organization_id AND a.case_id=c.id AND a.user_id=? AND a.is_active=1)");p.push(employee);}
 const where=filters.join(" AND ");
 let data;
 if(report==="overview"){
  const [[current],[closed]]=await Promise.all([
   query(`SELECT SUM(c.status='ACTIVE') active,SUM(DATE(c.created_at + INTERVAL 330 MINUTE) BETWEEN ? AND ?) opened FROM cases c WHERE ${where}`,[from,to,...p]),
   query(`SELECT COUNT(*) closed,ROUND(AVG(TIMESTAMPDIFF(SECOND,c.created_at,h.changed_at)/86400),1) avg_days FROM case_status_history h JOIN cases c ON c.id=h.case_id AND c.organization_id=h.organization_id WHERE ${where} AND h.new_status='CLOSED' AND DATE(h.changed_at + INTERVAL 330 MINUTE) BETWEEN ? AND ?`,[...p,from,to])
  ]);
  data={active:number(current.active),opened:number(current.opened),closed:number(closed.closed),avgDays:number(closed.avg_days)};
 }
 else if(report==="cases"){
  const [opened,changes]=await Promise.all([
   query(`SELECT DATE_FORMAT(c.created_at + INTERVAL 330 MINUTE,'%Y-%m') month,COUNT(*) opened FROM cases c WHERE ${where} AND DATE(c.created_at + INTERVAL 330 MINUTE) BETWEEN ? AND ? GROUP BY month`,[...p,from,to]),
   query(`SELECT DATE_FORMAT(h.changed_at + INTERVAL 330 MINUTE,'%Y-%m') month,SUM(h.new_status='CLOSED') closed,SUM(h.old_status='CLOSED' AND h.new_status='ACTIVE') reopened FROM case_status_history h JOIN cases c ON c.id=h.case_id AND c.organization_id=h.organization_id WHERE ${where} AND DATE(h.changed_at + INTERVAL 330 MINUTE) BETWEEN ? AND ? GROUP BY month`,[...p,from,to])
  ]);
  const months=new Map(opened.map(r=>[r.month,{month:r.month,opened:number(r.opened),closed:0,reopened:0}]));
  for(const r of changes){const m=months.get(r.month)||{month:r.month,opened:0,closed:0,reopened:0};m.closed=number(r.closed);m.reopened=number(r.reopened);months.set(r.month,m);}
  data=[...months.values()].sort((a,b)=>a.month.localeCompare(b.month));
 }
 else if(report==="stage-distribution")data=await query(`SELECT s.id,s.stage_name,COUNT(*) count FROM cases c JOIN case_stages s ON s.id=c.current_stage_id AND s.organization_id=c.organization_id WHERE ${where} AND DATE(c.created_at + INTERVAL 330 MINUTE) BETWEEN ? AND ? GROUP BY s.id,s.stage_name,s.stage_order ORDER BY s.stage_order`,[...p,from,to]);
 else if(report==="stages")data=await query(`WITH spans AS (
   SELECT h.case_id,h.new_stage_id,h.changed_at,LEAD(h.changed_at) OVER(PARTITION BY h.case_id ORDER BY h.changed_at,h.id) next_at
   FROM case_stage_history h WHERE h.organization_id=?
 ) SELECT s.stage_name,COUNT(*) transitions,ROUND(SUM(GREATEST(0,TIMESTAMPDIFF(SECOND,GREATEST(x.changed_at,CAST(? AS DATETIME)-INTERVAL 330 MINUTE),LEAST(COALESCE(x.next_at,UTC_TIMESTAMP()),CAST(? AS DATETIME)+INTERVAL 1 DAY-INTERVAL 330 MINUTE))))/86400,2) days
 FROM spans x JOIN cases c ON c.id=x.case_id JOIN case_stages s ON s.id=x.new_stage_id AND s.organization_id=c.organization_id
 WHERE ${where} AND x.changed_at<CAST(? AS DATETIME)+INTERVAL 1 DAY-INTERVAL 330 MINUTE AND COALESCE(x.next_at,UTC_TIMESTAMP())>CAST(? AS DATETIME)-INTERVAL 330 MINUTE GROUP BY s.id,s.stage_name,s.stage_order ORDER BY s.stage_order`,[o.id,from,to,...p,to,from]);
 else if(report==="hearings")data=await query(`SELECT h.status,COUNT(*) count FROM hearings h JOIN cases c ON c.id=h.case_id AND c.organization_id=h.organization_id WHERE ${where} AND DATE(h.hearing_datetime + INTERVAL 330 MINUTE) BETWEEN ? AND ? GROUP BY h.status`,[...p,from,to]);
 else if(report==="tasks")data=await query(`SELECT t.status,COUNT(*) count FROM tasks t JOIN cases c ON c.id=t.case_id AND c.organization_id=t.organization_id WHERE ${where} AND DATE(t.due_at + INTERVAL 330 MINUTE) BETWEEN ? AND ? GROUP BY t.status`,[...p,from,to]);
 else if(report==="financials")data=await financials(o,{from,to});
 else if(report==="employees")data=await query(`SELECT u.id,CONCAT_WS(' ',u.first_name,u.last_name) name,
 (SELECT COUNT(DISTINCT a.case_id) FROM case_assignments a JOIN cases c ON c.id=a.case_id AND c.organization_id=a.organization_id WHERE ${where} AND a.user_id=m.user_id AND a.is_active=1 AND c.status IN ('ACTIVE','ON_HOLD') AND DATE(c.created_at + INTERVAL 330 MINUTE) BETWEEN ? AND ?) cases,
 (SELECT COUNT(*) FROM tasks t JOIN cases c ON c.id=t.case_id AND c.organization_id=t.organization_id WHERE ${where} AND t.assigned_to=m.user_id AND t.status NOT IN ('COMPLETED','CANCELLED') AND DATE(t.due_at + INTERVAL 330 MINUTE) BETWEEN ? AND ?) tasks
 FROM organization_member m JOIN \`user\` u ON u.id=m.user_id WHERE m.organization_id=? AND m.status='active' ${employee>0?"AND m.user_id=?":""} ORDER BY cases DESC,tasks DESC`,[...p,from,to,...p,from,to,o.id,...(employee>0?[employee]:[])]);
 else if(report==="clients")data=await query(`SELECT cl.client_name,COUNT(c.id) count FROM cases c JOIN clients cl ON cl.id=c.client_id AND cl.organization_id=c.organization_id WHERE ${where} AND DATE(c.created_at) BETWEEN ? AND ? GROUP BY cl.id,cl.client_name ORDER BY count DESC`,[...p,from,to]);
 else if(report==="quotations")data=await query("SELECT status,COUNT(*) count FROM quotations WHERE organization_id=? AND DATE(created_at) BETWEEN ? AND ? GROUP BY status",[o.id,from,to]);
 else if(report==="ageing")data=await query("SELECT CASE WHEN DATEDIFF("+today+",i.due_date)<=0 THEN 'Current' WHEN DATEDIFF("+today+",i.due_date)<=30 THEN '1–30 days' WHEN DATEDIFF("+today+",i.due_date)<=60 THEN '31–60 days' ELSE '61+ days' END bucket,SUM(GREATEST(i.total_amount-COALESCE(p.paid,0),0)) balance FROM invoices i LEFT JOIN (SELECT invoice_id,SUM(payment_amount) paid FROM payments WHERE status='RECORDED' GROUP BY invoice_id) p ON p.invoice_id=i.id WHERE i.organization_id=? AND i.lifecycle_status='ISSUED' AND i.invoice_date BETWEEN ? AND ? GROUP BY bucket",[o.id,from,to]);
 else return res.status(404).json({message:"Unknown report."});
 res.json({data,range:{from,to}});
}));
home.get("/organizations",safe(async(req,res)=>{
 const orgs=await query("SELECT o.id,o.name,m.role,(SELECT COUNT(*) FROM organization_member x WHERE x.organization_id=o.id AND x.status='active') members FROM organization o JOIN organization_member m ON m.organization_id=o.id WHERE m.user_id=? AND m.status='active' ORDER BY o.name",[req.loggedInUser.id]);
 const data=await Promise.all(orgs.map(async o=>({...o,summary:await summary({id:o.id,role:o.role,userId:req.loggedInUser.id})})));
 res.json({data});
}));
async function personal(req) {
 return query("SELECT o.id,o.name,m.role FROM organization o JOIN organization_member m ON m.organization_id=o.id WHERE m.user_id=? AND m.status='active'",[req.loggedInUser.id]);
}
home.get("/summary",safe(async(req,res)=>{
 const orgs=await personal(req);let activeCases=0,tasksToday=0,upcomingHearings=0,overdueTasks=0;const u=req.loggedInUser.id;
 for(const o of orgs){
 const [[c],[t],[h]]=await Promise.all([
 query("SELECT COUNT(DISTINCT c.id) n FROM cases c JOIN case_assignments a ON a.case_id=c.id AND a.organization_id=c.organization_id WHERE c.organization_id=? AND a.user_id=? AND a.is_active=1 AND c.status='ACTIVE'",[o.id,u]),
 query("SELECT SUM(due_at>="+start+" AND due_at<"+start+"+INTERVAL 1 DAY) today,SUM(due_at<UTC_TIMESTAMP()) overdue FROM tasks WHERE organization_id=? AND assigned_to=? AND status NOT IN ('COMPLETED','CANCELLED')",[o.id,u]),
 query("SELECT COUNT(*) n FROM hearings WHERE organization_id=? AND assigned_to=? AND status='SCHEDULED' AND hearing_datetime>=UTC_TIMESTAMP() AND hearing_datetime<UTC_TIMESTAMP()+INTERVAL 7 DAY",[o.id,u])]);
 activeCases+=number(c.n);tasksToday+=number(t.today);overdueTasks+=number(t.overdue);upcomingHearings+=number(h.n);
 }
 res.json({data:{activeCases,tasksToday,upcomingHearings,overdueTasks}});
}));
home.get("/schedule",safe(async(req,res)=>{
 const orgs=await personal(req),u=req.loggedInUser.id,events=[];
 for(const o of orgs){
 const [h,t]=await Promise.all([
 query("SELECT id,title,hearing_datetime time FROM hearings WHERE organization_id=? AND assigned_to=? AND status='SCHEDULED' AND hearing_datetime>="+start+" AND hearing_datetime<"+start+"+INTERVAL 1 DAY",[o.id,u]),
 query("SELECT id,title,due_at time FROM tasks WHERE organization_id=? AND assigned_to=? AND status NOT IN ('COMPLETED','CANCELLED') AND due_at>="+start+" AND due_at<"+start+"+INTERVAL 1 DAY",[o.id,u])]);
 events.push(...h.map(x=>({...x,type:"Hearing",organization:o.name,organizationId:o.id})),...t.map(x=>({...x,type:"Task",organization:o.name,organizationId:o.id})));
 }
 res.json({data:events.sort((a,b)=>new Date(a.time)-new Date(b.time))});
}));
home.get("/deadlines",safe(async(req,res)=>{
 const orgs=await personal(req),data=[];
 for(const o of orgs){
  const rows=await query("SELECT id,title,due_at FROM tasks WHERE organization_id=? AND assigned_to=? AND status NOT IN ('COMPLETED','CANCELLED') AND due_at>=UTC_TIMESTAMP() ORDER BY due_at LIMIT 5",[o.id,req.loggedInUser.id]);
  data.push(...rows.map(r=>({...r,organization:o.name,organizationId:o.id})));
 }
 res.json({data:data.sort((a,b)=>new Date(a.due_at)-new Date(b.due_at)).slice(0,8)});
}));
home.get("/invitations",safe(async(req,res)=>{
 const data=await query("SELECT o.id,o.name,m.role FROM organization_member m JOIN organization o ON o.id=m.organization_id JOIN \`user\` u ON LOWER(u.email) COLLATE utf8mb4_unicode_ci=LOWER(m.invite_email) COLLATE utf8mb4_unicode_ci WHERE u.id=? AND m.status='pending' AND m.invitation_expires_at>UTC_TIMESTAMP()",[req.loggedInUser.id]);
 res.json({data});
}));
home.get("/recent-cases",safe(async(req,res)=>{
 const orgs=await personal(req), ids=String(req.query.ids||"").split(",").map(Number).filter(n=>Number.isSafeInteger(n)&&n>0).slice(0,20),data=[];
 if(ids.length)for(const o of orgs){
   const [scope,p]=caseScope({...o,userId:req.loggedInUser.id});
   data.push(...await query(`SELECT c.id,c.case_number,c.case_title,c.organization_id FROM cases c WHERE c.organization_id=? AND c.id IN (?) AND ${scope}`,[o.id,ids,...p]).then(rows=>rows.map(c=>({...c,organization:o.name}))));
 }
 res.json({data:data.sort((a,b)=>ids.indexOf(a.id)-ids.indexOf(b.id))});
}));
home.get("/search",safe(async(req,res)=>{
 const term=typeof req.query.q==="string"?req.query.q.trim().slice(0,100):"";
 if(term.length<2)return res.json({data:[]});
 const orgs=await personal(req),data=[],like="%"+term.replace(/[\\%_]/g,"\\$&")+"%";
 for(const o of orgs){
   const [cs,cp]=caseScope({...o,userId:req.loggedInUser.id}),[ts,tp]=taskScope({...o,userId:req.loggedInUser.id});
   const [cases,clients,tasks]=await Promise.all([
    query(`SELECT c.id,c.case_number label FROM cases c WHERE c.organization_id=? AND (c.case_number LIKE ? OR c.case_title LIKE ?) AND ${cs} LIMIT 5`,[o.id,like,like,...cp]),
    query("SELECT id,client_name label FROM clients WHERE organization_id=? AND status='ACTIVE' AND client_name LIKE ? LIMIT 5",[o.id,like]),
    query(`SELECT t.id,t.title label FROM tasks t WHERE t.organization_id=? AND t.title LIKE ? AND ${ts} LIMIT 5`,[o.id,like,...tp])
   ]);
   for(const [type,rows] of [["case",cases],["client",clients],["task",tasks]])data.push(...rows.map(x=>({...x,type,organizationId:o.id,organization:o.name})));
 }
 res.json({data:data.slice(0,30)});
}));
export { home as homeRouter, workspace as dashboardRouter };
