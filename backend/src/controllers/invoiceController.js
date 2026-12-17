import { requireAny } from "../middleware/workspaceAccess.js";
import { enqueueNotification } from "../services/notificationEvents.js";
import pool from "../config/db.js";
import transporter from "../config/email.js";
import { decryptTaxIdentifier } from "../utils/clientTaxCrypto.js";
import { sealBilling, openBilling } from "../utils/invoiceCrypto.js";
import { generateInvoicePdf } from "../services/invoicePdf.js";

class RequestError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const reject = (status, message) => { throw new RequestError(status, message); };
const id = value => /^[1-9][0-9]*$/.test(String(value || "")) && Number.isSafeInteger(Number(value)) ? Number(value) : null;
const text = (v, max) => typeof v === "string" ? v.trim().slice(0,max) : "";
const date = v => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v && v >= "2000-01-01" && v <= "2099-12-31" ? v : null;
const scaled = (v, max = 99999999999999n) => {
  const s = String(v ?? "");
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(s)) return null;
  const [a,b=""] = s.split(".");
  const n = BigInt(a)*100n + BigInt(b.padEnd(2,"0"));
  return n <= max ? n : null;
};
const money = n => String(n/100n) + "." + String(n%100n).padStart(2,"0");
const round = (n,d) => (n+d/2n)/d;
export const requireFinance = requireAny("invoices", "payments");
const errorResponse = (res,e) => {
  if (e instanceof RequestError) return res.status(e.status).json({message:e.message});
  console.error("Invoice request failed:",e.message);
  return res.status(500).json({message:"Unable to complete the invoice request."});
};
const transaction = async (res, fn) => {
  let db;
  try {
    db=await pool.getConnection(); await db.beginTransaction();
    const result=await fn(db); await db.commit();
    return res.status(result?.status || 200).json(result?.body || result);
  } catch(e) { if(db) await db.rollback(); return errorResponse(res,e); }
  finally { db?.release(); }
};
const audit = async (db, invoiceId, action, user, oldValue=null, newValue=null) => { await db.query(
  "INSERT INTO invoice_activity_logs(invoice_id,action,old_values,new_values,performed_by) VALUES(?,?,?,?,?)",
  [invoiceId,action,oldValue ? JSON.stringify(oldValue) : null,newValue ? JSON.stringify(newValue) : null,user]
);
 if(action==="PAYMENT_RECORDED") {
   const [[inv]]=await db.query("SELECT organization_id,case_id FROM invoices WHERE id=?",[invoiceId]);
   await enqueueNotification(db,{orgId:inv.organization_id,type:"PAYMENT_RECORDED",entityId:invoiceId,caseId:inv.case_id,actorId:user});
 }
};
const selectInvoice = async (db,org,invoiceId,lock=false) => {
  if (!id(invoiceId)) reject(400,"Invalid invoice.");
  const [rows]=await db.query(
    "SELECT i.*,DATE_FORMAT(i.invoice_date,'%Y-%m-%d') invoice_date,DATE_FORMAT(i.due_date,'%Y-%m-%d') due_date, c.case_number,c.case_title,q.quotation_number,cl.client_name,cl.email client_email FROM invoices i JOIN clients cl ON cl.organization_id=i.organization_id AND cl.id=i.client_id LEFT JOIN cases c ON c.organization_id=i.organization_id AND c.id=i.case_id LEFT JOIN quotation_versions v ON v.id=i.quotation_version_id LEFT JOIN quotations q ON q.id=v.quotation_id WHERE i.organization_id=? AND i.id=?"+(lock?" FOR UPDATE":""),
    [org,invoiceId]
  );
  if(!rows[0]) reject(404,"Invoice not found.");
  return rows[0];
};
const totalsFor = (body) => {
  const mode=text(body.tax_mode,10);
  if(!["NONE","INTRA","INTER"].includes(mode)) reject(400,"Select a tax treatment.");
  if(!Array.isArray(body.items)||!body.items.length||body.items.length>100) reject(400,"Add at least one service item.");
  let subtotal=0n,discount=0n,tax=0n;
  const items=body.items.map(item=>{
    const name=text(item.service_name,180), qty=scaled(item.quantity,1000000n), price=scaled(item.unit_price),
      reduction=scaled(item.discount_amount||"0"), rate=scaled(mode==="NONE"?"0":item.tax_rate,10000n);
    if(!name||qty===null||qty===0n||price===null||reduction===null||rate===null) reject(400,"Check service quantities, prices, discounts and tax rates.");
    const gross=round(qty*price,100n);
    if(reduction>gross) reject(400,"Item discount cannot exceed its value.");
    const taxAmount=round((gross-reduction)*rate,10000n);
    subtotal+=gross;discount+=reduction;tax+=taxAmount;
    return {name,qty:money(qty),price:money(price),discount:money(reduction),rate:money(rate),tax:money(taxAmount),
      total:money(gross-reduction+taxAmount),source:item.quotation_item_id?id(item.quotation_item_id):null,sac:text(item.sac_code,20)||null};
  });
  if(subtotal+tax>99999999999999n) reject(400,"Invoice exceeds the supported amount.");
  const cg=mode==="INTRA"?tax/2n:0n, sg=mode==="INTRA"?tax-cg:0n, ig=mode==="INTER"?tax:0n;
  return {items,mode,subtotal:money(subtotal),discount:money(discount),cgst:money(cg),sgst:money(sg),igst:money(ig),total:money(subtotal-discount+tax)};
};
const parse = body => {
  const client=id(body.client_id), caseId=body.case_id?id(body.case_id):null,
    stage=body.case_stage_id?id(body.case_stage_id):null, quote=body.quotation_version_id?id(body.quotation_version_id):null, engagement=body.engagement_id?id(body.engagement_id):null;
  const invoiceDate=date(body.invoice_date), due=date(body.due_date);
  const firmAddress=text(body.firm_address,700), firmGstin=text(body.firm_gstin,15).toUpperCase();
  const address=text(body.billing_address,700);
  if(!client||body.case_id&&!caseId||body.case_stage_id&&(!stage||!caseId)||body.quotation_version_id&&!quote||body.engagement_id&&!engagement||!invoiceDate||!due||due<invoiceDate||!firmAddress||!address)
    reject(400,"Complete the client, billing addresses and valid invoice dates.");
  if(firmGstin&&!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(firmGstin)) reject(400,"Enter a valid firm GSTIN.");
  if(body.tax_mode!=="NONE"&&!firmGstin) reject(400,"Enter the firm GSTIN for a GST invoice.");
  return {client,caseId,stage,quote,engagement,invoiceDate,due,firmAddress,firmGstin,address,
    terms:text(body.payment_terms,3000)||null,notes:text(body.notes,5000)||null,...totalsFor(body)};
};
const financialYear = d => Number(d.slice(0,4)) - (Number(d.slice(5,7))<4?1:0);
const relations = async (db,org,v) => {
  const [[client]]=await db.query("SELECT id,client_name,email,gstin FROM clients WHERE organization_id=? AND id=? AND status='ACTIVE'",[org,v.client]);
  if(!client) reject(400,"Select an active client in this organization.");
  if(v.caseId) {
    const [[c]]=await db.query("SELECT id,case_type FROM cases WHERE organization_id=? AND id=? AND client_id=?",[org,v.caseId,v.client]);
    if(!c) reject(400,"The case must belong to the selected client.");
    if(v.stage) {
      const [[stage]]=await db.query("SELECT id FROM case_stages WHERE organization_id=? AND id=? AND case_type=? AND (is_active=1 OR ?=1)",[org,v.stage,c.case_type,v.quote?1:0]);
      if(!stage) reject(400,"Select an active stage for this case type.");
    }
  }
  if(v.quote) {
    const [[q]]=await db.query("SELECT v.id,v.status,v.total_amount,v.discount_amount,v.subtotal,q.client_id,q.case_id,q.case_stage_id,q.organization_id FROM quotation_versions v JOIN quotations q ON q.id=v.quotation_id WHERE v.id=? FOR UPDATE",[v.quote]);
    if(!q||q.organization_id!==org||q.client_id!==v.client||(q.case_id||null)!==(v.caseId||null)||q.status!=="ACCEPTED") reject(400,"Select an accepted quotation for this client and case.");
    const [source]=await db.query("SELECT id,service_name,quantity,unit_price,tax_rate FROM quotation_items WHERE quotation_version_id=?",[v.quote]);
    if((q.case_stage_id||null)!==(v.stage||null)) reject(400,"The invoice stage must match the quotation.");
    const used=new Set();
    for(const item of v.items) {
      const s=source.find(x=>x.id===item.source);
      if(!s||used.has(s.id)||scaled(item.price)!==scaled(s.unit_price)||item.name!==s.service_name||scaled(item.rate)!==scaled(s.tax_rate)) reject(400,"Quoted invoices must retain the quoted services, prices and tax rates.");
      used.add(s.id);
    }
    if(v.engagement) {
      const [[e]]=await db.query("SELECT id FROM engagements WHERE id=? AND organization_id=? AND quotation_version_id=?",[v.engagement,org,v.quote]);
      if(!e) reject(400,"Engagement does not match the quotation.");
    }
  } else {
    if(v.items.some(i=>i.source)) reject(400,"Quotation items require an accepted quotation.");
    if(v.engagement) {
      const [[e]]=await db.query("SELECT id FROM engagements WHERE id=? AND organization_id=? AND client_id=? AND (case_id <=> ?)",[v.engagement,org,v.client,v.caseId]);
      if(!e) reject(400,"Engagement does not match the client and case.");
    }
  }
  const [[firm]]=await db.query("SELECT name FROM organization WHERE id=?",[org]);
  return {firm:{name:firm.name,address:v.firmAddress,gstin:v.firmGstin||null},
    client:{name:client.client_name,address:v.address,gstin:decryptTaxIdentifier(client.gstin,"gstin")}};
};
const insertItems = async (db,invoiceId,items) => {
  for(const i of items) await db.query("INSERT INTO invoice_items(invoice_id,quotation_item_id,service_name,sac_code,quantity,unit_price,discount_amount,tax_rate,tax_amount,total_amount) VALUES(?,?,?,?,?,?,?,?,?,?)",
    [invoiceId,i.source,i.name,i.sac,i.qty,i.price,i.discount,i.rate,i.tax,i.total]);
};
const saveDraft = async (db,req,invoiceId,quoteId) => {
  const org=req.clientOrganization, body={...req.body};
  if ((quoteId || body.quotation_version_id || body.engagement_id) && !org.permissions.includes("quotations")) {
    reject(403, "Quotation access is required for linked invoices.");
  }
  if(quoteId) {
    const [[q]]=await db.query("SELECT q.*,v.id version_id FROM quotations q JOIN quotation_versions v ON v.id=q.current_version_id WHERE q.organization_id=? AND q.id=? AND q.status='ACCEPTED'",[org.id,quoteId]);
    if(!q) reject(404,"Accepted quotation not found.");
    body.quotation_version_id=q.version_id;body.client_id=q.client_id;body.case_id=q.case_id;body.case_stage_id=q.case_stage_id;
    if(!body.items) {
      const [[version]]=await db.query("SELECT discount_amount,tax_rate FROM quotation_versions WHERE id=?",[q.version_id]);
      const [source]=await db.query("SELECT * FROM quotation_items WHERE quotation_version_id=? ORDER BY id",[q.version_id]);
      let discount=scaled(version.discount_amount);
      body.items=source.map(i=>{
        const gross=scaled(i.amount),part=discount<gross?discount:gross;discount-=part;
        return {quotation_item_id:i.id,service_name:i.service_name,quantity:i.quantity,unit_price:i.unit_price,discount_amount:money(part),tax_rate:i.tax_rate};
      });
      if(!body.tax_mode&&Number(version.tax_rate)>0) reject(400,"Select intra-state or inter-state GST treatment.");
      body.tax_mode=body.tax_mode||"NONE";
    }
    if(!body.billing_address) {
      const [[cl]]=await db.query("SELECT address,city,state,pincode FROM clients WHERE organization_id=? AND id=?",[org.id,q.client_id]);
      body.billing_address=[cl.address,cl.city,cl.state,cl.pincode].filter(Boolean).join(", ");
    }
  }
  const v=parse(body);
  if(invoiceId) {
    const old=await selectInvoice(db,org.id,invoiceId,true);
    if(old.lifecycle_status!=="DRAFT") reject(409,"Only draft invoices can be edited.");
    if(old.quotation_version_id!==v.quote) reject(400,"The source quotation cannot be changed.");
  }
  const billing=await relations(db,org.id,v), encrypted=sealBilling(billing);
  const values=[v.client,v.caseId,v.stage,v.engagement,v.quote,financialYear(v.invoiceDate),v.invoiceDate,v.due,encrypted,v.subtotal,v.discount,v.cgst,v.sgst,v.igst,v.total,v.mode,v.terms,v.notes];
  if(invoiceId) {
    await db.query("UPDATE invoices SET client_id=?,case_id=?,case_stage_id=?,engagement_id=?,quotation_version_id=?,financial_year=?,invoice_date=?,due_date=?,billing_details=?,subtotal=?,discount_amount=?,cgst_amount=?,sgst_amount=?,igst_amount=?,total_amount=?,tax_mode=?,payment_terms=?,notes=? WHERE id=? AND organization_id=?",[...values,invoiceId,org.id]);
    await db.query("DELETE FROM invoice_items WHERE invoice_id=?",[invoiceId]);
  } else {
    const [r]=await db.query("INSERT INTO invoices(organization_id,client_id,case_id,case_stage_id,engagement_id,quotation_version_id,financial_year,invoice_date,due_date,billing_details,subtotal,discount_amount,cgst_amount,sgst_amount,igst_amount,total_amount,tax_mode,payment_terms,notes,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",[org.id,...values,org.userId]);
    invoiceId=r.insertId;
  }
  await insertItems(db,invoiceId,v.items);
  await audit(db,invoiceId,req.params.id?"DRAFT_UPDATED":"CREATED",org.userId,null,{total:v.total});
  return {status:req.params.id?200:201,body:{data:{id:Number(invoiceId)}}};
};
export const createInvoice=(req,res)=>transaction(res,db=>saveDraft(db,req,null,null));
export const fromQuotation=(req,res)=>transaction(res,db=>saveDraft(db,req,null,id(req.params.id)||reject(400,"Invalid quotation.")));
export const editInvoice=(req,res)=>transaction(res,db=>saveDraft(db,req,id(req.params.id)||reject(400,"Invalid invoice."),null));

const checkQuoteBalance=async(db,invoice)=>{
  if(!invoice.quotation_version_id) return;
  const [[quote]]=await db.query("SELECT * FROM quotation_versions WHERE id=? FOR UPDATE",[invoice.quotation_version_id]);
  if(!quote||quote.status!=="ACCEPTED") reject(409,"The source quotation is no longer accepted.");
  const [[used]]=await db.query("SELECT COALESCE(SUM(subtotal-discount_amount),0) billed FROM invoices WHERE quotation_version_id=? AND lifecycle_status='ISSUED' AND id<>?",[quote.id,invoice.id]);
  const net=scaled(invoice.subtotal)-scaled(invoice.discount_amount);
  if(scaled(used.billed)+net>scaled(quote.subtotal)-scaled(quote.discount_amount)) reject(409,"This invoice exceeds the remaining agreed quotation fees.");
  const [items]=await db.query("SELECT * FROM invoice_items WHERE invoice_id=?",[invoice.id]);
  for(const item of items) {
    const [[source]]=await db.query("SELECT quantity FROM quotation_items WHERE id=? AND quotation_version_id=?",[item.quotation_item_id,quote.id]);
    const [[prior]]=await db.query("SELECT COALESCE(SUM(ii.quantity),0) qty FROM invoice_items ii JOIN invoices i ON i.id=ii.invoice_id WHERE ii.quotation_item_id=? AND i.lifecycle_status='ISSUED' AND i.id<>?",[item.quotation_item_id,invoice.id]);
    if(!source||scaled(prior.qty)+scaled(item.quantity)>scaled(source.quantity)) reject(409,"A quoted service quantity has already been billed.");
  }
};
export const issueInvoice=(req,res)=>transaction(res,async db=>{
  const org=req.clientOrganization, inv=await selectInvoice(db,org.id,req.params.id,true);
  if(inv.lifecycle_status!=="DRAFT") reject(409,"Only a draft can be issued.");
  if(scaled(inv.total_amount)===0n) reject(400,"Invoice total must be greater than zero.");
  await checkQuoteBalance(db,inv);
  await db.query("INSERT INTO invoice_sequences(organization_id,financial_year,last_number) VALUES(?,?,1) ON DUPLICATE KEY UPDATE last_number=last_number+1",[org.id,inv.financial_year]);
  const [[seq]]=await db.query("SELECT last_number FROM invoice_sequences WHERE organization_id=? AND financial_year=? FOR UPDATE",[org.id,inv.financial_year]);
  const number="INV-"+inv.financial_year+"-"+String(seq.last_number).padStart(4,"0");
  await db.query("UPDATE invoices SET invoice_number=?,lifecycle_status='ISSUED' WHERE id=?",[number,inv.id]);
  await audit(db,inv.id,"ISSUED",org.userId,{status:"DRAFT"},{status:"ISSUED",invoice_number:number});
  return {data:{id:inv.id,invoice_number:number}};
});
export const cancelInvoice=(req,res)=>transaction(res,async db=>{
  const org=req.clientOrganization, inv=await selectInvoice(db,org.id,req.params.id,true), reason=text(req.body?.reason,1000);
  if(!reason) reject(400,"Enter a cancellation reason.");
  if(inv.lifecycle_status==="CANCELLED") reject(409,"Invoice is already cancelled.");
  const [[p]]=await db.query("SELECT COUNT(*) n FROM payments WHERE invoice_id=? AND status='RECORDED'",[inv.id]);
  if(Number(p.n)) reject(409,"Reverse recorded payments before cancelling.");
  await db.query("UPDATE invoices SET lifecycle_status='CANCELLED' WHERE id=?",[inv.id]);
  await db.query("UPDATE invoice_reminders SET status='CANCELLED' WHERE invoice_id=? AND status IN ('PENDING','FAILED','PROCESSING')",[inv.id]);
  await audit(db,inv.id,"CANCELLED",org.userId,{status:inv.lifecycle_status},{reason});
  return {message:"Invoice cancelled."};
});

const paymentJoin = " LEFT JOIN (SELECT invoice_id,SUM(payment_amount) received FROM payments WHERE status='RECORDED' GROUP BY invoice_id) p ON p.invoice_id=i.id ";
const listing = "SELECT i.id,i.invoice_number,i.client_id,i.case_id,i.quotation_version_id,i.financial_year,DATE_FORMAT(i.invoice_date,'%Y-%m-%d') invoice_date,DATE_FORMAT(i.due_date,'%Y-%m-%d') due_date,i.lifecycle_status,i.sent_at,i.total_amount,COALESCE(p.received,0) received_amount,CASE WHEN i.lifecycle_status='ISSUED' THEN i.total_amount-COALESCE(p.received,0) ELSE 0 END outstanding_amount,cl.client_name,c.case_number,s.stage_name, q.quotation_number FROM invoices i JOIN clients cl ON cl.organization_id=i.organization_id AND cl.id=i.client_id LEFT JOIN cases c ON c.organization_id=i.organization_id AND c.id=i.case_id LEFT JOIN quotation_versions v ON v.id=i.quotation_version_id LEFT JOIN quotations q ON q.id=v.quotation_id LEFT JOIN case_stages s ON s.id=COALESCE(i.case_stage_id,q.case_stage_id) " + paymentJoin;
const todayIndia=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()).reduce((a,p)=>(a[p.type]=p.value,a),{});
const withStatus=row=>{const d=todayIndia();return {...row,payment_status:row.lifecycle_status!=="ISSUED"?null:Number(row.outstanding_amount)===0?"PAID":Number(row.received_amount)>0?"PARTIALLY_PAID":"UNPAID",overdue:row.lifecycle_status==="ISSUED"&&Number(row.outstanding_amount)>0&&row.due_date<d.year+"-"+d.month+"-"+d.day};};

export const listInvoices=async(req,res,scope={})=>{
  try {
    const where=["i.organization_id=?"],args=[req.clientOrganization.id];
    for(const [column,value] of [["i.case_id",scope.caseId||req.query.case_id],["i.client_id",scope.clientId||req.query.client_id]]) {
      if(value) {if(!id(value)) reject(400,"Invalid billing filter.");where.push(column+"=?");args.push(id(value));}
    }
    if(req.query.search){const s="%"+text(req.query.search,100).replace(/[\\%_]/g,"\\$&")+"%";where.push("(i.invoice_number LIKE ? OR cl.client_name LIKE ? OR c.case_number LIKE ?)");args.push(s,s,s);}
    if(req.query.lifecycle&&["DRAFT","ISSUED","CANCELLED"].includes(req.query.lifecycle)){where.push("i.lifecycle_status=?");args.push(req.query.lifecycle);}
    const filter=scope.payment||req.query.payment;
    if(filter==="OUTSTANDING"||filter==="OVERDUE"||filter==="UNPAID"||filter==="PARTIALLY_PAID"||filter==="PAID"){
      where.push("i.lifecycle_status='ISSUED'");
      if(filter==="PAID") where.push("i.total_amount=COALESCE(p.received,0)");
      else {where.push("i.total_amount>COALESCE(p.received,0)");if(filter==="UNPAID")where.push("COALESCE(p.received,0)=0");if(filter==="PARTIALLY_PAID")where.push("COALESCE(p.received,0)>0");if(filter==="OVERDUE"){where.push("i.due_date < ?");const d=todayIndia();args.push(d.year+"-"+d.month+"-"+d.day);}}
    }
    const limit=Math.min(100,Math.max(1,Math.floor(Number(req.query.limit)||25))),offset=Math.max(0,Math.floor(Number(req.query.offset)||0));
    const [rows]=await pool.query(listing+" WHERE "+where.join(" AND ")+" ORDER BY i.invoice_date DESC,i.id DESC LIMIT ? OFFSET ?",[...args,limit+1,offset]);
    return res.json({data:rows.slice(0,limit).map(withStatus),pagination:{limit,offset,hasMore:rows.length>limit}});
  }catch(e){return errorResponse(res,e);}
};
export const caseInvoices=(req,res)=>listInvoices(req,res,{caseId:req.params.id});
export const clientInvoices=(req,res)=>listInvoices(req,res,{clientId:req.params.id});
export const summary=async(req,res)=>{
  try {
    const org=req.clientOrganization.id,d=todayIndia(),today=d.year+"-"+d.month+"-"+d.day;
    const where=["i.organization_id=?","i.lifecycle_status='ISSUED'"],args=[org];
    for(const [column,value] of [["i.case_id",req.query.case_id],["i.client_id",req.query.client_id]]) if(value){if(!id(value))reject(400,"Invalid billing filter.");where.push(column+"=?");args.push(id(value));}
    const [[row]]=await pool.query("SELECT COUNT(*) invoice_count,COALESCE(SUM(i.total_amount),0) billed,COALESCE(SUM(COALESCE(p.received,0)),0) received,COALESCE(SUM(i.total_amount-COALESCE(p.received,0)),0) outstanding,COALESCE(SUM(CASE WHEN i.due_date<? AND i.total_amount>COALESCE(p.received,0) THEN i.total_amount-COALESCE(p.received,0) ELSE 0 END),0) overdue FROM invoices i"+paymentJoin+" WHERE "+where.join(" AND "),[today,...args]);
    return res.json({data:row});
  }catch(e){return errorResponse(res,e);}
};
const details=async(db,org,invoiceId)=>{
  const inv=await selectInvoice(db,org,invoiceId);
  const [items]=await db.query("SELECT * FROM invoice_items WHERE invoice_id=? ORDER BY id",[inv.id]);
  const [payments]=await db.query("SELECT p.*,DATE_FORMAT(p.payment_date,'%Y-%m-%d') payment_date,u.first_name,u.last_name FROM payments p JOIN `user` u ON u.id=p.recorded_by WHERE p.organization_id=? AND p.invoice_id=? ORDER BY p.id DESC",[org,inv.id]);
  const [activity]=await db.query("SELECT a.*,u.first_name,u.last_name FROM invoice_activity_logs a JOIN `user` u ON u.id=a.performed_by WHERE a.invoice_id=? ORDER BY a.id DESC",[inv.id]);
  const received=payments.filter(p=>p.status==="RECORDED").reduce((n,p)=>n+scaled(p.payment_amount),0n);
  const balance=inv.lifecycle_status!=="ISSUED"?0n:scaled(inv.total_amount)-received;
  const {billing_details,...safe}=inv;
  return withStatus({...safe,billing:openBilling(billing_details),items,payments,activity,received_amount:money(received),outstanding_amount:money(balance)});
};
export const getInvoice=async(req,res)=>{try{return res.json({data:await details(pool,req.clientOrganization.id,req.params.id)});}catch(e){return errorResponse(res,e);}};
export const getPayments=async(req,res)=>{try{const inv=await selectInvoice(pool,req.clientOrganization.id,req.params.id);const [rows]=await pool.query("SELECT *,DATE_FORMAT(payment_date,'%Y-%m-%d') payment_date FROM payments WHERE organization_id=? AND invoice_id=? ORDER BY id DESC",[req.clientOrganization.id,inv.id]);return res.json({data:rows});}catch(e){return errorResponse(res,e);}};
export const recordPayment=(req,res)=>transaction(res,async db=>{
  const org=req.clientOrganization,inv=await selectInvoice(db,org.id,req.params.id,true),b=req.body||{};
  if(inv.lifecycle_status!=="ISSUED")reject(409,"Payments require an issued invoice.");
  const amount=scaled(b.payment_amount),paymentDate=date(b.payment_date),method=text(b.payment_method,30);
  if(amount===null||amount===0n||!paymentDate||!["UPI","BANK_TRANSFER","CASH","CHEQUE","OTHER"].includes(method))reject(400,"Enter a valid amount, date and payment method.");
  const [[sum]]=await db.query("SELECT COALESCE(SUM(payment_amount),0) received FROM payments WHERE invoice_id=? AND status='RECORDED'",[inv.id]);
  if(amount>scaled(inv.total_amount)-scaled(sum.received))reject(409,"Payment exceeds the outstanding balance.");
  const [r]=await db.query("INSERT INTO payments(organization_id,invoice_id,payment_amount,payment_date,payment_method,transaction_reference,remarks,recorded_by) VALUES(?,?,?,?,?,?,?,?)",
    [org.id,inv.id,money(amount),paymentDate,method,text(b.transaction_reference,180)||null,text(b.remarks,3000)||null,org.userId]);
  await audit(db,inv.id,"PAYMENT_RECORDED",org.userId,null,{payment_id:r.insertId,amount:money(amount),method});
  if(amount===scaled(inv.total_amount)-scaled(sum.received))await db.query("UPDATE invoice_reminders SET status='CANCELLED' WHERE invoice_id=? AND status IN ('PENDING','FAILED','PROCESSING')",[inv.id]);
  return {status:201,body:{data:{id:r.insertId}}};
});
export const reversePayment=(req,res)=>transaction(res,async db=>{
  const org=req.clientOrganization,pid=id(req.params.id),reason=text(req.body?.reason,1000);
  if(!pid||!reason)reject(400,"Provide a payment and reversal reason.");
  const [[p]]=await db.query("SELECT invoice_id FROM payments WHERE organization_id=? AND id=?",[org.id,pid]);
  if(!p)reject(404,"Payment not found.");
  const inv=await selectInvoice(db,org.id,p.invoice_id,true);
  const [[locked]]=await db.query("SELECT status,payment_amount FROM payments WHERE organization_id=? AND id=? FOR UPDATE",[org.id,pid]);
  if(locked.status!=="RECORDED"||inv.lifecycle_status!=="ISSUED")reject(409,"Payment cannot be reversed.");
  await db.query("UPDATE payments SET status='REVERSED',reversal_reason=?,reversed_by=?,reversed_at=UTC_TIMESTAMP() WHERE id=?",[reason,org.userId,pid]);
  await audit(db,inv.id,"PAYMENT_REVERSED",org.userId,{payment_id:pid,amount:locked.payment_amount},{reason});
  if(inv.sent_at) await scheduleReminders(db,org.id,inv);
  return {message:"Payment reversed."};
});
const scheduleReminders=async(db,org,inv)=>{
  for(const offset of [-1,3,7]) {
    const when=new Date(inv.due_date+"T04:30:00Z");when.setUTCDate(when.getUTCDate()+offset);
    if(when.getTime()<=Date.now())continue;
    await db.query("INSERT INTO invoice_reminders(organization_id,invoice_id,remind_at) VALUES(?,?,?) ON DUPLICATE KEY UPDATE status=IF(status='CANCELLED','PENDING',status)",[org,inv.id,when.toISOString().slice(0,19).replace("T"," ")]);
  }
};
export const invoicePdf=async(req,res)=>{
  try {
    const inv=await details(pool,req.clientOrganization.id,req.params.id);
    const pdf=await generateInvoicePdf(inv);
    res.set({"Content-Type":"application/pdf","Content-Disposition":(req.query.download==="1"?"attachment":"inline")+'; filename="'+(inv.invoice_number||"draft-invoice")+'.pdf"',"Cache-Control":"no-store"});
    return res.send(pdf);
  }catch(e){return errorResponse(res,e);}
};
export const sendInvoice=async(req,res)=>{
  const org=req.clientOrganization;
  try {
    const inv=await details(pool,org.id,req.params.id);
    if(inv.lifecycle_status!=="ISSUED")reject(409,"Issue the invoice before sending.");
    if(!inv.client_email)reject(400,"The client needs an email address.");
    const pdf=await generateInvoicePdf(inv);
    await transporter.sendMail({from:inv.billing.firm.name+" <"+process.env.EMAIL_USER+">",to:inv.client_email,subject:"Invoice "+inv.invoice_number,text:"Hello "+inv.client_name+",\n\nPlease find your invoice attached. Amount due: INR "+inv.outstanding_amount+". Due date: "+inv.due_date+".",attachments:[{filename:inv.invoice_number+".pdf",content:pdf,contentType:"application/pdf"}]});
    const db=await pool.getConnection();
    try {
      await db.beginTransaction();const locked=await selectInvoice(db,org.id,inv.id,true);
      await db.query("UPDATE invoices SET sent_at=UTC_TIMESTAMP() WHERE id=?",[inv.id]);
      if(locked.lifecycle_status==="ISSUED"&&Number(inv.outstanding_amount)>0) await scheduleReminders(db,org.id,locked);
      await audit(db,inv.id,"SENT",org.userId);await db.commit();
    }catch(e){await db.rollback();throw e;}finally{db.release();}
    return res.json({message:"Invoice emailed to the client."});
  }catch(e){return errorResponse(res,e);}
};
