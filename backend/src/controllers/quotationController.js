import { enqueueNotification } from "../services/notificationEvents.js";
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import pool from "../config/db.js";
import transporter from "../config/email.js";

const token = () => randomBytes(32).toString("hex");
const hash = (value) => createHash("sha256").update(value).digest("hex");
const codeHash = (code, approvalId) => createHmac("sha256", process.env.APPROVAL_CODE_SECRET || process.env.ACCESS_TOKEN_SECRET).update(`${approvalId}:${code}`).digest("hex");
const equal = (a, b) => typeof a === "string" && typeof b === "string" && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const id = (value) => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : null;
const text = (value, max) => typeof value === "string" ? value.trim().slice(0, max) : "";
const admin = (org) => ["owner", "admin"].includes(org.role);
const fail = (res, status, message) => res.status(status).json({ message });
const errorResponse = (res, error) => { console.error("Quotation request failed", error.message); return fail(res, 500, "Unable to complete the quotation request."); };
const date = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value ? value : null;
const decimal = (value, maximum) => {
  const s = String(value ?? "");
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(s)) return null;
  const [whole, fraction = ""] = s.split(".");
  const n = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  return n <= maximum ? n : null;
};
const money = (n) => `${n / 100n}.${String(n % 100n).padStart(2, "0")}`;
const rounded = (n, divisor) => (n + divisor / 2n) / divisor;

const parseVersion = (body) => {
  const clientId = id(body.client_id), caseId = body.case_id ? id(body.case_id) : null, stageId = body.case_stage_id ? id(body.case_stage_id) : null;
  const quotationDate = date(body.quotation_date), validUntil = body.valid_until ? date(body.valid_until) : null;
  const scope = text(body.scope_of_work, 10000), terms = text(body.terms_and_conditions, 10000);
  const discount = decimal(body.discount_amount ?? "0", 999999999999n), rate = decimal(body.tax_rate ?? "0", 10000n);
  if (!clientId || body.case_id && !caseId || body.case_stage_id && !stageId || stageId && !caseId || !quotationDate || body.valid_until && !validUntil || validUntil && validUntil < quotationDate || !scope || !terms || discount === null || rate === null || !Array.isArray(body.items) || !body.items.length || body.items.length > 100) return { error: "Complete the client, dates, services, scope and terms." };
  let subtotal = 0n; const items = [];
  for (const item of body.items) {
    const name = text(item.service_name, 180), quantity = decimal(item.quantity, 1000000n), price = decimal(item.unit_price, 999999999999n);
    if (!name || quantity === null || quantity === 0n || price === null) return { error: "Enter a service name, positive quantity and valid unit price for every item." };
    const amount = rounded(quantity * price, 100n); subtotal += amount;
    if (subtotal > 999999999999n) return { error: "Quotation amount exceeds the supported limit." };
    items.push({ name, description: text(item.description, 2000) || null, quantity: money(quantity), price: money(price), amount: money(amount) });
  }
  if (discount > subtotal) return { error: "Discount cannot exceed the subtotal." };
  const tax = rounded((subtotal - discount) * rate, 10000n), total = subtotal - discount + tax;
  if (total > 999999999999n) return { error: "Quotation amount exceeds the supported limit." };
  return { value: { clientId, caseId, stageId, quotationDate, validUntil, scope, terms, notes: text(body.notes, 5000) || null, subtotal: money(subtotal), discount: money(discount), rate: money(rate), tax: money(tax), total: money(total), items } };
};

const validateRelations = async (db, org, v) => {
  const [clients] = await db.query("SELECT id FROM clients WHERE organization_id=? AND id=? AND status='ACTIVE' FOR UPDATE", [org.id, v.clientId]);
  if (!clients.length) return "Select an active client from this organization.";
  if (v.caseId) {
    const [cases] = await db.query(`SELECT c.id,c.case_type,c.created_by_user_id,c.assigned_to_user_id,
      EXISTS(SELECT 1 FROM case_assignments a WHERE a.organization_id=c.organization_id AND a.case_id=c.id AND a.user_id=? AND a.is_active=1) assigned
      FROM cases c WHERE c.organization_id=? AND c.id=? AND c.client_id=? AND c.status<>'ARCHIVED' FOR UPDATE`, [org.userId, org.id, v.caseId, v.clientId]);
    const c = cases[0];
    if (!c || !admin(org) && String(c.created_by_user_id) !== String(org.userId) && String(c.assigned_to_user_id) !== String(org.userId) && !c.assigned) return "Select a case you can access for this client.";
    if (v.stageId) {
      const [stages] = await db.query("SELECT id FROM case_stages WHERE organization_id=? AND id=? AND case_type=? AND is_active=1", [org.id, v.stageId, c.case_type]);
      if (!stages.length) return "Select an active stage for the case type.";
    }
  }
  return null;
};

const quoteAccess = async (db, org, quoteId, lock = false) => {
  const [rows] = await db.query(`SELECT q.*,c.created_by_user_id,c.assigned_to_user_id,
    EXISTS(SELECT 1 FROM case_assignments a WHERE a.organization_id=q.organization_id AND a.case_id=q.case_id AND a.user_id=? AND a.is_active=1) assigned
    FROM quotations q LEFT JOIN cases c ON c.organization_id=q.organization_id AND c.id=q.case_id
    WHERE q.organization_id=? AND q.id=? ${lock ? "FOR UPDATE" : ""}`, [org.userId, org.id, quoteId]);
  const q = rows[0];
  if (!q) return null;
  if (admin(org) || String(q.created_by) === String(org.userId) || q.case_id && (String(q.created_by_user_id) === String(org.userId) || String(q.assigned_to_user_id) === String(org.userId) || q.assigned)) return q;
  return null;
};
const insertVersion = async (db, quoteId, number, v, userId) => {
  const [result] = await db.query(`INSERT INTO quotation_versions(quotation_id,version_number,quotation_date,valid_until,subtotal,discount_amount,tax_rate,tax_amount,total_amount,scope_of_work,terms_and_conditions,notes,created_by)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`, [quoteId, number, v.quotationDate, v.validUntil, v.subtotal, v.discount, v.rate, v.tax, v.total, v.scope, v.terms, v.notes, userId]);
  await insertItems(db, result.insertId, v);
  return result.insertId;
};
const insertItems = async (db, versionId, v) => {
  for (const item of v.items) await db.query("INSERT INTO quotation_items(quotation_version_id,service_name,description,quantity,unit_price,tax_rate,amount) VALUES(?,?,?,?,?,?,?)", [versionId, item.name, item.description, item.quantity, item.price, v.rate, item.amount]);
};
const versionDetails = async (db, versionId) => {
  const [[v]] = await db.query("SELECT *,DATE_FORMAT(quotation_date,'%Y-%m-%d') quotation_date,DATE_FORMAT(valid_until,'%Y-%m-%d') valid_until FROM quotation_versions WHERE id=?", [versionId]);
  if (!v) return null;
  const [items] = await db.query("SELECT * FROM quotation_items WHERE quotation_version_id=? ORDER BY id", [versionId]);
  return { ...v, items };
};

export const createQuotation = async (req, res) => {
  const org = req.clientOrganization, parsed = parseVersion(req.body || {});
  if (parsed.error) return fail(res, 400, parsed.error);
  let db;
  try {
    db = await pool.getConnection(); await db.beginTransaction();
    const v = parsed.value, issue = await validateRelations(db, org, v);
    if (issue) { await db.rollback(); return fail(res, 400, issue); }
    const year = Number(v.quotationDate.slice(0,4));
    await db.query("INSERT INTO quotation_sequences(organization_id,quotation_year,last_number) VALUES(?,?,1) ON DUPLICATE KEY UPDATE last_number=last_number+1", [org.id, year]);
    const [[seq]] = await db.query("SELECT last_number FROM quotation_sequences WHERE organization_id=? AND quotation_year=? FOR UPDATE", [org.id, year]);
    const number = `QT-${year}-${String(seq.last_number).padStart(3,"0")}`;
    const [q] = await db.query("INSERT INTO quotations(organization_id,client_id,case_id,case_stage_id,quotation_number,created_by) VALUES(?,?,?,?,?,?)", [org.id, v.clientId, v.caseId, v.stageId, number, org.userId]);
    const versionId = await insertVersion(db, q.insertId, 1, v, org.userId);
    await db.query("UPDATE quotations SET current_version_id=? WHERE id=?", [versionId, q.insertId]);
    await db.commit(); return res.status(201).json({ data: { id: q.insertId, quotation_number: number } });
  } catch (error) { if (db) await db.rollback(); return errorResponse(res, error); } finally { db?.release(); }
};

export const listQuotations = async (req, res, forcedCase = null) => {
  const org = req.clientOrganization, where = ["q.organization_id=?"], args = [org.id];
  if (!admin(org)) { where.push("(q.created_by=? OR c.created_by_user_id=? OR c.assigned_to_user_id=? OR EXISTS(SELECT 1 FROM case_assignments a WHERE a.organization_id=q.organization_id AND a.case_id=q.case_id AND a.user_id=? AND a.is_active=1))"); args.push(org.userId,org.userId,org.userId,org.userId); }
  const caseId = forcedCase || req.query.case_id;
  if (caseId) { if (!id(caseId)) return fail(res,400,"Invalid case."); where.push("q.case_id=?"); args.push(id(caseId)); }
  if (req.query.status && req.query.status !== "ALL") { where.push("q.status=?"); args.push(text(req.query.status,30)); }
  if (req.query.search) { where.push("(q.quotation_number LIKE ? OR cl.client_name LIKE ? OR c.case_number LIKE ?)"); const s=`%${text(req.query.search,100).replace(/[\\%_]/g,"\\$&")}%`; args.push(s,s,s); }
  try {
    await pool.query(`UPDATE quotations q JOIN quotation_versions v ON v.id=q.current_version_id JOIN quotation_approvals a ON a.quotation_version_id=v.id
      SET q.status='EXPIRED',v.status='EXPIRED' WHERE q.organization_id=? AND q.status='SENT' AND a.token_expires_at<=UTC_TIMESTAMP()`,[org.id]);
    const [rows] = await pool.query(`SELECT q.*,cl.client_name,c.case_number,c.case_title,s.stage_name,v.version_number,DATE_FORMAT(v.quotation_date,'%Y-%m-%d') quotation_date,DATE_FORMAT(v.valid_until,'%Y-%m-%d') valid_until,v.subtotal,v.discount_amount,v.tax_rate,v.tax_amount,v.total_amount
      FROM quotations q JOIN clients cl ON cl.organization_id=q.organization_id AND cl.id=q.client_id
      LEFT JOIN cases c ON c.organization_id=q.organization_id AND c.id=q.case_id LEFT JOIN case_stages s ON s.id=q.case_stage_id
      JOIN quotation_versions v ON v.id=q.current_version_id WHERE ${where.join(" AND ")} ORDER BY q.updated_at DESC,q.id DESC LIMIT 500`, args);
    return res.json({ data: rows });
  } catch (error) { return errorResponse(res,error); }
};
export const listCaseQuotations = (req,res) => listQuotations(req,res,req.params.id);
export const getQuotation = async (req,res) => {
  const quoteId=id(req.params.id); if (!quoteId) return fail(res,400,"Invalid quotation.");
  try {
    await pool.query(`UPDATE quotations q JOIN quotation_versions v ON v.id=q.current_version_id JOIN quotation_approvals a ON a.quotation_version_id=v.id
      SET q.status='EXPIRED',v.status='EXPIRED' WHERE q.organization_id=? AND q.id=? AND q.status='SENT' AND a.token_expires_at<=UTC_TIMESTAMP()`,[req.clientOrganization.id,quoteId]);
    const q=await quoteAccess(pool,req.clientOrganization,quoteId); if (!q) return fail(res,404,"Quotation not found.");
    const [[info]] = await pool.query(`SELECT cl.client_name,cl.email,c.case_number,c.case_title,s.stage_name FROM quotations q JOIN clients cl ON cl.organization_id=q.organization_id AND cl.id=q.client_id LEFT JOIN cases c ON c.organization_id=q.organization_id AND c.id=q.case_id LEFT JOIN case_stages s ON s.id=q.case_stage_id WHERE q.id=?`, [quoteId]);
    const version=await versionDetails(pool,q.current_version_id);
    const [approvals]=await pool.query("SELECT approval_status,recipient_email,verified_email,remarks,responded_at,token_expires_at FROM quotation_approvals WHERE quotation_version_id=?",[q.current_version_id]);
    const [engagements]=await pool.query("SELECT * FROM engagements WHERE quotation_version_id=?",[q.current_version_id]);
    return res.json({data:{...q,...info,version,approval:approvals[0]||null,engagement:engagements[0]||null}});
  } catch(error){return errorResponse(res,error);}
};

export const saveQuotation = async (req,res,revision=false) => {
  const org=req.clientOrganization, quoteId=id(req.params.id), parsed=parseVersion(req.body||{});
  if (!quoteId || parsed.error) return fail(res,400,parsed.error||"Invalid quotation.");
  let db;
  try {
    db=await pool.getConnection(); await db.beginTransaction(); const q=await quoteAccess(db,org,quoteId,true);
    if (!q) {await db.rollback();return fail(res,404,"Quotation not found.");}
    if (revision ? !["SENT","REJECTED","CHANGES_REQUESTED","EXPIRED"].includes(q.status) : q.status!=="DRAFT") {await db.rollback();return fail(res,409,"Only drafts can be edited. Accepted quotations require a new quotation.");}
    const v=parsed.value, issue=await validateRelations(db,org,v);
    if (issue) {await db.rollback();return fail(res,400,issue);}
    const [[currentVersion]]=await db.query("SELECT version_number FROM quotation_versions WHERE id=?",[q.current_version_id]);
    if ((revision || Number(currentVersion.version_number)>1) && (v.clientId!==Number(q.client_id) || (v.caseId||null)!==(q.case_id||null))) {await db.rollback();return fail(res,400,"A revision must retain the original client and case.");}
    let versionId=q.current_version_id;
    if (revision) {
      const [[current]]=await db.query("SELECT version_number FROM quotation_versions WHERE id=?",[versionId]);
      await db.query("UPDATE quotation_versions SET status='SUPERSEDED' WHERE id=?",[versionId]);
      await db.query("UPDATE quotation_approvals SET session_token_hash=NULL,verification_code_hash=NULL WHERE quotation_version_id=?",[versionId]);
      versionId=await insertVersion(db,quoteId,Number(current.version_number)+1,v,org.userId);
    } else {
      await db.query(`UPDATE quotation_versions SET quotation_date=?,valid_until=?,subtotal=?,discount_amount=?,tax_rate=?,tax_amount=?,total_amount=?,scope_of_work=?,terms_and_conditions=?,notes=? WHERE id=?`,[v.quotationDate,v.validUntil,v.subtotal,v.discount,v.rate,v.tax,v.total,v.scope,v.terms,v.notes,versionId]);
      await db.query("DELETE FROM quotation_items WHERE quotation_version_id=?",[versionId]); await insertItems(db,versionId,v);
    }
    await db.query("UPDATE quotations SET client_id=?,case_id=?,case_stage_id=?,current_version_id=?,status='DRAFT' WHERE id=? AND organization_id=?",[v.clientId,v.caseId,v.stageId,versionId,quoteId,org.id]);
    await db.commit(); return res.json({data:{id:quoteId,version_id:versionId}});
  } catch(error){if(db)await db.rollback();return errorResponse(res,error);} finally{db?.release();}
};
export const editQuotation=(req,res)=>saveQuotation(req,res,false);
export const reviseQuotation=(req,res)=>saveQuotation(req,res,true);
export const getVersions=async(req,res)=>{try{const q=await quoteAccess(pool,req.clientOrganization,id(req.params.id));if(!q)return fail(res,404,"Quotation not found.");const [rows]=await pool.query("SELECT * FROM quotation_versions WHERE quotation_id=? ORDER BY version_number DESC",[q.id]);return res.json({data:await Promise.all(rows.map(v=>versionDetails(pool,v.id)))});}catch(e){return errorResponse(res,e);}};

export const sendQuotation = async (req,res) => {
  const quoteId=id(req.params.id), org=req.clientOrganization;
  let db, delivery;
  try {
    db=await pool.getConnection(); await db.beginTransaction();
    const q=await quoteAccess(db,org,quoteId,true);
    if(!q){await db.rollback();return fail(res,404,"Quotation not found.");}
    if(!["DRAFT","SENT"].includes(q.status)){await db.rollback();return fail(res,409,"Create a revision before sending this quotation.");}
    const v=await versionDetails(db,q.current_version_id);
    const [[client]]=await db.query("SELECT client_name,email FROM clients WHERE organization_id=? AND id=?",[org.id,q.client_id]);
    const [[firm]]=await db.query("SELECT name FROM organization WHERE id=?",[org.id]);
    if(!client?.email){await db.rollback();return fail(res,400,"The client needs an email address before sending.");}
    const now=new Date(), expiry=new Date(now.getTime()+7*86400000);
    if(v.valid_until){const end=new Date(`${String(v.valid_until).slice(0,10)}T23:59:59Z`);if(end<=now){await db.rollback();return fail(res,409,"The quotation validity date has passed. Create a revision.");}if(end<expiry)expiry.setTime(end.getTime());}
    const raw=token();
    await db.query(`INSERT INTO quotation_approvals(quotation_version_id,client_id,approval_token_hash,token_expires_at,recipient_email)
      VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE approval_token_hash=VALUES(approval_token_hash),token_expires_at=VALUES(token_expires_at),recipient_email=VALUES(recipient_email),verification_code_hash=NULL,verification_sent_at=NULL,verification_attempts=0,session_token_hash=NULL,verified_email=NULL`,[v.id,q.client_id,hash(raw),expiry.toISOString().slice(0,19).replace("T"," "),client.email.toLowerCase()]);
    await db.query("UPDATE quotation_versions SET status='SENT' WHERE id=?",[v.id]);
    await db.query("UPDATE quotations SET status='SENT' WHERE id=?",[q.id]);
    await db.commit();
    const link=`${(process.env.FRONTEND_URL||"http://localhost:5173").replace(/\/$/,"")}/quotation-approval#token=${raw}`;
    delivery={from:`${firm.name} <${process.env.EMAIL_USER}>`,to:client.email,subject:`Quotation ${q.quotation_number} from ${firm.name}`,text:`Hello ${client.client_name},\n\nPlease review quotation ${q.quotation_number}, version ${v.version_number}.\n${v.items.map(i=>`${i.service_name} · ${i.quantity} × ₹${i.unit_price} = ₹${i.amount}`).join("\n")}\nTotal: ₹${v.total_amount}\nValid until: ${v.valid_until?String(v.valid_until).slice(0,10):"No date specified"}\n\nReview and respond securely: ${link}\n\nYou will need to verify this email address.`};
  } catch(error){if(db)await db.rollback();return errorResponse(res,error);} finally{db?.release();}
  try{await transporter.sendMail(delivery);return res.json({message:"Quotation sent to the client."});}
  catch(error){console.error("Quotation email failed",error.message);return fail(res,502,"Email delivery failed. You can retry sending the quotation.");}
};

export const cancelQuotation=async(req,res)=>{
  let db;try{db=await pool.getConnection();await db.beginTransaction();const q=await quoteAccess(db,req.clientOrganization,id(req.params.id),true);
    if(!q){await db.rollback();return fail(res,404,"Quotation not found.");}
    if(["ACCEPTED","CANCELLED"].includes(q.status)){await db.rollback();return fail(res,409,"This quotation cannot be cancelled.");}
    await db.query("UPDATE quotations SET status='CANCELLED' WHERE id=?",[q.id]);
    await db.query("UPDATE quotation_versions SET status='CANCELLED' WHERE id=?",[q.current_version_id]);
    await db.query("UPDATE quotation_approvals SET session_token_hash=NULL,verification_code_hash=NULL WHERE quotation_version_id=?",[q.current_version_id]);
    await db.commit();return res.json({message:"Quotation cancelled."});
  }catch(error){if(db)await db.rollback();return errorResponse(res,error);}finally{db?.release();}
};

const approvalRecord=async(db,raw,lock=false)=>{
  if(typeof raw!=="string"||!/^([a-f0-9]{64})$/.test(raw))return null;
  const [rows]=await db.query(`SELECT a.*,q.id quotation_id,q.case_id,q.quotation_number,q.organization_id,q.current_version_id,q.status quotation_status,
    cl.client_name,o.name organization_name FROM quotation_approvals a JOIN quotation_versions v ON v.id=a.quotation_version_id
    JOIN quotations q ON q.id=v.quotation_id JOIN clients cl ON cl.id=a.client_id AND cl.organization_id=q.organization_id
    JOIN organization o ON o.id=q.organization_id WHERE a.approval_token_hash=? AND a.token_expires_at>UTC_TIMESTAMP()
    AND a.approval_status='PENDING' AND q.status='SENT' AND q.current_version_id=v.id ${lock?"FOR UPDATE":""}`,[hash(raw)]);
  return rows[0]||null;
};
export const verifyApproval=async(req,res)=>{
  const {token:raw,email,code}=req.body||{};let db,mail;
  try{
    db=await pool.getConnection();await db.beginTransaction();const a=await approvalRecord(db,raw,true);
    if(!a){await db.rollback();return fail(res,404,"This approval link has expired or is no longer available.");}
    if(!code){
      if(text(email,150).toLowerCase()!==a.recipient_email.toLowerCase()){await db.rollback();return fail(res,400,"Enter the email address that received this quotation.");}
      if(a.verification_sent_at){const [[recent]]=await db.query("SELECT TIMESTAMPDIFF(SECOND,verification_sent_at,UTC_TIMESTAMP()) seconds_elapsed FROM quotation_approvals WHERE id=?",[a.id]);if(Number(recent.seconds_elapsed)<60){await db.rollback();return fail(res,429,"Please wait a minute before requesting another code.");}}
      const verification=String(randomInt(100000,1000000));
      await db.query("UPDATE quotation_approvals SET verification_code_hash=?,verification_expires_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 10 MINUTE),verification_sent_at=UTC_TIMESTAMP(),verification_attempts=0,session_token_hash=NULL WHERE id=?",[codeHash(verification,a.id),a.id]);
      await db.commit();mail={from:`Firmora <${process.env.EMAIL_USER}>`,to:a.recipient_email,subject:`Verification code for ${a.quotation_number}`,text:`Your quotation verification code is ${verification}. It expires in 10 minutes.`};
    }else{
      const [[valid]]=await db.query("SELECT (verification_expires_at>UTC_TIMESTAMP()) valid FROM quotation_approvals WHERE id=?",[a.id]);
      if(!valid.valid||a.verification_attempts>=5||!equal(a.verification_code_hash,codeHash(String(code),a.id))){
        await db.query("UPDATE quotation_approvals SET verification_attempts=verification_attempts+1 WHERE id=?",[a.id]);await db.commit();return fail(res,400,"The verification code is invalid or expired.");
      }
      const session=token();
      await db.query("UPDATE quotation_approvals SET verified_email=recipient_email,verification_code_hash=NULL,session_token_hash=?,session_expires_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 MINUTE) WHERE id=?",[hash(session),a.id]);
      const v=await versionDetails(db,a.quotation_version_id);await db.commit();
      return res.json({data:{session,quotation_number:a.quotation_number,client_name:a.client_name,organization_name:a.organization_name,version:v}});
    }
  }catch(error){if(db)await db.rollback();return errorResponse(res,error);}finally{db?.release();}
  try{await transporter.sendMail(mail);return res.json({message:"Verification code sent."});}catch(error){console.error("Verification email failed",error.message);return fail(res,502,"Could not send the verification code. Try again later.");}
};
export const respondToApproval=async(req,res)=>{
  const {token:raw,session,decision}=req.body||{}, remarks=text(req.body?.remarks,3000)||null;
  if(!["ACCEPTED","REJECTED","CHANGES_REQUESTED"].includes(decision)||decision==="CHANGES_REQUESTED"&&!remarks||typeof session!=="string")return fail(res,400,"Select a decision and describe any requested changes.");
  let db;try{
    db=await pool.getConnection();await db.beginTransaction();const a=await approvalRecord(db,raw,true);
    if(!a){await db.rollback();return fail(res,404,"This approval link has expired or was already used.");}
    const [[valid]]=await db.query("SELECT (session_expires_at>UTC_TIMESTAMP()) valid FROM quotation_approvals WHERE id=?",[a.id]);
    if(!valid.valid||!a.verified_email||!equal(a.session_token_hash,hash(session))){await db.rollback();return fail(res,403,"Verify your email before responding.");}
    await db.query("UPDATE quotation_approvals SET approval_status=?,remarks=?,responded_at=UTC_TIMESTAMP(),session_token_hash=NULL WHERE id=?",[decision,remarks,a.id]);
    await db.query("UPDATE quotation_versions SET status=? WHERE id=?",[decision,a.quotation_version_id]);
    await db.query("UPDATE quotations SET status=? WHERE id=?",[decision,a.quotation_id]);
    await enqueueNotification(db,{orgId:a.organization_id,type:"QUOTATION_RESPONSE",entityId:a.quotation_id,caseId:a.case_id||null,value:decision});
    await db.commit();return res.json({message:"Your response has been recorded."});
  }catch(error){if(db)await db.rollback();return errorResponse(res,error);}finally{db?.release();}
};

export const createEngagement=async(req,res)=>{
  const org=req.clientOrganization, quoteId=id(req.body?.quotation_id), start=date(req.body?.start_date);
  if(!quoteId||!start)return fail(res,400,"Select an accepted quotation and start date.");
  let db;try{
    db=await pool.getConnection();await db.beginTransaction();const q=await quoteAccess(db,org,quoteId,true);
    if(!q){await db.rollback();return fail(res,404,"Quotation not found.");}
    if(q.status!=="ACCEPTED"){await db.rollback();return fail(res,409,"An accepted quotation is required.");}
    const [r]=await db.query(`INSERT INTO engagements(organization_id,client_id,case_id,quotation_version_id,start_date,poa_required,created_by)
      VALUES(?,?,?,?,?,?,?)`,[org.id,q.client_id,q.case_id,q.current_version_id,start,req.body?.poa_required?1:0,org.userId]);
    await db.commit();return res.status(201).json({data:{id:r.insertId}});
  }catch(error){if(db)await db.rollback();if(error.code==="ER_DUP_ENTRY")return fail(res,409,"An engagement already exists for this version.");return errorResponse(res,error);}finally{db?.release();}
};
export const listEngagements=async(req,res)=>{
  const org=req.clientOrganization;
  try{const [rows]=await pool.query(`SELECT e.*,DATE_FORMAT(e.start_date,'%Y-%m-%d') start_date,q.id quotation_id,q.quotation_number,cl.client_name,c.case_number,v.total_amount,v.scope_of_work,v.terms_and_conditions
    FROM engagements e JOIN quotation_versions v ON v.id=e.quotation_version_id JOIN quotations q ON q.id=v.quotation_id
    JOIN clients cl ON cl.id=e.client_id AND cl.organization_id=e.organization_id LEFT JOIN cases c ON c.id=e.case_id AND c.organization_id=e.organization_id
    WHERE e.organization_id=? ${admin(org)?"":"AND (q.created_by=? OR c.created_by_user_id=? OR c.assigned_to_user_id=? OR EXISTS(SELECT 1 FROM case_assignments a WHERE a.organization_id=e.organization_id AND a.case_id=e.case_id AND a.user_id=? AND a.is_active=1))"} ORDER BY e.updated_at DESC`,admin(org)?[org.id]:[org.id,org.userId,org.userId,org.userId,org.userId]);return res.json({data:rows});}catch(error){return errorResponse(res,error);}
};
export const updateEngagementAuthorization=async(req,res)=>{
  const engagementId=id(req.params.id), status=text(req.body?.authorization_status,30), state=text(req.body?.status||"PENDING",30);
  if(!engagementId||!["PENDING","AUTHORIZED","NOT_REQUIRED","REVOKED"].includes(status)||!["PENDING","ACTIVE","COMPLETED","CANCELLED"].includes(state)||state==="ACTIVE"&&!["AUTHORIZED","NOT_REQUIRED"].includes(status))return fail(res,400,"Select a valid authorization and engagement status.");
  let db;try{db=await pool.getConnection();await db.beginTransaction();const [[e]]=await db.query("SELECT e.*,v.quotation_id FROM engagements e JOIN quotation_versions v ON v.id=e.quotation_version_id WHERE e.organization_id=? AND e.id=? FOR UPDATE",[req.clientOrganization.id,engagementId]);
    if(!e||!await quoteAccess(db,req.clientOrganization,e.quotation_id)){await db.rollback();return fail(res,404,"Engagement not found.");}
    await db.query("UPDATE engagements SET authorization_status=?,status=? WHERE id=? AND organization_id=?",[status,state,engagementId,req.clientOrganization.id]);await db.commit();return res.json({message:"Engagement updated."});
  }catch(error){if(db)await db.rollback();return errorResponse(res,error);}finally{db?.release();}
};
