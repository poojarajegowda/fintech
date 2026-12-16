import { enqueueNotification } from "../services/notificationEvents.js";
import pool from "../config/db.js";
import transporter from "../config/email.js";

const id = (v) => { const n=Number(v); return Number.isSafeInteger(n)&&n>0?n:null; };
const text = (v,max=4000) => typeof v==="string"?v.trim().slice(0,max):"";
const utc = (v) => { const d=new Date(v); return Number.isNaN(d.getTime())?null:d.toISOString().slice(0,19).replace("T"," "); };
const iso = (c) => "DATE_FORMAT("+c+", '%Y-%m-%dT%H:%i:%s.000Z')";
const admin = (r) => ["owner","admin"].includes(r);
const statuses=["PENDING","IN_PROGRESS","UNDER_REVIEW","COMPLETED","ON_HOLD","CANCELLED"];
const priorities=["LOW","MEDIUM","HIGH","URGENT"];
const select = "SELECT t.id,t.organization_id,t.case_id,t.hearing_id,t.title,t.description,t.assigned_to,t.priority,t.status,t.start_date,"+
  iso("t.due_at")+" due_at,t.reminder_minutes,"+iso("t.completed_at")+" completed_at,"+iso("t.created_at")+" created_at,"+iso("t.updated_at")+" updated_at,"+
  "c.case_number,c.case_title,cl.client_name,h.title hearing_title,a.first_name assigned_first_name,a.last_name assigned_last_name,a.email assigned_email,t.created_by,"+
  "(t.status NOT IN ('COMPLETED','CANCELLED') AND t.due_at<UTC_TIMESTAMP()) is_overdue FROM tasks t "+
  "JOIN cases c ON c.organization_id=t.organization_id AND c.id=t.case_id JOIN clients cl ON cl.organization_id=c.organization_id AND cl.id=c.client_id "+
  "JOIN \`user\` a ON a.id=t.assigned_to LEFT JOIN hearings h ON h.organization_id=t.organization_id AND h.id=t.hearing_id";
const fail=(e,res,op)=>{console.error(op+" failed:",e.message);return res.status(500).json({message:"Unable to complete this task request right now."});};
const readTask=async(org,tid,db=pool)=>{const [r]=await db.query(select+" WHERE t.organization_id=? AND t.id=? LIMIT 1",[org,tid]);return r[0]||null;};
const access=async(db,org,tid)=>{
 const [rows]=await db.query("SELECT t.assigned_to,t.created_by,c.created_by_user_id,c.assigned_to_user_id,EXISTS(SELECT 1 FROM case_assignments ca WHERE ca.organization_id=t.organization_id AND ca.case_id=t.case_id AND ca.user_id=? AND ca.is_active=1) case_assigned FROM tasks t JOIN cases c ON c.organization_id=t.organization_id AND c.id=t.case_id WHERE t.organization_id=? AND t.id=? LIMIT 1",[org.userId,org.id,tid]);
 const a=rows[0];if(a)a.case_assigned=Boolean(a.case_assigned)||String(a.created_by_user_id)===String(org.userId)||String(a.assigned_to_user_id)===String(org.userId);return a||null;
};
const visible=(o,t)=>admin(o.role)||String(t.assigned_to)===String(o.userId)||String(t.created_by)===String(o.userId)||t.case_assigned;
const manage=(o,t)=>admin(o.role)||String(t.created_by)===String(o.userId)||t.case_assigned;
const addHistory=async(db,o,t,action,oldV,newV,u)=>{
 await db.query("INSERT INTO task_history(organization_id,task_id,action,old_values,new_values,changed_by) VALUES(?,?,?,?,?,?)",[o,t,action,oldV?JSON.stringify(oldV):null,newV?JSON.stringify(newV):null,u]);
 if(action==="CREATED" || action==="REASSIGNED") await enqueueNotification(db,{orgId:o,type:"TASK_ASSIGNED",entityId:t,actorId:u,recipientId:newV?.assigned_to||null});
 };
const member=async(db,o,u)=>{const [r]=await db.query("SELECT user_id FROM organization_member WHERE organization_id=? AND user_id=? AND status='active' LIMIT 1",[o,u]);return r.length>0;};
const reminder=async(db,{org,task,user,due,minutes})=>{if(!minutes)return;const d=new Date(String(due).replace(" ","T")+(String(due).endsWith("Z")?"":"Z"));const when=new Date(Math.max(Date.now(),d.getTime()-minutes*60000));await db.query("INSERT INTO task_reminders(organization_id,task_id,user_id,remind_at,status) VALUES(?,?,?,?,'PENDING')",[org,task,user,when.toISOString().slice(0,19).replace("T"," ")]);};
const parse=(b)=>{
 const title=text(b?.title,200),caseId=id(b?.case_id),assignee=id(b?.assigned_to),due=utc(b?.due_at),start=b?.start_date?String(b.start_date):null;
 const priority=text(b?.priority||"MEDIUM",20).toUpperCase(),rem=b?.reminder_minutes===""||b?.reminder_minutes==null?null:Number(b.reminder_minutes),hearing=b?.hearing_id?id(b.hearing_id):null;
 if(!title)return{error:"Enter a task title."};if(!caseId)return{error:"Select a case for this task."};if(!assignee)return{error:"Select an active organization employee."};if(!due)return{error:"Enter a valid deadline."};
 if(start&&(!/^\d{4}-\d{2}-\d{2}$/.test(start)||start>due.slice(0,10)))return{error:"Enter a start date on or before the due date."};
 if(!priorities.includes(priority))return{error:"Select a valid priority."};if(rem!==null&&![60,1440,10080].includes(rem))return{error:"Select a supported reminder interval."};if(b?.hearing_id&&!hearing)return{error:"Select a valid hearing."};
 return{v:{title,case_id:caseId,hearing_id:hearing,assigned_to:assignee,due_at:due,start_date:start||null,description:text(b.description)||null,priority,status:text(b.status||"PENDING",30).toUpperCase(),reminder_minutes:rem}};
};
const relations=async(db,o,t)=>{
 const [c]=await db.query("SELECT status FROM cases WHERE organization_id=? AND id=? LIMIT 1",[o.id,t.case_id]);if(!c.length)return"Select a case in this organization.";
 if(!await member(db,o.id,t.assigned_to))return"The assignee must be an active organization member.";
 if(t.hearing_id){const [h]=await db.query("SELECT id FROM hearings WHERE organization_id=? AND case_id=? AND id=? LIMIT 1",[o.id,t.case_id,t.hearing_id]);if(!h.length)return"Select a hearing associated with the selected case.";}
 return null;
};
const list=async(req,res,{mine=false,caseId=null}={})=>{
 const o=req.clientOrganization,search=text(req.query.search,120),status=text(req.query.status,30).toUpperCase(),priority=text(req.query.priority,20).toUpperCase(),assigned=req.query.assigned_to?id(req.query.assigned_to):null;
 const where=["t.organization_id=?"],p=[o.id];
 if(mine||!admin(o.role)){where.push("(t.assigned_to=? OR t.created_by=? OR EXISTS(SELECT 1 FROM case_assignments ca WHERE ca.organization_id=t.organization_id AND ca.case_id=t.case_id AND ca.user_id=? AND ca.is_active=1))");p.push(o.userId,o.userId,o.userId);}
 if(mine){where.push("t.assigned_to=?");p.push(o.userId);}if(caseId){where.push("t.case_id=?");p.push(caseId);}
 if(req.query.case_id&&!id(req.query.case_id))return res.status(400).json({message:"Case filter is invalid."});if(!caseId&&req.query.case_id){where.push("t.case_id=?");p.push(id(req.query.case_id));}
 if(assigned){where.push("t.assigned_to=?");p.push(assigned);}if(req.query.assigned_to&&!assigned)return res.status(400).json({message:"Employee filter is invalid."});
 if(status&&status!=="ALL"&&status!=="OVERDUE"){if(!statuses.includes(status))return res.status(400).json({message:"Task status filter is invalid."});where.push("t.status=?");p.push(status);}else if(status==="OVERDUE")where.push("t.status NOT IN ('COMPLETED','CANCELLED') AND t.due_at<UTC_TIMESTAMP()");
 if(priority&&priority!=="ALL"){if(!priorities.includes(priority))return res.status(400).json({message:"Priority filter is invalid."});where.push("t.priority=?");p.push(priority);}
 const view=text(req.query.view,20).toLowerCase();if(view==="today")where.push("DATE(t.due_at)=UTC_DATE()");if(view==="upcoming")where.push("t.status NOT IN ('COMPLETED','CANCELLED') AND t.due_at>=UTC_TIMESTAMP() AND t.due_at<DATE_ADD(UTC_TIMESTAMP(),INTERVAL 7 DAY)");if(view==="completed")where.push("t.status='COMPLETED'");
 if(search){const q="%"+search.replace(/[\\%_]/g,"\\$&")+"%";where.push("(t.title LIKE ? OR c.case_number LIKE ? OR c.case_title LIKE ? OR cl.client_name LIKE ? OR CONCAT(a.first_name,' ',a.last_name) LIKE ?)");p.push(q,q,q,q,q);}
 try{const [rows]=await pool.query(select+" WHERE "+where.join(" AND ")+" ORDER BY (t.status IN ('COMPLETED','CANCELLED')),t.due_at ASC LIMIT 500",p);
 const personalSummary = mine || o.role !== "owner";
 const [s]=await pool.query("SELECT SUM(status='PENDING') pending_count,SUM(status='IN_PROGRESS') in_progress_count,SUM(status='UNDER_REVIEW') review_count,SUM(status='COMPLETED') completed_count,SUM(status NOT IN ('COMPLETED','CANCELLED') AND due_at<UTC_TIMESTAMP()) overdue_count,SUM(status NOT IN ('COMPLETED','CANCELLED') AND DATE(due_at)=UTC_DATE()) today_count FROM tasks WHERE organization_id=?"+(personalSummary?" AND assigned_to=?":""),personalSummary?[o.id,o.userId]:[o.id]);
 return res.json({data:rows.map(t=>({...t,can_manage:admin(o.role)||String(t.created_by)===String(o.userId),can_update_status:true})),summary:Object.fromEntries(Object.entries(s[0]||{}).map(([k,v])=>[k,Number(v||0)]))});
 }catch(e){return fail(e,res,"List tasks");}
};
export const listTasks=(req,res)=>list(req,res);
export const listMyTasks=(req,res)=>list(req,res,{mine:true});
export const listCaseTasks=(req,res)=>{const cid=id(req.params.id);return cid?list(req,res,{caseId:cid}):res.status(400).json({message:"Case id is invalid."});};

export const createTask=async(req,res)=>{
 const parsed=parse(req.body);if(parsed.error)return res.status(400).json({message:parsed.error});const o=req.clientOrganization,t=parsed.v;
 if(!statuses.includes(t.status))return res.status(400).json({message:"Select a valid task status."});
 let db,started=false;try{db=await pool.getConnection();await db.beginTransaction();started=true;const issue=await relations(db,o,t);if(issue){await db.rollback();started=false;return res.status(400).json({message:issue});}
 const [cases]=await db.query("SELECT status,created_by_user_id,assigned_to_user_id,EXISTS(SELECT 1 FROM case_assignments ca WHERE ca.organization_id=cases.organization_id AND ca.case_id=cases.id AND ca.user_id=? AND ca.is_active=1) is_assigned FROM cases WHERE organization_id=? AND id=?",[o.userId,o.id,t.case_id]);
 const caseItem=cases[0];if(!admin(o.role)&&String(caseItem.created_by_user_id)!==String(o.userId)&&String(caseItem.assigned_to_user_id)!==String(o.userId)&&!caseItem.is_assigned){await db.rollback();started=false;return res.status(403).json({message:"You must be assigned to this case to create its tasks."});}
 if(["CLOSED","ARCHIVED"].includes(caseItem.status)){await db.rollback();started=false;return res.status(409).json({message:"Reopen the case before creating a task."});}
 const [r]=await db.query("INSERT INTO tasks(organization_id,case_id,hearing_id,title,description,assigned_to,priority,status,start_date,due_at,reminder_minutes,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",[o.id,t.case_id,t.hearing_id,t.title,t.description,t.assigned_to,t.priority,t.status,t.start_date,t.due_at,t.reminder_minutes,o.userId]);
 if(t.status==="COMPLETED")await db.query("UPDATE tasks SET completed_at=UTC_TIMESTAMP() WHERE id=?",[r.insertId]);await reminder(db,{org:o.id,task:r.insertId,user:t.assigned_to,due:t.due_at,minutes:t.reminder_minutes});await addHistory(db,o.id,r.insertId,"CREATED",null,t,o.userId);await db.commit();started=false;
 return res.status(201).json({message:"Task created.",data:await readTask(o.id,r.insertId)});
 }catch(e){if(started)await db.rollback();return fail(e,res,"Create task");}finally{db?.release();}
};

export const updateTask=async(req,res)=>{
 const tid=id(req.params.id),parsed=parse(req.body);if(!tid)return res.status(400).json({message:"Task id is invalid."});if(parsed.error)return res.status(400).json({message:parsed.error});
 const o=req.clientOrganization,t=parsed.v;if(!statuses.includes(t.status))return res.status(400).json({message:"Select a valid task status."});let db,started=false;
 try{db=await pool.getConnection();await db.beginTransaction();started=true;const a=await access(db,o,tid);if(!a){await db.rollback();started=false;return res.status(404).json({message:"Task not found."});}if(!manage(o,a)){await db.rollback();started=false;return res.status(403).json({message:"You do not have permission to edit this task."});}
 const issue=await relations(db,o,t);if(issue){await db.rollback();started=false;return res.status(400).json({message:issue});}const old=await readTask(o.id,tid,db);
 await db.query("UPDATE tasks SET case_id=?,hearing_id=?,title=?,description=?,assigned_to=?,priority=?,status=?,start_date=?,due_at=?,reminder_minutes=?,completed_at=IF(?='COMPLETED',COALESCE(completed_at,UTC_TIMESTAMP()),NULL) WHERE organization_id=? AND id=?",[t.case_id,t.hearing_id,t.title,t.description,t.assigned_to,t.priority,t.status,t.start_date,t.due_at,t.reminder_minutes,t.status,o.id,tid]);
 const oldV={title:old.title,status:old.status,assigned_to:old.assigned_to,due_at:old.due_at,case_id:old.case_id},newV={title:t.title,status:t.status,assigned_to:t.assigned_to,due_at:t.due_at,case_id:t.case_id};
 const action=String(old.assigned_to)!==String(t.assigned_to)?"REASSIGNED":old.status!==t.status?"STATUS_CHANGED":old.due_at!==t.due_at?"DEADLINE_CHANGED":"UPDATED";
 await addHistory(db,o.id,tid,action,oldV,newV,o.userId);await db.query("UPDATE task_reminders SET status='CANCELLED' WHERE organization_id=? AND task_id=? AND status IN ('PENDING','FAILED')",[o.id,tid]);if(!["COMPLETED","CANCELLED"].includes(t.status))await reminder(db,{org:o.id,task:tid,user:t.assigned_to,due:t.due_at,minutes:t.reminder_minutes});
 await db.commit();started=false;return res.json({message:"Task updated.",data:await readTask(o.id,tid)});
 }catch(e){if(started)await db.rollback();return fail(e,res,"Update task");}finally{db?.release();}
};

export const updateTaskStatus=async(req,res)=>{
 const tid=id(req.params.id),status=text(req.body?.status,30).toUpperCase(),o=req.clientOrganization;if(!tid)return res.status(400).json({message:"Task id is invalid."});if(!statuses.includes(status))return res.status(400).json({message:"Select a valid task status."});
 let db,started=false;
 try{db=await pool.getConnection();await db.beginTransaction();started=true;const a=await access(db,o,tid);if(!a){await db.rollback();started=false;return res.status(404).json({message:"Task not found."});}if(!manage(o,a)&&String(a.assigned_to)!==String(o.userId)){await db.rollback();started=false;return res.status(403).json({message:"You cannot update this task."});}
 const [[old]]=await db.query("SELECT status FROM tasks WHERE organization_id=? AND id=? FOR UPDATE",[o.id,tid]);await db.query("UPDATE tasks SET status=?,completed_at=IF(?='COMPLETED',UTC_TIMESTAMP(),NULL) WHERE organization_id=? AND id=?",[status,status,o.id,tid]);
 if(["COMPLETED","CANCELLED"].includes(status))await db.query("UPDATE task_reminders SET status='CANCELLED' WHERE organization_id=? AND task_id=? AND status='PENDING'",[o.id,tid]);await addHistory(db,o.id,tid,"STATUS_CHANGED",{status:old.status},{status,remarks:text(req.body?.remarks,1000)||null},o.userId);await db.commit();started=false;return res.json({message:"Task status updated.",data:await readTask(o.id,tid)});
 }catch(e){if(started)await db.rollback();return fail(e,res,"Update task status");}finally{db?.release();}
};
export const reassignTask=async(req,res)=>{
 const tid=id(req.params.id),assignee=id(req.body?.assigned_to),o=req.clientOrganization;if(!tid||!assignee)return res.status(400).json({message:"Select a valid task and employee."});if(!admin(o.role))return res.status(403).json({message:"Only owners and admins can reassign tasks."});let db,started=false;
 try{db=await pool.getConnection();await db.beginTransaction();started=true;const a=await access(db,o,tid);if(!a){await db.rollback();started=false;return res.status(404).json({message:"Task not found."});}if(!await member(db,o.id,assignee)){await db.rollback();started=false;return res.status(400).json({message:"The assignee must be an active organization member."});}
 const [[old]]=await db.query("SELECT assigned_to,reminder_minutes,due_at,status FROM tasks WHERE organization_id=? AND id=?",[o.id,tid]);await db.query("UPDATE tasks SET assigned_to=? WHERE organization_id=? AND id=?",[assignee,o.id,tid]);await db.query("UPDATE task_reminders SET status='CANCELLED' WHERE organization_id=? AND task_id=? AND status='PENDING'",[o.id,tid]);if(!["COMPLETED","CANCELLED"].includes(old.status))await reminder(db,{org:o.id,task:tid,user:assignee,due:old.due_at,minutes:old.reminder_minutes});await addHistory(db,o.id,tid,"REASSIGNED",{assigned_to:old.assigned_to},{assigned_to:assignee},o.userId);await db.commit();started=false;return res.json({message:"Task reassigned.",data:await readTask(o.id,tid)});
 }catch(e){if(started)await db.rollback();return fail(e,res,"Reassign task");}finally{db?.release();}
};

const comments="SELECT tc.id,tc.comment,"+iso("tc.created_at")+" created_at,u.id user_id,u.first_name,u.last_name FROM task_comments tc JOIN \`user\` u ON u.id=tc.user_id WHERE tc.organization_id=? AND tc.task_id=?";
const historyQuery="SELECT th.id,th.action,th.old_values,th.new_values,"+iso("th.changed_at")+" changed_at,u.first_name,u.last_name FROM task_history th JOIN \`user\` u ON u.id=th.changed_by WHERE th.organization_id=? AND th.task_id=?";
export const getTaskDetails=async(req,res)=>{
 const tid=id(req.params.id),o=req.clientOrganization;if(!tid)return res.status(400).json({message:"Task id is invalid."});
 try{const a=await access(pool,o,tid);if(!a)return res.status(404).json({message:"Task not found."});const t=await readTask(o.id,tid);if(!visible(o,{...t,...a}))return res.status(403).json({message:"You do not have access to this task."});
 const [[commentsRows],[historyRows],[members]]=await Promise.all([pool.query(comments+" ORDER BY tc.created_at",[o.id,tid]),pool.query(historyQuery+" ORDER BY th.changed_at DESC,th.id DESC",[o.id,tid]),pool.query("SELECT u.id,u.first_name,u.last_name,u.email FROM organization_member om JOIN \`user\` u ON u.id=om.user_id WHERE om.organization_id=? AND om.status='active' ORDER BY u.first_name,u.last_name",[o.id])]);
 return res.json({data:{...t,can_manage:manage(o,a),can_reassign:admin(o.role),can_update_status:admin(o.role)||String(t.assigned_to)===String(o.userId)||String(t.created_by)===String(o.userId)||Boolean(a.case_assigned),comments:commentsRows,history:historyRows,members}});
 }catch(e){return fail(e,res,"Get task");}
};
export const getTaskComments=async(req,res)=>{
 const tid=id(req.params.id),o=req.clientOrganization;if(!tid)return res.status(400).json({message:"Task id is invalid."});
 try{const a=await access(pool,o,tid);if(!a)return res.status(404).json({message:"Task not found."});if(!visible(o,a))return res.status(403).json({message:"You do not have access to this task."});const [rows]=await pool.query(comments+" ORDER BY tc.created_at",[o.id,tid]);return res.json({data:rows});}catch(e){return fail(e,res,"List task comments");}
};
export const addTaskComment=async(req,res)=>{
 const tid=id(req.params.id),comment=text(req.body?.comment,5000),o=req.clientOrganization;if(!tid||!comment)return res.status(400).json({message:"Enter a comment."});
 let db,started=false;try{db=await pool.getConnection();await db.beginTransaction();started=true;const a=await access(db,o,tid);if(!a){await db.rollback();started=false;return res.status(404).json({message:"Task not found."});}if(!visible(o,a)){await db.rollback();started=false;return res.status(403).json({message:"You do not have access to this task."});}const [r]=await db.query("INSERT INTO task_comments(organization_id,task_id,user_id,comment) VALUES(?,?,?,?)",[o.id,tid,o.userId,comment]);await addHistory(db,o.id,tid,"COMMENTED",null,{comment_id:r.insertId},o.userId);await db.commit();started=false;const [rows]=await pool.query(comments+" AND tc.id=?",[o.id,tid,r.insertId]);return res.status(201).json({message:"Comment added.",data:rows[0]});}catch(e){if(started)await db.rollback();return fail(e,res,"Add task comment");}finally{db?.release();}
};
export const getTaskHistory=async(req,res)=>{
 const tid=id(req.params.id),o=req.clientOrganization;if(!tid)return res.status(400).json({message:"Task id is invalid."});
 try{const a=await access(pool,o,tid);if(!a)return res.status(404).json({message:"Task not found."});if(!visible(o,a))return res.status(403).json({message:"You do not have access to this task."});const [rows]=await pool.query(historyQuery+" ORDER BY th.changed_at DESC,th.id DESC",[o.id,tid]);return res.json({data:rows});}catch(e){return fail(e,res,"Get task history");}
};
export const processDueTaskReminders=async()=>{
 await pool.query("UPDATE task_reminders SET status='PENDING' WHERE status='PROCESSING' AND updated_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 10 MINUTE)");
 const [due]=await pool.query("SELECT id FROM task_reminders WHERE status IN ('PENDING','FAILED') AND remind_at<=UTC_TIMESTAMP() AND attempt_count<4 ORDER BY remind_at LIMIT 20");
 for(const row of due){const [claim]=await pool.query("UPDATE task_reminders SET status='PROCESSING',attempt_count=attempt_count+1 WHERE id=? AND status IN ('PENDING','FAILED')",[row.id]);if(!claim.affectedRows)continue;
  try{const [rows]=await pool.query("SELECT tr.id,t.title,t.due_at,t.priority,c.case_number,cl.client_name,u.email,u.first_name FROM task_reminders tr JOIN tasks t ON t.organization_id=tr.organization_id AND t.id=tr.task_id JOIN cases c ON c.organization_id=t.organization_id AND c.id=t.case_id JOIN clients cl ON cl.organization_id=c.organization_id AND cl.id=c.client_id JOIN \`user\` u ON u.id=tr.user_id WHERE tr.id=?",[row.id]);const r=rows[0];if(!r)throw new Error("Task reminder recipient was not found.");
   await transporter.sendMail({from:"Fintech App <"+process.env.EMAIL_USER+">",to:r.email,subject:"Task deadline: "+r.title,text:"Hello "+r.first_name+",\n\nReminder: \""+r.title+"\" is due "+r.due_at+" UTC.\nCase: "+r.case_number+" · "+r.client_name+"\nPriority: "+r.priority});
   await pool.query("UPDATE task_reminders SET status='SENT',sent_at=UTC_TIMESTAMP(),last_error=NULL WHERE id=? AND status='PROCESSING'",[row.id]);
  }catch(e){await pool.query("UPDATE task_reminders SET status=IF(attempt_count>=4,'FAILED','PENDING'),last_error=? WHERE id=? AND status='PROCESSING'",[text(e.message,1000),row.id]);}
 }
};
