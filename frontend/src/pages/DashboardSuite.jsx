import { lazy, Suspense, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";


import { panel, action, url, money, dateTime, useData } from "../utils/dashboard.js";
export function Section({title,subtitle,link,children}) {
 return <section className={panel}><div className="mb-4 flex items-start justify-between gap-3"><div><h2 className="text-base font-semibold text-slate-900">{title}</h2>{subtitle&&<p className="mt-1 text-xs text-slate-500">{subtitle}</p>}</div>{link&&<Link className="shrink-0 text-xs font-semibold text-indigo-700 hover:underline" to={link}>View all →</Link>}</div>{children}</section>;
}
export function Result({query,children}) {
 if(query.isPending)return <div role="status" className="h-20 animate-pulse rounded-xl bg-slate-100"/>;
 if(query.isError)return <div role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">Could not load this section. <button className="font-semibold underline" onClick={()=>query.refetch()}>Retry</button></div>;
 return children(query.data);
}
export function Metrics({items}) {
 return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{items.map(([label,value,link])=><Link key={label} to={link} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:border-indigo-300 hover:shadow-md sm:p-5"><span className="mb-3 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 font-bold text-indigo-600" aria-hidden="true">▥</span><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{value??"—"}</p></Link>)}</div>;
}
const Chart = lazy(() => import("../components/DashboardChart.jsx"));
function ChartPanel(props) {
 return <Suspense fallback={<div className="h-40 animate-pulse rounded-xl bg-slate-100"/>}><Chart {...props}/></Suspense>;
}
export function OwnerDashboard() {
 const {organizationId:id,organization}=useOutletContext(),base="/organizations/"+id+"/dashboard/";
 const privileged=["owner","admin"].includes(organization?.role);
 const summary=useData(["dashboard",id,"summary"],base+"summary");
 const stages=useData(["dashboard",id,"stages"],base+"case-distribution");
 const hearings=useData(["dashboard",id,"hearings"],base+"upcoming-hearings");
 const work=useData(["dashboard",id,"work"],base+"workload",{},privileged);
 const finance=useData(["dashboard",id,"finance"],base+"financials",{},privileged);
 const attention=useData(["dashboard",id,"attention"],base+"attention",{},privileged);
 const deadlines=useData(["dashboard",id,"deadlines"],base+"deadlines");
 const queue=useData(["dashboard",id,"finance-queue"],base+"finance-queue",{},privileged);
 const activity=useData(["dashboard",id,"activity"],base+"recent-activity",{},privileged);
 return <div className="space-y-6"><div><p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">Workspace / Dashboard</p><h1 className="mt-2 text-3xl font-bold tracking-tight">Organisation overview</h1><p className="mt-1 text-sm text-slate-500">Monitor {organization?.name} and keep upcoming work in view.</p></div>
 <Result query={summary}>{s=><Metrics items={[["Total clients",s.clients,url("/clients",id)],["Active cases",s.activeCases,url("/cases",id,"&status=ACTIVE")],["Closed cases",s.closedCases,url("/cases",id,"&status=CLOSED")],["Hearings this week",s.hearingsWeek,url("/cases/hearings",id)],["Pending tasks",s.pendingTasks,url("/tasks",id)],["Overdue tasks",s.overdueTasks,url("/tasks",id,"&status=OVERDUE")]]}/>}</Result>
 {privileged&&<Result query={finance}>{f=><Metrics items={[["Total billed",money(f.billed),url("/invoices",id)],["Received",money(f.received),url("/invoices",id)],["Outstanding payments",money(f.outstanding),url("/invoices",id)]]}/>}</Result>}
 {privileged&&<Section title="Requires attention" subtitle="Items to review first"><Result query={attention}>{a=><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{[["Overdue tasks",a.overdueTasks,"/tasks","&status=OVERDUE"],["Hearings in 24 hours",a.hearings24h,"/cases/hearings","&view=upcoming"],["Pending approvals",a.pendingApprovals,"/quotations",""],["Overdue invoices",a.overdueInvoices,"/invoices",""],["Unassigned cases",a.unassignedCases,"/cases",""]].map(([l,n,p,q])=><Link key={l} to={url(p,id,q)} className="flex justify-between rounded-xl bg-amber-50 px-3 py-3 text-sm text-amber-900"><span>{l}</span><strong>{n}</strong></Link>)}</div>}</Result></Section>}
 <div className="grid gap-5 xl:grid-cols-2"><Section title="Case stage distribution" subtitle="Active cases by configured stage" link={url("/cases",id)}><Result query={stages}>{rows=>rows.length?<div className="space-y-3">{rows.map(r=><div key={r.id}><div className="mb-1 flex justify-between text-xs"><span>{r.stage_name} · {r.case_type}</span><strong>{r.count}</strong></div><div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-indigo-500" style={{width:100*Number(r.count)/Math.max(...rows.map(x=>Number(x.count)))+"%"}}/></div></div>)}</div>:<p className="text-sm text-slate-500">No active cases yet.</p>}</Result></Section>
 <Section title="Upcoming hearings" link={url("/cases/hearings",id,"&view=upcoming")}><Result query={hearings}>{rows=>rows.length?rows.map(h=><Link key={h.id} to={url("/cases/hearings/"+h.id,id)} className="block border-b border-slate-100 py-3 text-sm"><strong>{h.title}</strong><p className="mt-1 text-xs text-slate-500">{h.case_number} · {h.client_name} · {dateTime(h.hearing_datetime)}</p></Link>):<p className="text-sm text-slate-500">No upcoming hearings.</p>}</Result></Section></div>
 {privileged&&<div className="grid gap-5 xl:grid-cols-2"><Section title="Employee workload" subtitle="Open cases and pending tasks"><Result query={work}>{rows=>rows.length?rows.map(r=><div key={r.id} className="border-b border-slate-100 py-3 text-sm"><div className="flex justify-between gap-2"><span>{r.name}</span><span className="text-slate-500">{r.cases} cases · {r.tasks} tasks</span></div><div className="mt-2 flex h-2 overflow-hidden rounded-full bg-slate-100"><span className="bg-indigo-500" style={{width:100*Number(r.cases)/Math.max(1,...rows.map(x=>Number(x.cases)+Number(x.tasks)))+"%"}}/><span className="bg-teal-500" style={{width:100*Number(r.tasks)/Math.max(1,...rows.map(x=>Number(x.cases)+Number(x.tasks)))+"%"}}/></div></div>):<p>No members.</p>}</Result></Section><Section title="Billing & collections" link={url("/invoices",id)}><Result query={finance}>{f=><><div className="mb-3 flex flex-wrap gap-4 text-sm">{[["Billed",f.billed],["Received",f.received],["Outstanding",f.outstanding]].map(([l,n])=><div key={l}><p className="text-xs text-slate-500">{l}</p><strong>{money(n)}</strong></div>)}</div><ChartPanel data={f.months} keys={[["billed","#6366f1"],["received","#14b8a6"]]}/></>}</Result></Section></div>}
 <div className="grid gap-5 xl:grid-cols-2"><Section title="Upcoming deadlines" link={url("/tasks",id,"&view=upcoming")}><Result query={deadlines}>{rows=>rows.length?rows.map(t=><Link key={t.id} to={url("/tasks/"+t.id,id)} className="block border-b border-slate-100 py-2 text-sm"><strong>{t.title}</strong><p className="text-xs text-slate-500">{t.case_number} · {dateTime(t.due_at)}</p></Link>):<p className="text-sm text-slate-500">No upcoming deadlines.</p>}</Result></Section>
 {privileged&&<Section title="Pending quotations & invoices" link={url("/invoices",id)}><Result query={queue}>{q=><div className="space-y-2 text-sm">{q.quotes.map(r=><Link key={"q"+r.id} to={url("/quotations/"+r.id,id)} className="block text-indigo-700">{r.quotation_number} · Awaiting approval</Link>)}{q.invoices.map(r=><Link key={"i"+r.id} to={url("/invoices/"+r.id,id)} className="block text-indigo-700">{r.invoice_number} · {money(r.balance)} outstanding</Link>)}{!q.quotes.length&&!q.invoices.length&&<p className="text-slate-500">Nothing pending.</p>}</div>}</Result></Section>}</div>
 {privileged&&<Section title="Recent organisation activity" link={url("/activity",id)}><Result query={activity}>{rows=>rows.length?rows.map(r=><Link key={r.id} to={url("/cases/"+r.case_id,id)} className="block border-b border-slate-100 py-2 text-sm">{r.case_number} · {r.action.replaceAll("_"," ")} <span className="text-slate-500">· {r.actor} · {dateTime(r.created_at)}</span></Link>):<p className="text-sm text-slate-500">No recent activity.</p>}</Result></Section>}
 </div>;
}
function datePreset(kind) {
 const now=new Date(Date.now()+330*60000),day=now.toISOString().slice(0,10);
 const from=kind==="today"?day:kind==="week"?new Date(Date.parse(day)-((now.getUTCDay()+6)%7)*86400000).toISOString().slice(0,10):new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1)).toISOString().slice(0,10);
 return {from,to:day};
}
export function AnalyticsPage() {
 const {organizationId:id,organization}=useOutletContext();
 const [report,setReport]=useState("cases"),[filters,setFilters]=useState({from:"",to:"",case_type:"",employee:"",stage:""});
 const allowed=["owner","admin"].includes(organization?.role);
 const q=useData(["analytics",id,report],"/organizations/"+id+"/analytics/"+report,Object.fromEntries(Object.entries(filters).filter(([,v])=>v)),allowed);
 const reports=["cases","stages","hearings","tasks","employees","clients","quotations","financials","ageing"];
 const exportCsv=()=>{const rows=Array.isArray(q.data)?q.data:q.data?.months||[];if(!rows.length)return;const keys=Object.keys(rows[0]);const cell=v=>{let s=String(v??"");if(/^[=+@\\-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};const blob=new Blob([[keys.map(cell).join(","),...rows.map(r=>keys.map(k=>cell(r[k])).join(","))].join("\n")],{type:"text/csv"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=report+"-report.csv";a.click();URL.revokeObjectURL(a.href);};
 if(!allowed)return <section className={panel}>Organisation analytics require owner or admin access.</section>;
 return <div className="space-y-5"><div><p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">Management / Analytics</p><h1 className="mt-2 text-3xl font-bold">Analytics & reports</h1></div>
 <section className={panel}><div className="flex flex-wrap gap-2">{reports.map(r=><button key={r} onClick={()=>setReport(r)} className={r===report?action:"rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-medium capitalize text-slate-700"}>{r}</button>)}</div>
 <div className="mt-4 flex flex-wrap gap-2">{["today","week","month"].map(k=><button key={k} onClick={()=>setFilters(f=>({...f,...datePreset(k)}))} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs capitalize text-slate-600">This {k==="today"?"day":k}</button>)}<button onClick={()=>setFilters({from:"",to:"",case_type:"",employee:"",stage:""})} className="text-xs text-indigo-700">Reset filters</button></div>
 <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{["from","to","case_type","employee","stage"].map(k=><label key={k} className="text-xs font-semibold capitalize text-slate-600">{k.replace("_"," ")}<input type={k==="from"||k==="to"?"date":k==="employee"||k==="stage"?"number":"text"} value={filters[k]} onChange={e=>setFilters({...filters,[k]:e.target.value})} placeholder={k==="employee"||k==="stage"?"ID":""} className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-2 text-sm"/></label>)}</div>
 <p className="mt-2 text-xs text-slate-500">Case filters apply to cases, stages, hearings, tasks, clients and workload. Workload counts use case creation and task due dates. Financial reports use invoice and payment dates.</p></section>
 {(report==="cases"||report==="financials")&&q.data&&<Section title={report==="cases"?"Case trends":"Monthly billing & collections"}><ChartPanel data={report==="cases"?q.data:q.data.months} keys={report==="cases"?[["opened","#6366f1"],["closed","#14b8a6"]]:[["billed","#6366f1"],["received","#14b8a6"]]}/></Section>}
 <Section title={report[0].toUpperCase()+report.slice(1)+" report"}><button onClick={exportCsv} className={action}>Export CSV</button><Result query={q}>{data=>{const rows=Array.isArray(data)?data:data?.months||[];return <div className="mt-4 overflow-x-auto">{rows.length?<table className="w-full text-left text-sm"><thead><tr>{Object.keys(rows[0]).map(k=><th key={k} className="border-b p-2 capitalize">{k.replaceAll("_"," ")}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{Object.values(r).map((v,j)=><td key={j} className="border-b border-slate-100 p-2">{String(v??"—")}</td>)}</tr>)}</tbody></table>:<p className="text-sm text-slate-500">No results for these filters.</p>}</div>;}}</Result></Section>
 </div>;
}
