import pool from "../config/db.js";
const privileged=o=>["owner","admin"].includes(o.role);
export const visibility=o=>{
  if(privileged(o))return {sql:"1=1",args:[]};
  return {sql:"(n.entity_type<>'invoice' AND (EXISTS(SELECT 1 FROM cases c WHERE c.organization_id=n.organization_id AND c.id=n.case_id AND (c.created_by_user_id=? OR c.assigned_to_user_id=? OR EXISTS(SELECT 1 FROM case_assignments a WHERE a.organization_id=c.organization_id AND a.case_id=c.id AND a.user_id=? AND a.is_active=1))) OR (n.entity_type='task' AND EXISTS(SELECT 1 FROM tasks t WHERE t.organization_id=n.organization_id AND t.id=n.entity_id AND (t.assigned_to=? OR t.created_by=?))) OR (n.entity_type='hearing' AND EXISTS(SELECT 1 FROM hearings h WHERE h.organization_id=n.organization_id AND h.id=n.entity_id AND h.assigned_to=?)) OR (n.entity_type='quotation' AND EXISTS(SELECT 1 FROM quotations q WHERE q.organization_id=n.organization_id AND q.id=n.entity_id AND q.created_by=?))))",args:Array(7).fill(o.userId)};
};
export const inbox=o=>{const v=visibility(o);return {sql:"n.organization_id=? AND n.recipient_id=? AND n.in_app_enabled=1 AND "+v.sql,args:[o.id,o.userId,...v.args]};};
export const unread=async(o)=>{const w=inbox(o);const [[r]]=await pool.query("SELECT COUNT(*) count FROM notifications n WHERE "+w.sql+" AND n.is_read=0",w.args);return Number(r.count);};
