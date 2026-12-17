import { billing, can } from "../workspaceAccess.js";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from "react-router-dom";
import api from "../api/axiosInstance.js";

const config=(org,params={})=>({headers:{"X-Organization-Id":String(org)},params:{organization:String(org),...params}});
const url=(path,org,extra={})=>path+"?"+new URLSearchParams({organization:String(org),...extra}).toString();
const money=v=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",minimumFractionDigits:2}).format(Number(v)||0);
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
const day=v=>v?String(v).slice(0,10):"—";
const label=v=>String(v||"").toLowerCase().replaceAll("_"," ").replace(/^./,c=>c.toUpperCase());
const card="rounded-2xl border border-slate-200 bg-white shadow-sm";
const field="mt-1.5 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50";
const primary="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50";
const secondary="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const errorText=e=>e.response?.data?.message||"Unable to complete the billing request.";
const alert=s=>s&&<p role="alert" className="my-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{s}</p>;
const colors={DRAFT:"bg-slate-100 text-slate-600",UNPAID:"bg-amber-50 text-amber-800",PARTIALLY_PAID:"bg-blue-50 text-blue-700",PAID:"bg-emerald-50 text-emerald-700",OVERDUE:"bg-rose-50 text-rose-700",CANCELLED:"bg-slate-100 text-slate-600"};
const badge=r=>{const s=r.overdue?"OVERDUE":r.payment_status||r.lifecycle_status;return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${colors[s]||"bg-indigo-50 text-indigo-700"}`}>{label(s)}</span>;};
const stat=(name,value,accent)=> <div key={name} className={`${card} p-5`}><p className="text-sm font-medium text-slate-500">{name}</p><p className={`mt-2 text-2xl font-semibold ${accent||"text-slate-950"}`}>{money(value)}</p></div>;

function InvoiceTable({rows,org}) {
  if(!rows.length)return <p className="p-10 text-center text-sm text-slate-500">No invoices found.</p>;
  return <div className="overflow-x-auto"><table className="w-full min-w-[800px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr>{["Invoice","Client / case","Due date","Billed","Received","Outstanding","Status"].map(h=><th key={h} className="px-4 py-3">{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{rows.map(r=><tr key={r.id} className="hover:bg-slate-50"><td className="px-4 py-4"><Link className="font-semibold text-indigo-700" to={url("/invoices/"+r.id,org)}>{r.invoice_number||"Draft #"+r.id}</Link><p className="text-xs text-slate-500">{day(r.invoice_date)}{r.sent_at?" · Sent":""}</p></td><td className="px-4 py-4"><p className="font-medium">{r.client_name}</p><p className="text-xs text-slate-500">{r.case_number||"No case"}{r.stage_name?" · "+r.stage_name:""}</p></td><td className="px-4 py-4">{day(r.due_date)}</td><td className="px-4 py-4 font-medium">{money(r.total_amount)}</td><td className="px-4 py-4">{money(r.received_amount)}</td><td className="px-4 py-4 font-medium">{money(r.outstanding_amount)}</td><td className="px-4 py-4">{badge(r)}</td></tr>)}</tbody></table></div>;
}

export function InvoicesOverview() {
  const {organizationId:org,organization}=useOutletContext(),[params,setParams]=useSearchParams();
  const showTotals = can(organization, "analytics");
  const showInvoices = billing(organization);
  const filter=params.get("payment")||"ALL";
  const [search,setSearch]=useState(""),[lifecycle,setLifecycle]=useState(""),[offset,setOffset]=useState(0),[rows,setRows]=useState([]),[summary,setSummary]=useState({}),[more,setMore]=useState(false),[error,setError]=useState(""),[loading,setLoading]=useState(true);
  useEffect(()=>{let active=true;const timer=setTimeout(async()=>{setLoading(true);try{
    const [a,b]=await Promise.all([showInvoices && api.get("/invoices",config(org,{search,lifecycle,payment:filter,case_id:params.get("case_id")||"",client_id:params.get("client_id")||"",offset,limit:25})),showTotals && api.get("/invoices/summary",config(org,{case_id:params.get("case_id")||"",client_id:params.get("client_id")||""}))]);
    if(active){setRows(a?.data?.data || []);setMore(Boolean(a?.data?.pagination.hasMore));setSummary(b?.data?.data || {});setError("");}
  }catch(e){if(active)setError(errorText(e));}finally{if(active)setLoading(false);}},150);return()=>{active=false;clearTimeout(timer);};},[org,search,lifecycle,filter,offset,params,showInvoices,showTotals]);
  if(!["owner","admin"].includes(organization?.role))return alert("Financial access requires an owner or admin role.");
  const changeFilter=v=>{const p=new URLSearchParams(params);v==="ALL"?p.delete("payment"):p.set("payment",v);setParams(p);setOffset(0);};
  return <section><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">Financial workspace</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">Invoices</h1><p className="mt-2 text-sm text-slate-500">Track billing, receipts and outstanding balances.</p></div>{can(organization, "invoices") && <Link className={primary} to={url("/invoices/new",org)}>＋ Create invoice</Link>}</div>
    {showTotals && <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[stat("Total billed",summary.billed),stat("Received",summary.received,"text-emerald-700"),stat("Outstanding",summary.outstanding,"text-indigo-700"),stat("Overdue",summary.overdue,"text-rose-700")]}</div>}
    {alert(error)}{showInvoices && <div className={`${card} mt-6 overflow-hidden`}><div className="flex gap-4 overflow-x-auto border-b border-slate-200 px-4">{[["ALL","All invoices"],["OUTSTANDING","Outstanding"],["OVERDUE","Overdue"],["PAID","Paid"]].map(([v,n])=><button key={v} onClick={()=>changeFilter(v)} className={`whitespace-nowrap border-b-2 py-3 text-sm font-semibold ${filter===v?"border-indigo-600 text-indigo-700":"border-transparent text-slate-500"}`}>{n}</button>)}</div>
      <div className="flex flex-wrap gap-3 p-4"><input className={`${field} mt-0 max-w-md`} placeholder="Search invoice, client or case" aria-label="Search invoices" value={search} onChange={e=>{setSearch(e.target.value);setOffset(0);}}/><select aria-label="Lifecycle filter" className={`${field} mt-0 w-auto`} value={lifecycle} onChange={e=>{setLifecycle(e.target.value);setOffset(0);}}><option value="">All lifecycle statuses</option>{["DRAFT","ISSUED","CANCELLED"].map(s=><option key={s} value={s}>{label(s)}</option>)}</select></div>
      {loading?<p className="p-8 text-center text-sm text-slate-500">Loading invoices…</p>:<InvoiceTable rows={rows} org={org}/>}
      <div className="flex justify-end gap-2 border-t border-slate-100 p-4"><button className={secondary} disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-25))}>Previous</button><button className={secondary} disabled={!more} onClick={()=>setOffset(offset+25)}>Next</button></div>
    </div>}</section>;
}

const blankItem=()=>({service_name:"",sac_code:"",quantity:"1",unit_price:"",discount_amount:"0",tax_rate:"0",quotation_item_id:null});
const blank=()=>({client_id:"",case_id:"",case_stage_id:"",quotation_version_id:null,engagement_id:null,invoice_date:today(),due_date:today(),billing_address:"",firm_address:"",firm_gstin:"",tax_mode:"NONE",payment_terms:"",notes:"",items:[blankItem()]});
const addressOf=c=>[c.address,c.city,c.state,c.pincode].filter(Boolean).join(", ");
const prefillQuote=(q,f)=>{
  let remaining=Math.round(Number(q.version.discount_amount)*100);
  const items=q.version.items.map(i=>{const gross=Math.round(Number(i.quantity)*Number(i.unit_price)*100),discount=Math.min(gross,remaining);remaining-=discount;return {service_name:i.service_name,sac_code:"",quantity:String(i.quantity),unit_price:String(i.unit_price),discount_amount:(discount/100).toFixed(2),tax_rate:String(i.tax_rate),quotation_item_id:i.id};});
  return {...f,client_id:String(q.client_id),case_id:q.case_id?String(q.case_id):"",case_stage_id:q.case_stage_id?String(q.case_stage_id):"",quotation_version_id:q.version.id,engagement_id:q.engagement?.id||null,tax_mode:Number(q.version.tax_rate)?"":"NONE",items};
};

export function InvoiceForm({edit=false}) {
  const {organizationId:org,organization}=useOutletContext(),{id}=useParams(),[params]=useSearchParams(),navigate=useNavigate();
  const useQuotes = can(organization, "quotations");
  const [form,setForm]=useState(blank),[clients,setClients]=useState([]),[cases,setCases]=useState([]),[stages,setStages]=useState([]),[quotes,setQuotes]=useState([]),[error,setError]=useState(""),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[quoteId,setQuoteId]=useState(useQuotes ? params.get("quotation_id")||"" : "");
  useEffect(()=>{let active=true;async function load(){try{
    const [cl,cs,qs,st]=await Promise.all([api.get("/clients",config(org,{status:"ACTIVE",limit:100})),api.get("/cases",config(org,{status:"ALL",limit:100})),useQuotes ? api.get("/quotations",config(org,{status:"ACCEPTED"})) : {data:{data:[]}},api.get("/case-stages",config(org))]);
    if(!active)return;setClients(cl.data.data);setCases(cs.data.data);setQuotes(qs.data.data);setStages(st.data.data);
    if(edit){const r=await api.get("/invoices/"+id,config(org));const v=r.data.data;if(active){setForm({client_id:String(v.client_id),case_id:v.case_id?String(v.case_id):"",case_stage_id:v.case_stage_id?String(v.case_stage_id):"",quotation_version_id:v.quotation_version_id,engagement_id:v.engagement_id,invoice_date:v.invoice_date,due_date:v.due_date,billing_address:v.billing.client.address,firm_address:v.billing.firm.address,firm_gstin:v.billing.firm.gstin||"",tax_mode:v.tax_mode,payment_terms:v.payment_terms||"",notes:v.notes||"",items:v.items});setQuoteId(v.quotation_version_id?String(qs.data.data.find(q=>q.current_version_id===v.quotation_version_id)?.id||""):"");}}
    else if(useQuotes && params.get("quotation_id")){const r=await api.get("/quotations/"+params.get("quotation_id"),config(org));const q=r.data.data;const c=await api.get("/clients/"+q.client_id,config(org));if(active)setForm(f=>({...prefillQuote(q,f),billing_address:addressOf(c.data.data)}));}
    else if(params.get("client_id")){const c=await api.get("/clients/"+params.get("client_id"),config(org));if(active)setForm(f=>({...f,client_id:String(c.data.data.id),billing_address:addressOf(c.data.data)}));}
    else if(params.get("case_id")){const r=await api.get("/cases/"+params.get("case_id"),config(org));const c=await api.get("/clients/"+r.data.data.client_id,config(org));if(active)setForm(f=>({...f,case_id:String(r.data.data.id),client_id:String(r.data.data.client_id),billing_address:addressOf(c.data.data)}));}
  }catch(e){if(active)setError(errorText(e));}finally{if(active)setLoading(false);}}void load();return()=>{active=false;};},[org,id,edit,params,useQuotes]);
  const change=(k,v)=>setForm(f=>({...f,[k]:v}));
  const changeItem=(n,k,v)=>setForm(f=>({...f,items:f.items.map((i,x)=>x===n?{...i,[k]:v}:i)}));
  const selectQuote=async value=>{setQuoteId(value);setError("");if(!value){setForm(f=>({...blank(),firm_address:f.firm_address,firm_gstin:f.firm_gstin}));return;}setBusy(true);try{
    const r=await api.get("/quotations/"+value,config(org)),q=r.data.data,c=await api.get("/clients/"+q.client_id,config(org));
    setForm(f=>({...prefillQuote(q,f),billing_address:addressOf(c.data.data)}));
  }catch(e){setError(errorText(e));}finally{setBusy(false);}};
  const selectClient=async value=>{setForm(f=>({...f,client_id:value,case_id:"",case_stage_id:"",billing_address:""}));if(value)try{const r=await api.get("/clients/"+value,config(org));setForm(f=>f.client_id===value?{...f,billing_address:addressOf(r.data.data)}:f);}catch(e){setError(errorText(e));}};
  const totals=useMemo(()=>form.items.reduce((a,i)=>{const gross=Math.round((Number(i.quantity)||0)*(Number(i.unit_price)||0)*100)/100,discount=Number(i.discount_amount)||0,tax=form.tax_mode==="NONE"?0:Math.round((gross-discount)*(Number(i.tax_rate)||0))/100;return {subtotal:a.subtotal+gross,discount:a.discount+discount,tax:a.tax+tax,total:a.total+gross-discount+tax};},{subtotal:0,discount:0,tax:0,total:0}),[form.items,form.tax_mode]);
  const submit=async e=>{e.preventDefault();setBusy(true);setError("");try{
    const r=edit?await api.put("/invoices/"+id,form,config(org)):quoteId?await api.post("/quotations/"+quoteId+"/invoices",form,config(org)):await api.post("/invoices",form,config(org));
    navigate(url("/invoices/"+r.data.data.id,org));
  }catch(err){setError(errorText(err));}finally{setBusy(false);}};
  const quoted=Boolean(form.quotation_version_id);
  return <section><Link className="text-sm font-semibold text-indigo-700" to={url(edit?"/invoices/"+id:"/invoices",org)}>← Back to {edit?"invoice":"invoices"}</Link><h1 className="mt-4 text-3xl font-semibold">{edit?"Edit draft invoice":"Create invoice"}</h1><p className="mt-2 text-sm text-slate-500">Prepare a draft from an accepted quotation or enter billing details manually.</p>{alert(error)}
    {loading?<p className="mt-5 text-sm text-slate-500">Loading form…</p>:<form onSubmit={submit} className="mt-6 grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.8fr)]"><div className="space-y-5">
      <div className={`${card} p-5`}><h2 className="text-lg font-semibold">Invoice information</h2><div className="mt-4 grid gap-4 sm:grid-cols-2">
        {useQuotes && <label className="text-sm font-medium sm:col-span-2">Source<select className={field} disabled={edit} value={quoteId} onChange={e=>void selectQuote(e.target.value)}><option value="">Manual invoice</option>{quotes.map(q=><option key={q.id} value={q.id}>{q.quotation_number} · {q.client_name} · {q.stage_name||"General"}</option>)}</select></label>}
        <label className="text-sm font-medium">Client *<select required className={field} disabled={quoted||edit} value={form.client_id} onChange={e=>void selectClient(e.target.value)}><option value="">Select client</option>{clients.map(c=><option key={c.id} value={c.id}>{c.client_name}</option>)}</select></label>
        <label className="text-sm font-medium">Case<select className={field} disabled={quoted||edit||!form.client_id} value={form.case_id} onChange={e=>setForm(f=>({...f,case_id:e.target.value,case_stage_id:""}))}><option value="">No case</option>{cases.filter(c=>String(c.client_id)===form.client_id).map(c=><option key={c.id} value={c.id}>{c.case_number} · {c.case_title}</option>)}</select></label>
        {form.case_id&&<label className="text-sm font-medium sm:col-span-2">Case stage<select className={field} disabled={quoted||edit} value={form.case_stage_id} onChange={e=>change("case_stage_id",e.target.value)}><option value="">No stage</option>{stages.filter(s=>s.case_type===cases.find(c=>String(c.id)===String(form.case_id))?.case_type).map(s=><option key={s.id} value={s.id}>{s.stage_name}</option>)}</select></label>}
        <label className="text-sm font-medium">Invoice date *<input required type="date" className={field} value={form.invoice_date} onChange={e=>change("invoice_date",e.target.value)}/></label>
        <label className="text-sm font-medium">Due date *<input required type="date" min={form.invoice_date} className={field} value={form.due_date} onChange={e=>change("due_date",e.target.value)}/></label>
      </div></div>
      <div className={`${card} p-5`}><h2 className="text-lg font-semibold">Billing details</h2><p className="mt-1 text-sm text-slate-500">These details are saved with the invoice.</p><div className="mt-4 space-y-4">
        <label className="block text-sm font-medium">Client billing address *<textarea required rows={3} className={field} value={form.billing_address} onChange={e=>change("billing_address",e.target.value)}/></label>
        <label className="block text-sm font-medium">{organization?.name} · Firm billing address *<textarea required rows={3} className={field} value={form.firm_address} onChange={e=>change("firm_address",e.target.value)}/></label>
        <label className="block text-sm font-medium">Firm GSTIN<input maxLength={15} className={field} value={form.firm_gstin} onChange={e=>change("firm_gstin",e.target.value.toUpperCase())}/></label>
        <label className="block text-sm font-medium">Payment terms<textarea rows={2} className={field} value={form.payment_terms} onChange={e=>change("payment_terms",e.target.value)}/></label>
        <label className="block text-sm font-medium">Notes<textarea rows={2} className={field} value={form.notes} onChange={e=>change("notes",e.target.value)}/></label>
      </div></div></div>
      <div className={`${card} p-5`}><h2 className="text-lg font-semibold">Services and tax</h2><label className="mt-4 block text-sm font-medium">GST treatment<select required className={field} value={form.tax_mode} onChange={e=>change("tax_mode",e.target.value)}>{quoted&&form.items.some(i=>Number(i.tax_rate)>0)&&<option value="">Select GST treatment</option>}{(!quoted||!form.items.some(i=>Number(i.tax_rate)>0))&&<option value="NONE">No GST</option>}<option value="INTRA">Intra-state · CGST + SGST</option><option value="INTER">Inter-state · IGST</option></select></label>
        <div className="mt-4 space-y-3">{form.items.map((i,n)=><div key={n} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3"><div className="flex justify-between"><span className="text-xs font-semibold uppercase text-slate-500">Service {n+1}</span><button type="button" disabled={quoted||form.items.length===1} className="text-xs font-semibold text-rose-700 disabled:opacity-30" onClick={()=>change("items",form.items.filter((_,x)=>x!==n))}>Remove</button></div>
          <input required aria-label="Service name" placeholder="Service name" disabled={quoted} className={field} value={i.service_name} onChange={e=>changeItem(n,"service_name",e.target.value)}/>
          <input aria-label="SAC code" placeholder="SAC code (optional)" className={field} value={i.sac_code||""} onChange={e=>changeItem(n,"sac_code",e.target.value)}/>
          <div className="mt-2 grid grid-cols-2 gap-2">{[["quantity","Quantity"],["unit_price","Unit price (₹)"],["discount_amount","Discount (₹)"],["tax_rate","GST (%)"]].map(([k,caption])=><label key={k} className="text-xs text-slate-600">{caption}<input required type="number" step="0.01" min={k==="quantity"?"0.01":"0"} max={k==="tax_rate"?"100":undefined} disabled={quoted&&["unit_price","tax_rate"].includes(k)||k==="tax_rate"&&form.tax_mode==="NONE"} className={field} value={i[k]} onChange={e=>changeItem(n,k,e.target.value)}/></label>)}</div>
        </div>)}</div>
        <button type="button" disabled={quoted} className={`${secondary} mt-3 w-full`} onClick={()=>change("items",[...form.items,blankItem()])}>＋ Add service</button>
        <div className="mt-5 space-y-3 border-t border-slate-200 pt-4">{[["Subtotal",totals.subtotal],["Discount",-totals.discount],["GST",form.tax_mode==="NONE"?0:totals.tax],["Invoice total",totals.total]].map(([k,v],i)=><div key={k} className={`flex justify-between ${i===3?"rounded-xl bg-indigo-50 p-3 font-semibold text-indigo-800":"text-sm text-slate-600"}`}><span>{k}</span><span>{money(v)}</span></div>)}</div>
        <button disabled={busy} className={`${primary} mt-5 w-full`}>{busy?"Saving…":"Save draft"}</button>
      </div></form>}</section>;
}

function PaymentDialog({invoice,onClose,onSave,busy}) {
  const [form,setForm]=useState({payment_amount:String(invoice.outstanding_amount),payment_date:today(),payment_method:"BANK_TRANSFER",transaction_reference:"",remarks:""});
  const set=(k,v)=>setForm(f=>({...f,[k]:v}));
  return <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4"><form role="dialog" aria-modal="true" aria-labelledby="payment-title" className={`${card} w-full max-w-lg p-6`} onSubmit={e=>{e.preventDefault();onSave(form);}}>
    <div className="flex justify-between"><div><h2 id="payment-title" className="text-xl font-semibold">Record payment</h2><p className="mt-1 text-sm text-slate-500">{invoice.invoice_number} · {invoice.client_name}</p></div><button type="button" onClick={onClose} aria-label="Close" className="text-xl text-slate-500">×</button></div>
    <p className="mt-4 rounded-xl bg-indigo-50 p-3 text-sm font-semibold text-indigo-800">Outstanding · {money(invoice.outstanding_amount)}</p>
    <div className="mt-4 grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium">Amount (₹) *<input autoFocus required type="number" min="0.01" max={invoice.outstanding_amount} step="0.01" className={field} value={form.payment_amount} onChange={e=>set("payment_amount",e.target.value)}/></label>
    <label className="text-sm font-medium">Payment date *<input required type="date" className={field} value={form.payment_date} onChange={e=>set("payment_date",e.target.value)}/></label>
    <label className="text-sm font-medium">Method<select className={field} value={form.payment_method} onChange={e=>set("payment_method",e.target.value)}>{["BANK_TRANSFER","UPI","CASH","CHEQUE","OTHER"].map(s=><option key={s} value={s}>{label(s)}</option>)}</select></label>
    <label className="text-sm font-medium">Transaction reference<input className={field} value={form.transaction_reference} onChange={e=>set("transaction_reference",e.target.value)}/></label>
    <label className="text-sm font-medium sm:col-span-2">Remarks<textarea rows={3} className={field} value={form.remarks} onChange={e=>set("remarks",e.target.value)}/></label></div>
    <div className="mt-5 flex justify-end gap-2"><button type="button" className={secondary} onClick={onClose}>Cancel</button><button disabled={busy} className={primary}>{busy?"Saving…":"Record payment"}</button></div>
  </form></div>;
}

export function InvoiceDetails() {
  const {organizationId:org,organization}=useOutletContext(),{id}=useParams();
  const [inv,setInv]=useState(null),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[pay,setPay]=useState(false),[tab,setTab]=useState("Overview"),[preview,setPreview]=useState(""),[reason,setReason]=useState(null);
  const load=async()=>{const r=await api.get("/invoices/"+id,config(org));setInv(r.data.data);};
  useEffect(()=>{let active=true;api.get("/invoices/"+id,config(org)).then(r=>{if(active)setInv(r.data.data);}).catch(e=>{if(active)setError(errorText(e));});return()=>{active=false;};},[id,org]);
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);
  const action=async(fn,msg)=>{setBusy(true);setError("");setNotice("");try{await fn();await load();setNotice(msg);setPay(false);setReason(null);}catch(e){setError(errorText(e));}finally{setBusy(false);}};
  const pdf=async download=>{setBusy(true);setError("");try{
    const r=await api.get("/invoices/"+id+"/pdf", {...config(org),responseType:"blob"}),objectUrl=URL.createObjectURL(r.data);
    if(download){const a=document.createElement("a");a.href=objectUrl;a.download=(inv.invoice_number||"draft-invoice")+".pdf";a.click();setTimeout(()=>URL.revokeObjectURL(objectUrl),1000);}
    else setPreview(objectUrl);
  }catch{setError("Could not generate the invoice PDF.");}finally{setBusy(false);}};
  if(!inv)return <section>{alert(error)||<p className="text-sm text-slate-500">Loading invoice…</p>}</section>;
  const canPay=can(organization, "payments") && inv.lifecycle_status==="ISSUED"&&Number(inv.outstanding_amount)>0;
  const reasonSubmit=e=>{e.preventDefault();if(!reason?.text.trim())return;const path=reason.kind==="cancel"?"/invoices/"+id+"/cancel":"/payments/"+reason.id+"/reverse";void action(()=>api.post(path,{reason:reason.text},config(org)),reason.kind==="cancel"?"Invoice cancelled.":"Payment reversed.");};
  return <section><Link to={url("/invoices",org)} className="text-sm font-semibold text-indigo-700">← All invoices</Link>
    <div className="mt-4 flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">Invoice details</p><div className="mt-2 flex items-center gap-3"><h1 className="text-3xl font-semibold">{inv.invoice_number||"Draft #"+inv.id}</h1>{badge(inv)}</div><p className="mt-2 text-sm text-slate-500">{inv.client_name} · {inv.case_number||"No case linked"}</p></div>
      <div className="flex flex-wrap gap-2">{can(organization, "invoices") && <><button className={secondary} disabled={busy} onClick={()=>void pdf(false)}>Preview PDF</button><button className={secondary} disabled={busy} onClick={()=>void pdf(true)}>Download</button></>}
        {can(organization, "invoices") && inv.lifecycle_status==="DRAFT"&&<><Link className={secondary} to={url("/invoices/"+id+"/edit",org)}>Edit draft</Link><button className={primary} disabled={busy} onClick={()=>{if(window.confirm("Issue this invoice? Issued invoices cannot be edited."))void action(()=>api.post("/invoices/"+id+"/issue",{},config(org)),"Invoice issued.");}}>Issue invoice</button></>}
        {can(organization, "invoices") && inv.lifecycle_status==="ISSUED"&&<button className={secondary} disabled={busy} onClick={()=>void action(()=>api.post("/invoices/"+id+"/send",{},config(org)),"Invoice emailed.")}>Send email</button>}
        {canPay&&<button className={primary} onClick={()=>setPay(true)}>Record payment</button>}
        {can(organization, "invoices") && inv.lifecycle_status!=="CANCELLED"&&<button className={secondary} onClick={()=>setReason({kind:"cancel",text:""})}>Cancel invoice</button>}
      </div></div>
    {alert(error)}{notice&&<p role="status" className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
    <div className="mt-6 grid gap-3 sm:grid-cols-3">{[stat("Invoice total",inv.total_amount),stat("Received",inv.received_amount,"text-emerald-700"),stat("Outstanding",inv.outstanding_amount,"text-indigo-700")]}</div>
    <div className="mt-6 flex gap-5 border-b border-slate-200">{["Overview","Payments","Activity"].map(t=><button key={t} onClick={()=>setTab(t)} className={`border-b-2 py-3 text-sm font-semibold ${tab===t?"border-indigo-600 text-indigo-700":"border-transparent text-slate-500"}`}>{t}</button>)}</div>
    {tab==="Overview"&&<div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]"><div className={`${card} p-5`}><h2 className="text-lg font-semibold">Service breakdown</h2><div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b border-slate-200 text-xs text-slate-500"><tr>{["Service","Qty","Unit price","GST","Total"].map(h=><th key={h} className="py-3">{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{inv.items.map(i=><tr key={i.id}><td className="py-3 font-medium">{i.service_name}<p className="text-xs text-slate-500">{i.sac_code}</p></td><td>{Number(i.quantity)}</td><td>{money(i.unit_price)}</td><td>{Number(i.tax_rate)}%</td><td>{money(i.total_amount)}</td></tr>)}</tbody></table></div>
      <div className="mt-5 space-y-2 border-t border-slate-100 pt-4">{[["Subtotal",inv.subtotal],["Discount",-Number(inv.discount_amount)],["CGST",inv.cgst_amount],["SGST",inv.sgst_amount],["IGST",inv.igst_amount],["Total",inv.total_amount]].map(([k,v])=><div key={k} className="flex justify-between text-sm"><span>{k}</span><span className="font-medium">{money(v)}</span></div>)}</div></div>
      <aside className="space-y-4"><div className={`${card} p-5`}><h3 className="font-semibold">Invoice information</h3>{[["Invoice date",day(inv.invoice_date)],["Due date",day(inv.due_date)],["Case",inv.case_number],["Quotation",inv.quotation_number],["Payment terms",inv.payment_terms],["Notes",inv.notes]].map(([k,v])=><div key={k} className="mt-3"><p className="text-xs text-slate-500">{k}</p><p className="text-sm font-medium">{v||"—"}</p></div>)}</div>
      <div className={`${card} p-5`}><h3 className="font-semibold">Bill to</h3><p className="mt-2 text-sm font-medium">{inv.billing.client.name}</p><p className="text-sm text-slate-600">{inv.billing.client.address}</p>{inv.billing.client.gstin&&<p className="text-xs text-slate-500">GSTIN {inv.billing.client.gstin}</p>}</div></aside></div>}
    {tab==="Payments"&&<div className={`${card} mt-5 p-5`}><h2 className="text-lg font-semibold">Payment history</h2>{!inv.payments.length&&<p className="mt-4 text-sm text-slate-500">No payments recorded.</p>}{inv.payments.map(p=><article key={p.id} className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"><div><p className="font-semibold">{money(p.payment_amount)} · {label(p.status)}</p><p className="text-sm text-slate-500">{day(p.payment_date)} · {label(p.payment_method)} · {p.first_name} {p.last_name}</p><p className="text-xs text-slate-500">{p.transaction_reference||p.remarks||p.reversal_reason||""}</p></div>{can(organization, "payments") && p.status==="RECORDED"&&<button className={secondary} onClick={()=>setReason({kind:"reverse",id:p.id,text:""})}>Reverse</button>}</article>)}</div>}
    {tab==="Activity"&&<div className={`${card} mt-5 p-5`}><h2 className="text-lg font-semibold">Activity history</h2>{inv.activity.map(a=><div key={a.id} className="mt-4 border-l-2 border-indigo-200 pl-4"><p className="text-sm font-semibold">{label(a.action)}</p><p className="text-xs text-slate-500">{a.first_name} {a.last_name} · {new Date(a.created_at).toLocaleString()}</p></div>)}</div>}
    {pay&&<PaymentDialog invoice={inv} busy={busy} onClose={()=>setPay(false)} onSave={f=>void action(()=>api.post("/invoices/"+id+"/payments",f,config(org)),"Payment recorded.")}/>}
    {reason&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"><form role="dialog" aria-modal="true" className={`${card} w-full max-w-md p-6`} onSubmit={reasonSubmit}><h2 className="text-lg font-semibold">{reason.kind==="cancel"?"Cancel invoice":"Reverse payment"}</h2><label className="mt-4 block text-sm font-medium">Reason *<textarea required rows={3} className={field} value={reason.text} onChange={e=>setReason({...reason,text:e.target.value})}/></label><div className="mt-4 flex justify-end gap-2"><button type="button" className={secondary} onClick={()=>setReason(null)}>Close</button><button disabled={busy} className={primary}>Confirm</button></div></form></div>}
    {preview&&<div className="fixed inset-0 z-50 flex flex-col bg-slate-900/60 p-4"><div className="mx-auto flex h-full w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-white"><div className="flex items-center justify-between p-3"><h2 className="font-semibold">Invoice PDF preview</h2><button className={secondary} onClick={()=>setPreview("")}>Close</button></div><iframe title="Invoice PDF" src={preview} className="min-h-0 flex-1"/></div></div>}
  </section>;
}

export function BillingPanel({organizationId:org,caseId,clientId}) {
  const [rows,setRows]=useState([]),[summary,setSummary]=useState({}),[error,setError]=useState("");
  const {organization} = useOutletContext();
  const showTotals = can(organization, "analytics");
  const scope=caseId?{case_id:caseId}:{client_id:clientId};
  useEffect(()=>{let active=true;const filter=caseId?{case_id:caseId}:{client_id:clientId};Promise.all([api.get("/invoices",config(org,filter)),showTotals && api.get("/invoices/summary",config(org,filter))]).then(([a,b])=>{if(active){setRows(a.data.data);setSummary(b?.data?.data || {});}}).catch(e=>{if(active)setError(errorText(e));});return()=>{active=false;};},[org,caseId,clientId,showTotals]);
  return <section className={`${card} mt-5 overflow-hidden`}><div className="flex flex-wrap items-center justify-between gap-3 p-5"><div><p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">Billing</p><h2 className="mt-1 text-xl font-semibold">{caseId?"Stage-wise invoices":"Client billing history"}</h2></div>{can(organization, "invoices") && <Link className={primary} to={url("/invoices/new",org,caseId?{case_id:caseId}:{client_id:clientId})}>Create invoice</Link>}</div>
    {alert(error)}{showTotals && <div className="grid gap-3 px-5 pb-5 sm:grid-cols-3">{[stat("Billed",summary.billed),stat("Received",summary.received,"text-emerald-700"),stat("Outstanding",summary.outstanding,"text-indigo-700")]}</div>}
    <InvoiceTable rows={rows} org={org}/><div className="border-t border-slate-100 p-4"><Link className="text-sm font-semibold text-indigo-700" to={url("/invoices",org,scope)}>View billing workspace →</Link></div></section>;
}
