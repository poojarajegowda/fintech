import { useEffect, useState } from "react";
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from "react-router-dom";
import axiosInstance from "../api/axiosInstance.js";
import SearchableSelect from "../components/SearchableSelect.jsx";
import { caseRequestConfig } from "../utils/caseManagement.js";
import { fromOrgDateTimeInput, toOrgDateTimeInput } from "../utils/hearingManagement.js";

const field="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";
const taskUrl=(org,path="")=>"/tasks"+path+"?organization="+encodeURIComponent(org);
const titleCase=(s)=>s.toLowerCase().replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase());
export default function TaskForm(){
 const {organization,organizationId}=useOutletContext(),navigate=useNavigate(),[params]=useSearchParams(),{taskId}=useParams();
 const [cases,setCases]=useState([]),[members,setMembers]=useState([]),[hearings,setHearings]=useState([]);
 const [caseId,setCaseId]=useState(params.get("case_id")||""),[form,setForm]=useState({title:"",description:"",hearing_id:"",assigned_to:"",start_date:"",due_at:"",priority:"MEDIUM",status:"PENDING",reminder_minutes:""});
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState("");
 useEffect(()=>{let active=true;Promise.all([axiosInstance.get("/cases",{...caseRequestConfig(organizationId),params:{organization:String(organizationId),status:"ALL",limit:500}}),axiosInstance.get("/organizations/"+encodeURIComponent(organizationId)+"/members")]).then(([c,m])=>{if(!active)return;setCases((c.data.data||[]).filter(x=>!["CLOSED","ARCHIVED"].includes(x.status)));const self = organization.role === "member";
 setMembers((m.data.data||[]).filter(x=>x.status==="active" && (!self || x.id===m.data.currentUserId)));
 if(self) setForm(current=>({...current,assigned_to:String(m.data.currentUserId)}));}).catch(e=>{if(active)setError(e.response?.data?.message||"Could not load cases and team members.");}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[organizationId,organization.role]);
 useEffect(()=>{let active=true;if(!taskId)return()=>{active=false;};axiosInstance.get("/tasks/"+encodeURIComponent(taskId),caseRequestConfig(organizationId)).then(({data})=>{if(!active)return;const t=data.data;setCaseId(String(t.case_id));setForm({title:t.title,description:t.description||"",hearing_id:t.hearing_id?String(t.hearing_id):"",assigned_to:String(t.assigned_to),start_date:t.start_date||"",due_at:toOrgDateTimeInput(t.due_at),priority:t.priority,status:t.status,reminder_minutes:t.reminder_minutes?String(t.reminder_minutes):""});}).catch(e=>{if(active)setError(e.response?.data?.message||"Could not load this task.");});return()=>{active=false;};},[organizationId,taskId]);
 useEffect(()=>{let active=true;if(!caseId)return()=>{active=false;};axiosInstance.get("/cases/"+encodeURIComponent(caseId)+"/hearings",caseRequestConfig(organizationId)).then(({data})=>{if(active)setHearings((data.data||[]).filter(h=>h.status==="SCHEDULED"));}).catch(()=>{if(active)setHearings([]);});return()=>{active=false;};},[organizationId,caseId]);
 const update=(key,value)=>setForm(current=>({...current,[key]:value}));
 const submit=async(event)=>{event.preventDefault();setBusy(true);setError("");try{const payload={...form,case_id:Number(caseId),hearing_id:form.hearing_id?Number(form.hearing_id):null,assigned_to:Number(form.assigned_to),due_at:fromOrgDateTimeInput(form.due_at),reminder_minutes:form.reminder_minutes||null};if(taskId)await axiosInstance.put("/tasks/"+encodeURIComponent(taskId),payload,caseRequestConfig(organizationId));else await axiosInstance.post("/tasks",payload,caseRequestConfig(organizationId));navigate(taskId?taskUrl(organizationId,"/"+taskId):taskUrl(organizationId),{state:{notice:taskId?"Task updated.":"Task created and assigned."}});}catch(e){setError(e.response?.data?.message||"Could not save the task.");}finally{setBusy(false);}};
 const caseOptions=cases.map(c=>({value:String(c.id),label:c.case_number+" · "+c.client_name+" — "+c.case_title}));
 const memberOptions=members.map(m=>({value:String(m.id),label:[m.first_name,m.last_name].filter(Boolean).join(" ")||m.email}));
 return <section className="mx-auto max-w-4xl">
  <Link to={taskUrl(organizationId)} className="text-sm font-medium text-slate-500 hover:text-indigo-700">← Back to tasks</Link>
  <div className="mt-4"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">{organization?.name} · Task management</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">{taskId?"Edit task":"Create new task"}</h1><p className="mt-2 text-sm text-slate-500">Assign work and set a clear deadline.</p></div>
  <form onSubmit={submit} className="mt-6 space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
   {error&&<p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}
   {loading?<p role="status" className="py-12 text-center text-sm text-slate-500">Loading organization workspace…</p>:<>
    <div><h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Task information</h2><div className="mt-4 grid gap-4 sm:grid-cols-2">
     <label className="text-sm font-medium text-slate-700 sm:col-span-2">Task title <span className="text-rose-500">*</span><input required maxLength="200" value={form.title} onChange={e=>update("title",e.target.value)} placeholder="e.g. Prepare response draft" className={field+" mt-2"}/></label>
     <div className="text-sm font-medium text-slate-700 sm:col-span-2">Associated case <span className="text-rose-500">*</span><SearchableSelect label="Case" value={caseId} options={caseOptions} onChange={setCaseId} placeholder="Select a case"/></div>
     <div className="text-sm font-medium text-slate-700">Assigned employee <span className="text-rose-500">*</span><SearchableSelect label="Assigned employee" value={form.assigned_to} options={memberOptions} onChange={v=>update("assigned_to",v)} placeholder="Select an employee"/></div>
     <label className="text-sm font-medium text-slate-700">Associated hearing<select value={form.hearing_id} onChange={e=>update("hearing_id",e.target.value)} className={field+" mt-2"}><option value="">No hearing linked</option>{hearings.map(h=><option key={h.id} value={h.id}>{h.title+" · "+new Date(h.hearing_datetime).toLocaleString()}</option>)}</select></label>
     <label className="text-sm font-medium text-slate-700">Start date<input type="date" value={form.start_date} onChange={e=>update("start_date",e.target.value)} className={field+" mt-2"}/></label>
     <label className="text-sm font-medium text-slate-700">Due date and time <span className="text-rose-500">*</span><input required type="datetime-local" value={form.due_at} onChange={e=>update("due_at",e.target.value)} className={field+" mt-2"}/></label>
     <label className="text-sm font-medium text-slate-700">Priority<select value={form.priority} onChange={e=>update("priority",e.target.value)} className={field+" mt-2"}>{["URGENT","HIGH","MEDIUM","LOW"].map(p=><option key={p} value={p}>{titleCase(p)}</option>)}</select></label>
     <label className="text-sm font-medium text-slate-700">Email reminder<select value={form.reminder_minutes} onChange={e=>update("reminder_minutes",e.target.value)} className={field+" mt-2"}><option value="">No reminder</option><option value="10080">7 days before</option><option value="1440">1 day before</option><option value="60">1 hour before</option></select></label>
     <label className="text-sm font-medium text-slate-700 sm:col-span-2">Description<textarea value={form.description} onChange={e=>update("description",e.target.value)} rows="4" className={field+" mt-2"} placeholder="Add instructions or context for this task"/></label>
    </div></div>
    {cases.length===0&&<p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Create an active case before scheduling tasks.</p>}
    <div className="flex justify-end gap-2 border-t border-slate-100 pt-5"><Link to={taskId?taskUrl(organizationId,"/"+taskId):taskUrl(organizationId)} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600">Cancel</Link><button disabled={busy||!cases.length||!members.length} className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy?"Saving…":taskId?"Save changes":"Create task"}</button></div>
   </>}
  </form>
 </section>;
}
