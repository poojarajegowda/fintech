import pool from "../config/db.js";
import { notificationTypes } from "../services/notificationEvents.js";
import { notificationRoom } from "../services/notificationWorker.js";

const id=v=>/^[1-9][0-9]*$/.test(String(v||""))&&Number.isSafeInteger(Number(v))?Number(v):null;
const privileged=o=>["owner","admin"].includes(o.role);
const failure=(res,e)=>{console.error("Notification request:",e.message);return res.status(500).json({message:"Unable to complete the notification request."});};
import { eventPermission, inbox, unread } from "../services/notificationAccess.js";
export const listNotifications=async(req,res)=>{
  try{
    const o=req.clientOrganization,w=inbox(o),args=[...w.args];let sql=w.sql;
    if(req.query.unread==="true"){sql+=" AND n.is_read=0";}
    if(req.query.module){const types=Object.keys(notificationTypes).filter(k=>notificationTypes[k].module===req.query.module);if(!types.length)return res.status(400).json({message:"Invalid module."});sql+=" AND n.notification_type IN ("+types.map(()=>"?").join(",")+")";args.push(...types);}
    const limit=Math.min(100,Math.max(1,Math.floor(Number(req.query.limit)||25))),offset=Math.max(0,Math.floor(Number(req.query.offset)||0));
    const [rows]=await pool.query("SELECT n.id,n.notification_type,n.title,n.message,n.entity_type,n.entity_id,n.case_id,n.is_read,n.read_at,n.created_at FROM notifications n WHERE "+sql+" ORDER BY n.created_at DESC,n.id DESC LIMIT ? OFFSET ?",[...args,limit+1,offset]);
    return res.json({data:rows.slice(0,limit),unread_count:await unread(o),pagination:{offset,limit,hasMore:rows.length>limit}});
  }catch(e){return failure(res,e);}
};
export const unreadCount=async(req,res)=>{try{return res.json({count:await unread(req.clientOrganization)});}catch(e){return failure(res,e);}};
const emitRead=async(req,ids)=>{
  const o=req.clientOrganization,io=req.app.get("notificationIo");
  if(io){io.to(notificationRoom(o.id,o.userId)).emit("notification:read",{organizationId:o.id,ids});io.to(notificationRoom(o.id,o.userId)).emit("notification:unread-count",{organizationId:o.id,count:await unread(o)});}
};
export const markRead=async(req,res)=>{
  const nid=id(req.params.id);if(!nid)return res.status(400).json({message:"Invalid notification."});
  try{const w=inbox(req.clientOrganization);const [r]=await pool.query("UPDATE notifications n SET n.is_read=1,n.read_at=COALESCE(n.read_at,UTC_TIMESTAMP()) WHERE "+w.sql+" AND n.id=?",[...w.args,nid]);
    if(!r.affectedRows)return res.status(404).json({message:"Notification not found."});
    await emitRead(req,[nid]);return res.json({message:"Notification marked as read."});
  }catch(e){return failure(res,e);}
};
export const markAllRead=async(req,res)=>{
  try{const w=inbox(req.clientOrganization);await pool.query("UPDATE notifications n SET n.is_read=1,n.read_at=UTC_TIMESTAMP() WHERE "+w.sql+" AND n.is_read=0",w.args);await emitRead(req,null);return res.json({message:"Notifications marked as read."});}catch(e){return failure(res,e);}
};
export const getPreferences=async(req,res)=>{
  try{const o=req.clientOrganization;const [rows]=await pool.query("SELECT notification_type,in_app_enabled,email_enabled FROM notification_preferences WHERE organization_id=? AND user_id=?",[o.id,o.userId]);
    return res.json({data:Object.entries(notificationTypes).filter(([key]) => !eventPermission[key] || o.permissions.includes(eventPermission[key])).map(([type,def])=>{const r=rows.find(x=>x.notification_type===type);return {type,label:def.label,module:def.module,in_app_enabled:r?Boolean(r.in_app_enabled):true,email_enabled:r?Boolean(r.email_enabled):def.email};})});
  }catch(e){return failure(res,e);}
};
export const updatePreferences=async(req,res)=>{
  const rows=req.body?.preferences;
  if(!Array.isArray(rows)||!rows.length||rows.length>Object.keys(notificationTypes).length||new Set(rows.map(r=>r.type)).size!==rows.length||rows.some(r=>!notificationTypes[r.type] || (eventPermission[r.type] && !req.clientOrganization.permissions.includes(eventPermission[r.type]))||typeof r.in_app_enabled!=="boolean"||typeof r.email_enabled!=="boolean"))
    return res.status(400).json({message:"Provide valid notification preferences."});
  let db;try{const o=req.clientOrganization;db=await pool.getConnection();await db.beginTransaction();
    for(const r of rows)await db.query("INSERT INTO notification_preferences(organization_id,user_id,notification_type,in_app_enabled,email_enabled) VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE in_app_enabled=VALUES(in_app_enabled),email_enabled=VALUES(email_enabled)",[o.id,o.userId,r.type,r.in_app_enabled?1:0,r.email_enabled?1:0]);
    await db.commit();return res.json({message:"Preferences saved."});
  }catch(e){if(db)await db.rollback();return failure(res,e);}finally{db?.release();}
};

const collated=expression=>"CONVERT("+expression+" USING utf8mb4) COLLATE utf8mb4_unicode_ci";
const activityUnion=`
 SELECT a.organization_id,a.case_id,a.actor_user_id actor_id,${collated("'CASES'")} module,${collated("a.action")} action,${collated("'case'")} entity_type,a.case_id entity_id,a.created_at changed_at,
 ${collated("CASE WHEN a.action='STAGE_CHANGED' THEN CONCAT(COALESCE(JSON_UNQUOTE(JSON_EXTRACT(a.details,'$.from')),''),' → ',COALESCE(JSON_UNQUOTE(JSON_EXTRACT(a.details,'$.to')),'')) ELSE c.case_number END")} description
 FROM case_activity a JOIN cases c ON c.organization_id=a.organization_id AND c.id=a.case_id
 UNION ALL
 SELECT a.organization_id,a.case_id,a.changed_by,${collated("'CASES'")},${collated("CONCAT('ASSIGNMENT_',a.action)")},${collated("'case'")},a.case_id,a.changed_at,${collated("CONCAT(c.case_number,' · ',COALESCE(a.new_role,a.old_role,''))")}
 FROM case_assignment_history a JOIN cases c ON c.organization_id=a.organization_id AND c.id=a.case_id
 UNION ALL
 SELECT h.organization_id,h.case_id,a.changed_by,${collated("'HEARINGS'")},${collated("a.action")},${collated("'hearing'")},h.id,a.changed_at,${collated("h.title")}
 FROM hearing_history a JOIN hearings h ON h.organization_id=a.organization_id AND h.id=a.hearing_id
 UNION ALL
 SELECT t.organization_id,t.case_id,a.changed_by,${collated("'TASKS'")},${collated("a.action")},${collated("'task'")},t.id,a.changed_at,${collated("t.title")}
 FROM task_history a JOIN tasks t ON t.organization_id=a.organization_id AND t.id=a.task_id
 UNION ALL
 SELECT i.organization_id,i.case_id,a.performed_by,${collated("CASE WHEN a.action IN ('PAYMENT_RECORDED','PAYMENT_REVERSED') THEN 'PAYMENTS' ELSE 'INVOICES' END")},${collated("a.action")},${collated("'invoice'")},i.id,a.created_at,${collated("COALESCE(i.invoice_number,'Draft invoice')")}
 FROM invoice_activity_logs a JOIN invoices i ON i.id=a.invoice_id
 UNION ALL
 SELECT q.organization_id,q.case_id,NULL,${collated("'QUOTATIONS'")},${collated("a.approval_status")},${collated("'quotation'")},q.id,a.responded_at,${collated("q.quotation_number")}
 FROM quotation_approvals a JOIN quotation_versions v ON v.id=a.quotation_version_id JOIN quotations q ON q.id=v.quotation_id
 WHERE a.responded_at IS NOT NULL
`;
export const listActivity=async(req,res,caseId=null)=>{
  const o=req.clientOrganization;
  if(!caseId&&!privileged(o))return res.status(403).json({message:"Organisation activity requires an owner or admin role."});
  try{
    if(caseId){
      const [[c]]=await pool.query("SELECT created_by_user_id,assigned_to_user_id,EXISTS(SELECT 1 FROM case_assignments a WHERE a.organization_id=c.organization_id AND a.case_id=c.id AND a.user_id=? AND a.is_active=1) assigned FROM cases c WHERE c.organization_id=? AND c.id=?",[o.userId,o.id,caseId]);
      if(!c||!privileged(o)&&String(c.created_by_user_id)!==String(o.userId)&&String(c.assigned_to_user_id)!==String(o.userId)&&!c.assigned)return res.status(404).json({message:"Case not found."});
    }
    const where=["a.organization_id=?"],args=[o.id];
    if(caseId){where.push("a.case_id=?");args.push(caseId);}
    for (const key of ["invoices", "payments", "quotations"]) {
      if (!o.permissions.includes(key)) { where.push("a.module <> ?"); args.push(key.toUpperCase()); }
    }
    if (!privileged(o)) {
      where.push(`(a.module='CASES' OR (a.module='TASKS' AND EXISTS
        (SELECT 1 FROM tasks t WHERE t.organization_id=a.organization_id AND t.id=a.entity_id AND t.assigned_to=?))
        OR (a.module='HEARINGS' AND EXISTS
        (SELECT 1 FROM hearings h WHERE h.organization_id=a.organization_id AND h.id=a.entity_id AND h.assigned_to=?)))`);
      args.push(o.userId, o.userId);
    }
    if(req.query.employee){if(!id(req.query.employee))return res.status(400).json({message:"Invalid employee."});where.push("a.actor_id=?");args.push(id(req.query.employee));}
    if(req.query.case_id&&!caseId){if(!id(req.query.case_id))return res.status(400).json({message:"Invalid case."});where.push("a.case_id=?");args.push(id(req.query.case_id));}
    for(const [key,column] of [["module","a.module"],["action","a.action"]])if(req.query[key]){where.push(column+"=?");args.push(String(req.query[key]).slice(0,50));}
    for(const [key,op] of [["from",">="],["to","<"]])if(req.query[key]){if(!/^\d{4}-\d{2}-\d{2}$/.test(req.query[key]))return res.status(400).json({message:"Invalid date range."});where.push("a.changed_at "+op+" "+(key==="to"?"DATE_ADD(?,INTERVAL 1 DAY)":"?"));args.push(req.query[key]);}
    const limit=Math.min(100,Math.max(1,Math.floor(Number(req.query.limit)||30))),offset=Math.max(0,Math.floor(Number(req.query.offset)||0));
    const [rows]=await pool.query("SELECT a.*,COALESCE(NULLIF(CONCAT_WS(' ',u.first_name,u.last_name),''),'Client or system') actor_name FROM ("+activityUnion+") a LEFT JOIN `user` u ON u.id=a.actor_id WHERE "+where.join(" AND ")+" ORDER BY a.changed_at DESC,a.entity_id DESC LIMIT ? OFFSET ?",[...args,limit+1,offset]);
    return res.json({data:rows.slice(0,limit),pagination:{offset,limit,hasMore:rows.length>limit}});
  }catch(e){return failure(res,e);}
};
export const caseActivity=(req,res)=>{const cid=id(req.params.id);return cid?listActivity(req,res,cid):res.status(400).json({message:"Invalid case."});};
