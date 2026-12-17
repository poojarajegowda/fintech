import pool from "../config/db.js";
export const eventPermission = {
  QUOTATION_RESPONSE: "quotations",
  PAYMENT_RECORDED: "payments",
  INVOICE_OVERDUE: "invoices",
};

export const visibility = org => {
  if (org.role === "owner") return { sql: "1=1", args: [] };
  if (org.role === "admin") {
    const blocked = Object.keys(eventPermission).filter(type => !org.permissions?.includes(eventPermission[type]));
    return blocked.length ? { sql: "n.notification_type NOT IN (?)", args: [blocked] } : { sql: "1=1", args: [] };
  }
  return {
    sql: `((n.entity_type='case' AND EXISTS (SELECT 1 FROM case_assignments a
      WHERE a.organization_id=n.organization_id AND a.case_id=n.case_id AND a.is_active=1 AND a.user_id=?))
      OR (n.entity_type='task' AND EXISTS (SELECT 1 FROM tasks t
      WHERE t.organization_id=n.organization_id AND t.id=n.entity_id AND t.assigned_to=?))
      OR (n.entity_type='hearing' AND EXISTS (SELECT 1 FROM hearings h
      WHERE h.organization_id=n.organization_id AND h.id=n.entity_id AND h.assigned_to=?)))`,
    args: Array(3).fill(org.userId),
  };
};
export const inbox=o=>{const v=visibility(o);return {sql:"n.organization_id=? AND n.recipient_id=? AND n.in_app_enabled=1 AND "+v.sql,args:[o.id,o.userId,...v.args]};};
export const unread=async(o)=>{const w=inbox(o);const [[r]]=await pool.query("SELECT COUNT(*) count FROM notifications n WHERE "+w.sql+" AND n.is_read=0",w.args);return Number(r.count);};
