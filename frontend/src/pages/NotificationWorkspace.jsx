import { useEffect, useState } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import api from "../api/axiosInstance.js";
import { NotificationItem } from "../components/NotificationBell.jsx";
import { notificationConfig, notificationTarget, notificationUrl } from "../utils/notificationManagement.js";

const card="rounded-2xl border border-slate-200 bg-white shadow-sm";
const field="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-indigo-500";
const button="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40";
const primary="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40";
const modules=["CASES","HEARINGS","TASKS","QUOTATIONS","INVOICES","PAYMENTS"];
const label=v=>String(v||"").toLowerCase().replaceAll("_"," ").replace(/^./,c=>c.toUpperCase());
const errorMessage=e=>e.response?.data?.message||"Could not load the workspace.";
const alert=s=>s&&<p role="alert" className="my-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{s}</p>;
const config=(org,params)=>({...notificationConfig(org),params:{organization:org,...params}});

export function NotificationsPage() {
  const {organizationId:org,unreadCount:count,setUnreadCount:setCount}=useOutletContext(),navigate=useNavigate();
  const [rows,setRows]=useState([]),[module,setModule]=useState(""),[unread,setUnread]=useState(false),[offset,setOffset]=useState(0),[more,setMore]=useState(false),[error,setError]=useState(""),[revision,setRevision]=useState(0);
  useEffect(()=>{let active=true;api.get("/notifications",config(org,{module,unread:String(unread),offset,limit:25})).then(r=>{if(active){setRows(r.data.data);setCount(r.data.unread_count);setMore(r.data.pagination.hasMore);setError("");}}).catch(e=>{if(active)setError(errorMessage(e));});return()=>{active=false;};},[org,module,unread,offset,revision,setCount]);
  useEffect(()=>{const refresh=()=>setRevision(v=>v+1);window.addEventListener("firmora:notifications",refresh);return()=>window.removeEventListener("firmora:notifications",refresh);},[]);
  const markAll=async()=>{try{await api.patch("/notifications/read-all",{},notificationConfig(org));setRevision(v=>v+1);}catch(e){setError(errorMessage(e));}};
  const open=async n=>{try{if(!n.is_read)await api.patch("/notifications/"+n.id+"/read",{},notificationConfig(org));navigate(notificationTarget(n,org));}catch(e){setError(errorMessage(e));}};
  return <section><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">Workspace updates</p><h1 className="mt-2 text-3xl font-semibold">Notifications</h1><p className="mt-2 text-sm text-slate-500">{count} unread updates across your organisation.</p></div><div className="flex gap-2"><Link className={button} to={notificationUrl("/notification-preferences",org)}>Preferences</Link><button className={primary} onClick={()=>void markAll()}>Mark all as read</button></div></div>
    {alert(error)}<div className={card+" mt-6 overflow-hidden"}><div className="flex gap-5 border-b border-slate-200 px-5">{[[false,"All"],[true,"Unread"]].map(([v,n])=><button key={n} onClick={()=>{setUnread(v);setOffset(0);}} className={"border-b-2 py-3 text-sm font-semibold "+(unread===v?"border-indigo-600 text-indigo-700":"border-transparent text-slate-500")}>{n}</button>)}</div>
    <div className="p-4"><select aria-label="Filter notifications by module" className={field} value={module} onChange={e=>{setModule(e.target.value);setOffset(0);}}><option value="">All modules</option>{modules.map(m=><option key={m} value={m}>{label(m)}</option>)}</select></div>
    <div className="space-y-1 px-3 pb-3">{rows.length?rows.map(n=><NotificationItem key={n.id} item={n} onOpen={open}/>):<p className="p-10 text-center text-sm text-slate-500">No matching notifications.</p>}</div>
    <div className="flex justify-end gap-2 border-t border-slate-100 p-4"><button className={button} disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-25))}>Previous</button><button className={button} disabled={!more} onClick={()=>setOffset(offset+25)}>Next</button></div></div>
  </section>;
}

export function NotificationPreferences() {
  const {organizationId:org}=useOutletContext();
  const [rows,setRows]=useState([]),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
  useEffect(()=>{let active=true;api.get("/notification-preferences",notificationConfig(org)).then(r=>{if(active)setRows(r.data.data);}).catch(e=>{if(active)setError(errorMessage(e));});return()=>{active=false;};},[org]);
  const toggle=(type,key)=>setRows(list=>list.map(r=>r.type===type?{...r,[key]:!r[key]}:r));
  const save=async()=>{setBusy(true);setError("");setNotice("");try{await api.put("/notification-preferences",{preferences:rows},notificationConfig(org));setNotice("Preferences saved.");}catch(e){setError(errorMessage(e));}finally{setBusy(false);}};
  return <section><Link className="text-sm font-semibold text-indigo-700" to={notificationUrl("/notifications",org)}>← Notifications</Link><h1 className="mt-4 text-3xl font-semibold">Notification preferences</h1><p className="mt-2 text-sm text-slate-500">Choose which updates appear in your inbox and email.</p>{alert(error)}{notice&&<p role="status" className="mt-3 text-sm text-emerald-700">{notice}</p>}
    <div className={card+" mt-6 overflow-hidden"}><div className="grid grid-cols-[1fr_70px_70px] gap-2 bg-slate-50 px-5 py-3 text-xs font-semibold uppercase text-slate-500"><span>Notification type</span><span>In app</span><span>Email</span></div>
      {rows.map(r=><div key={r.type} className="grid grid-cols-[1fr_70px_70px] items-center gap-2 border-t border-slate-100 px-5 py-3"><div><p className="text-sm font-semibold text-slate-800">{r.label}</p><p className="text-xs text-slate-500">{label(r.module)}</p></div>{["in_app_enabled","email_enabled"].map(k=><input key={k} type="checkbox" aria-label={r.label+" "+(k==="email_enabled"?"email":"in app")} checked={r[k]} onChange={()=>toggle(r.type,k)} className="h-4 w-4 accent-indigo-600"/>)}</div>)}
      <div className="flex justify-end border-t border-slate-100 p-4"><button disabled={busy||!rows.length} className={primary} onClick={()=>void save()}>{busy?"Saving…":"Save preferences"}</button></div></div>
  </section>;
}

export function ActivityTimeline({organizationId:org,caseId=null}) {
  const [rows,setRows]=useState([]),[filters,setFilters]=useState({module:"",employee:"",case_id:"",action:"",from:"",to:""}),[offset,setOffset]=useState(0),[more,setMore]=useState(false),[error,setError]=useState("");
  useEffect(()=>{let active=true;api.get(caseId?"/cases/"+caseId+"/activity":"/activity",config(org,{...filters,offset,limit:30})).then(r=>{if(active){setRows(r.data.data);setMore(r.data.pagination.hasMore);setError("");}}).catch(e=>{if(active)setError(errorMessage(e));});return()=>{active=false;};},[org,caseId,filters,offset]);
  const change=(k,v)=>{setFilters(f=>({...f,[k]:v}));setOffset(0);};
  return <section className={card+" mt-5 overflow-hidden"}><div className="p-5"><p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">Audit trail</p><h2 className="mt-1 text-xl font-semibold">{caseId?"Case activity":"Organisation activity"}</h2><p className="mt-1 text-sm text-slate-500">Historical changes across your workspace.</p></div>
    <div className="flex flex-wrap gap-2 border-y border-slate-100 p-4">
      <select aria-label="Activity module" className={field} value={filters.module} onChange={e=>change("module",e.target.value)}><option value="">All modules</option>{modules.map(m=><option key={m} value={m}>{label(m)}</option>)}</select>
      {!caseId&&<><input className={field+" w-28"} type="number" min="1" placeholder="Employee ID" aria-label="Employee ID" value={filters.employee} onChange={e=>change("employee",e.target.value)}/><input className={field+" w-24"} type="number" min="1" placeholder="Case ID" aria-label="Case ID" value={filters.case_id} onChange={e=>change("case_id",e.target.value)}/></>}
      <input className={field+" w-36"} placeholder="Action" aria-label="Action" value={filters.action} onChange={e=>change("action",e.target.value.toUpperCase())}/>
      <label className="text-xs text-slate-500">From<input type="date" className={field+" block"} value={filters.from} onChange={e=>change("from",e.target.value)}/></label>
      <label className="text-xs text-slate-500">To<input type="date" className={field+" block"} value={filters.to} onChange={e=>change("to",e.target.value)}/></label>
    </div>{alert(error)}
    <div className="p-5">{rows.length?rows.map((r,i)=><div key={r.module+":"+r.entity_id+":"+r.action+":"+i} className="flex gap-3 border-l-2 border-indigo-100 pb-5 pl-4"><span className="-ml-[21px] mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-indigo-500"/><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-800">{r.actor_name} · {label(r.action)}</p><p className="mt-1 text-sm text-slate-600">{r.description}</p><p className="mt-1 text-xs text-slate-400">{label(r.module)} · {new Date(r.changed_at).toLocaleString("en-IN")}</p></div></div>):<p className="py-8 text-center text-sm text-slate-500">No matching activity.</p>}</div>
    <div className="flex justify-end gap-2 border-t border-slate-100 p-4"><button className={button} disabled={!offset} onClick={()=>setOffset(Math.max(0,offset-30))}>Previous</button><button className={button} disabled={!more} onClick={()=>setOffset(offset+30)}>Next</button></div>
  </section>;
}
export function OrganisationActivity() {
  const {organizationId:org,organization}=useOutletContext();
  return <section><h1 className="text-3xl font-semibold">Activity log</h1>{["owner","admin"].includes(organization?.role)?<ActivityTimeline organizationId={org}/>:<p className="mt-4 text-sm text-slate-500">Organisation activity requires an owner or admin role.</p>}</section>;
}
