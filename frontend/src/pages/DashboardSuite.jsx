import { lazy, Suspense, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";


import { panel, url, money, dateTime, useData } from "../utils/dashboard.js";
import { SuiteHeading, SuiteStats, SuitePanel, SuiteIcon } from "../components/SuiteUI.jsx";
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
const colors=["#6958ed","#38a3ef","#38c5ab","#f1b64d","#a781ed","#ef7898","#7895c8"];
function StageDonut({rows}) {
 const total=rows.reduce((n,r)=>n+Number(r.count),0);let offset=0;
 const segments=rows.map((r,i)=>{const from=offset;offset+=total?Number(r.count)/total*100:0;return colors[i%colors.length]+" "+from+"% "+offset+"%";});
 return <div className="suite-donut-layout"><div className="suite-donut" style={{background:total?"conic-gradient("+segments.join(",")+")":"#e9edf4"}}><div><strong>{total}</strong><small>Active cases</small></div></div>
 <div className="suite-legend">{rows.map((r,i)=><div key={r.id}><i style={{background:colors[i%colors.length]}}/><span>{r.stage_name}<small>{r.case_type}</small></span><strong>{r.count}</strong></div>)}</div></div>;
}
export function OwnerDashboard() {
 const {organizationId:id,organization}=useOutletContext(),base="/organizations/"+id+"/dashboard/",owner=organization?.role==="owner";
 const summary=useData(["dashboard",id,"summary"],base+"summary",{},owner);
 const stages=useData(["dashboard",id,"stages"],base+"case-distribution",{},owner);
 const hearings=useData(["dashboard",id,"hearings"],base+"upcoming-hearings",{},owner);
 const work=useData(["dashboard",id,"work"],base+"workload",{},owner);
 const finance=useData(["dashboard",id,"finance"],base+"financials",{},owner);
 const attention=useData(["dashboard",id,"attention"],base+"attention",{},owner);
 const deadlines=useData(["dashboard",id,"deadlines"],base+"deadlines",{},owner);
 const queue=useData(["dashboard",id,"finance-queue"],base+"finance-queue",{},owner);
 const activity=useData(["dashboard",id,"activity"],base+"recent-activity",{},owner);
 if(!owner)return <SuitePanel title="Owner dashboard"><p className="text-sm text-slate-600">This overview is available to the organisation owner.</p><Link className="suite-link" to={url("/cases/my",id)}>Open my cases →</Link></SuitePanel>;
 return <div>
  <SuiteHeading crumb={organization?.name+" / Dashboard"} title="Organisation Overview" description="Monitor your firm's performance and daily work."/>
  <Result query={summary}>{s=><Result query={finance}>{f=><SuiteStats items={[
    {label:"Total clients",value:s.clients,icon:"clients",to:url("/clients",id)},
    {label:"Active cases",value:s.activeCases,icon:"cases",tone:"blue",to:url("/cases",id,"&status=ACTIVE")},
    {label:"Closed cases",value:s.closedCases,icon:"tasks",tone:"green",to:url("/cases",id,"&status=CLOSED")},
    {label:"Hearings this week",value:s.hearingsWeek,icon:"calendar",tone:"orange",to:url("/cases/hearings",id,"&view=upcoming")},
    {label:"Pending tasks",value:s.pendingTasks,icon:"tasks",tone:"blue",to:url("/tasks",id)},
    {label:"Overdue tasks",value:s.overdueTasks,icon:"alert",tone:"red",to:url("/tasks",id,"&status=OVERDUE")},
    {label:"Total billed",value:money(f.billed),icon:"money",tone:"green",to:url("/invoices",id)},
    {label:"Outstanding",value:money(f.outstanding),icon:"money",tone:"orange",to:url("/invoices",id)}
  ]}/>}</Result>}</Result>
  <div className="suite-grid-2 suite-chart-grid">
   <SuitePanel title="Cases by stage" subtitle="Active case distribution" to={url("/cases",id)}><Result query={stages}>{rows=><StageDonut rows={rows}/>}</Result></SuitePanel>
   <SuitePanel title="Revenue overview" subtitle="Billed and received by month" to={url("/analytics",id)}><Result query={finance}>{f=><ChartPanel data={f.months} keys={[["billed","#6958ed"],["received","#43c8b1"]]}/>}</Result></SuitePanel>
  </div>
  <div className="suite-grid-3">
   <SuitePanel title="Requires attention"><Result query={attention}>{a=><div>{[["Overdue tasks",a.overdueTasks,"/tasks","&status=OVERDUE"],["Hearings in 24 hours",a.hearings24h,"/cases/hearings","&view=upcoming"],["Pending approvals",a.pendingApprovals,"/quotations",""],["Overdue invoices",a.overdueInvoices,"/invoices",""],["Unassigned cases",a.unassignedCases,"/cases",""]].map(([l,n,path,q])=><Link key={l} to={url(path,id,q)} className="suite-row"><span className="suite-alert-dot"><SuiteIcon name="alert" size={14}/></span><strong className="grow">{l}</strong><b className="suite-count">{n}</b></Link>)}</div>}</Result></SuitePanel>
   <SuitePanel title="Upcoming hearings" to={url("/cases/hearings",id,"&view=upcoming")}><Result query={hearings}>{rows=>rows.length?rows.slice(0,4).map(h=><Link key={h.id} to={url("/cases/hearings/"+h.id,id)} className="suite-row"><span className="suite-row-icon"><SuiteIcon name="calendar" size={15}/></span><span><strong>{h.case_number}</strong><small>{h.client_name} · {dateTime(h.hearing_datetime)}</small></span></Link>):<p className="suite-empty">No upcoming hearings.</p>}</Result></SuitePanel>
   <SuitePanel title="Employee workload" subtitle="Open cases and tasks"><Result query={work}>{rows=>rows.length?rows.slice(0,5).map(r=><div key={r.id} className="suite-work-row"><div><strong>{r.name}</strong><small>{r.cases} cases · {r.tasks} tasks</small></div><div className="suite-progress"><i style={{width:100*Number(r.cases)/Math.max(1,...rows.map(x=>Number(x.cases)+Number(x.tasks)))+"%"}}/><i style={{width:100*Number(r.tasks)/Math.max(1,...rows.map(x=>Number(x.cases)+Number(x.tasks)))+"%"}}/></div></div>):<p className="suite-empty">No members.</p>}</Result></SuitePanel>
  </div>
  <div className="suite-grid-2">
   <SuitePanel title="Upcoming deadlines" to={url("/tasks",id,"&view=upcoming")}><Result query={deadlines}>{rows=>rows.length?rows.slice(0,5).map(t=><Link key={t.id} to={url("/tasks/"+t.id,id)} className="suite-row"><span className="suite-row-icon"><SuiteIcon name="clock" size={15}/></span><span><strong>{t.title}</strong><small>{t.case_number} · {dateTime(t.due_at)}</small></span></Link>):<p className="suite-empty">No upcoming deadlines.</p>}</Result></SuitePanel>
   <SuitePanel title="Recent activity" to={url("/activity",id)}><Result query={activity}>{rows=>rows.length?rows.slice(0,5).map(r=><Link key={r.id} to={url("/cases/"+r.case_id,id)} className="suite-row"><span><strong>{r.case_number} · {r.action.replaceAll("_"," ")}</strong><small>{r.actor} · {dateTime(r.created_at)}</small></span></Link>):<p className="suite-empty">No recent activity.</p>}</Result></SuitePanel>
  </div>
  <SuitePanel title="Pending quotations & invoices" to={url("/invoices",id)}><Result query={queue}>{q=><div>{q.quotes.map(r=><Link key={"q"+r.id} to={url("/quotations/"+r.id,id)} className="suite-row">{r.quotation_number} · Awaiting approval</Link>)}{q.invoices.map(r=><Link key={"i"+r.id} to={url("/invoices/"+r.id,id)} className="suite-row">{r.invoice_number} · {money(r.balance)} outstanding</Link>)}{!q.quotes.length&&!q.invoices.length&&<p className="suite-empty">Nothing pending.</p>}</div>}</Result></SuitePanel>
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
 const allowed=["owner","admin"].includes(organization?.role),params=Object.fromEntries(Object.entries(filters).filter(([,v])=>v));
 const base="/organizations/"+id+"/analytics/";
 const q=useData(["analytics",id,report],base+report,params,allowed);
 const overview=useData(["analytics",id,"overview"],base+"overview",params,allowed);
 const stages=useData(["analytics",id,"stage-distribution"],base+"stage-distribution",params,allowed);
 const trends=useData(["analytics",id,"cases"],base+"cases",params,allowed);
 const reports=[["cases","Case analytics"],["stages","Stages"],["hearings","Hearing analytics"],["tasks","Task analytics"],["employees","Employee workload"],["clients","Clients"],["quotations","Quotations"],["financials","Billing"],["ageing","Ageing"]];
 const exportCsv=()=>{
  const rows=Array.isArray(q.data)?q.data:q.data?.months||[];if(!rows.length)return;
  const keys=Object.keys(rows[0]),cell=v=>{let s=String(v??"");if(/^[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
  const blob=new Blob([[keys.map(cell).join(","),...rows.map(r=>keys.map(k=>cell(r[k])).join(","))].join("\n")],{type:"text/csv"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=report+"-report.csv";a.click();URL.revokeObjectURL(a.href);
 };
 if(!allowed)return <SuitePanel title="Analytics & Reports"><p className="suite-empty">Organisation analytics require owner or admin access.</p></SuitePanel>;
 return <div>
  <SuiteHeading crumb={organization?.name+" / Analytics"} title="Analytics & Reports" description="Explore organisation performance and operational trends.">
   <button className="suite-button" onClick={exportCsv}>Export CSV</button>
  </SuiteHeading>
  <div className="suite-tabs" role="tablist" aria-label="Report type">{reports.map(([r,label])=><button role="tab" aria-selected={r===report} key={r} onClick={()=>setReport(r)} className={"suite-tab"+(r===report?" active":"")}>{label}</button>)}</div>
  <div className="suite-filters">
   {["today","week","month"].map(k=><button key={k} onClick={()=>setFilters(f=>({...f,...datePreset(k)}))} className="suite-filter">This {k==="today"?"day":k}</button>)}
   {["from","to","case_type","employee","stage"].map(k=><label key={k} className="suite-filter-label">{k.replace("_"," ")}<input type={k==="from"||k==="to"?"date":k==="employee"||k==="stage"?"number":"text"} value={filters[k]} onChange={e=>setFilters({...filters,[k]:e.target.value})} placeholder={k==="employee"||k==="stage"?"ID":""} className="suite-filter"/></label>)}
   <button className="suite-link" onClick={()=>setFilters({from:"",to:"",case_type:"",employee:"",stage:""})}>Reset</button>
  </div>
  <Result query={overview}>{o=><SuiteStats items={[
   {label:"Cases opened",value:o.opened,icon:"cases",tone:"violet"},
   {label:"Cases closed",value:o.closed,icon:"tasks",tone:"green"},
   {label:"Active cases",value:o.active,icon:"chart",tone:"blue"},
   {label:"Avg. days to close",value:o.avgDays,icon:"clock",tone:"orange"}
  ]}/>}</Result>
  {report==="cases"&&<div className="suite-grid-2 suite-chart-grid">
   <SuitePanel title="Cases opened vs closed"><Result query={trends}>{rows=><ChartPanel data={rows} mode="line" keys={[["opened","#6958ed"],["closed","#38bda8"]]}/>}</Result></SuitePanel>
   <SuitePanel title="Case distribution by stage" subtitle="Current stages of cases opened in this period"><Result query={stages}>{rows=>rows.length?rows.map((r,i)=><div className="suite-bar-row" key={r.id}><span>{r.stage_name}</span><div><i style={{width:100*Number(r.count)/Math.max(1,...rows.map(x=>Number(x.count)))+"%",background:colors[i%colors.length]}}/></div><strong>{r.count}</strong></div>):<p className="suite-empty">No cases in this period.</p>}</Result></SuitePanel>
  </div>}
  {report==="financials"&&q.data&&<SuitePanel title="Monthly billing & collections"><ChartPanel data={q.data.months} keys={[["billed","#6958ed"],["received","#38bda8"]]}/></SuitePanel>}
  <SuitePanel title={reports.find(([r])=>r===report)?.[1]||"Report"}>
   <Result query={q}>{data=>{const rows=Array.isArray(data)?data:data?.months||[];return rows.length?<div className="suite-table-wrap"><table className="suite-table"><thead><tr>{Object.keys(rows[0]).map(k=><th key={k}>{k.replaceAll("_"," ")}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{Object.values(r).map((v,j)=><td key={j}>{String(v??"—")}</td>)}</tr>)}</tbody></table></div>:<p className="suite-empty">No results for these filters.</p>;}}</Result>
  </SuitePanel>
 </div>;
}
