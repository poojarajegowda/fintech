import { queryClient } from "../queryClient.js";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import api from "../api/axiosInstance.js";
import NotificationBell from "../components/NotificationBell.jsx";
import { Result } from "./DashboardSuite.jsx";
import { SuiteHeading, SuiteIcon, SuitePanel } from "../components/SuiteUI.jsx";
import { panel, url, useData, dateTime } from "../utils/dashboard.js";

export function GlobalSearch() {
 const [term,setTerm]=useState(""),[focused,setFocused]=useState(false);
 const q=useQuery({queryKey:["global-search",term.trim()],queryFn:async()=> (await api.get("/home/search",{params:{q:term}})).data.data,enabled:term.trim().length>=2&&focused,staleTime:15000});
 return <div className="relative w-full max-w-sm"><input type="search" aria-label="Search across organisations" placeholder="Search cases, clients, tasks…" value={term} onFocus={()=>setFocused(true)} onBlur={()=>setTimeout(()=>setFocused(false),180)} onChange={e=>setTerm(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-indigo-500"/>
 {focused&&term.trim().length>=2&&<div className="absolute left-0 right-0 top-12 z-50 rounded-xl border border-slate-200 bg-white p-2 shadow-xl"><Result query={q}>{rows=>rows.length?rows.map(r=><Link key={r.type+":"+r.id+":"+r.organizationId} onClick={()=>{setTerm("");setFocused(false);}} to={url(({case:"/cases/",client:"/clients/",task:"/tasks/"})[r.type]+r.id,r.organizationId)} className="block rounded-lg px-3 py-2 text-sm hover:bg-indigo-50"><strong>{r.label}</strong><span className="block text-xs capitalize text-slate-500">{r.type} · {r.organization}</span></Link>):<p className="p-3 text-sm text-slate-500">No results.</p>}</Result></div>}</div>;
}
export function AccountMenu({user,organizations=[],selected,onSelect}) {
 const [open,setOpen]=useState(false),[error,setError]=useState("");const navigate=useNavigate();
 const logout=async()=>{try{await api.post("/auth/logout");queryClient.clear();navigate("/login",{replace:true});}catch{setError("Could not sign out. Try again.");}};
 const org=selected||organizations[0]?.id;
 return <div className="flex items-center gap-2">{organizations.length>1&&<select aria-label="Select organisation" value={selected||""} onChange={e=>onSelect?.(e.target.value)} className="max-w-36 rounded-xl border border-slate-200 bg-white px-2 py-2 text-sm"><option value="">Organisation</option>{organizations.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select>}
 <NotificationBell organizationId={org}/><div className="relative"><button aria-expanded={open} onClick={()=>setOpen(!open)} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold"><span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-100 text-indigo-700">{(user?.first_name||"U")[0].toUpperCase()}</span><span className="hidden sm:block">{user?.first_name||"Account"}</span>⌄</button>
 {open&&<div className="absolute right-0 top-12 z-50 w-52 rounded-xl border border-slate-200 bg-white p-2 shadow-xl"><Link to="/account" onClick={()=>setOpen(false)} className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">My profile / Account settings</Link>{org&&<Link to={url("/notification-preferences",org)} className="block px-3 py-2 text-sm hover:bg-slate-50">Notification preferences</Link>}<button onClick={logout} className="w-full px-3 py-2 text-left text-sm text-rose-700">Log out</button>{error&&<p role="alert" className="p-2 text-xs text-rose-700">{error}</p>}</div>}</div></div>;
}
export default function Home() {
 const me=useData(["me"],"/auth/me"),orgs=useData(["home","organizations"],"/home/organizations"),summary=useData(["home","summary"],"/home/summary"),schedule=useData(["home","schedule"],"/home/schedule"),invites=useData(["home","invitations"],"/home/invitations");
 const deadlines=useData(["home","deadlines"],"/home/deadlines");
 const navigate=useNavigate();
 useEffect(()=>{if(me.error?.response?.status===401)navigate("/login",{replace:true});},[me.error,navigate]);
 const [selected,setSelected]=useState("");
 const [personalTarget,setPersonalTarget]=useState(null);
 const list=orgs.data||[],chosen=selected||(list.length===1?String(list[0].id):"");
 let ids=[]; try { ids=me.data?JSON.parse(localStorage.getItem("recent-cases:"+me.data.id)||"[]"):[]; } catch { /* Ignore invalid local state. */ }
 const recent=useData(["home","recent",me.data?.id,ids.join(",")],"/home/recent-cases",{ids:ids.join(",")},Boolean(me.data));
 const notifications=useQuery({queryKey:["home","notifications",list.map(o=>o.id).join(",")],enabled:list.length>0,queryFn:async()=>{const rows=await Promise.all(list.map(async o=>{const r=await api.get("/notifications",{headers:{"X-Organization-Id":String(o.id)},params:{organization:o.id,limit:5}});return (r.data.data||[]).map(n=>({...n,org:o}));}));return rows.flat().sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,6);}});
 const quick=[["Create case","/cases/new"],["Add client","/clients/new"],["Create task","/tasks/new"],["Schedule hearing","/cases/hearings/new"]];
 const personal=[["My active cases",summary.data?.activeCases,"cases","violet","/cases/my",""],["Tasks due today",summary.data?.tasksToday,"tasks","green","/tasks/my","&view=today"],["Upcoming hearings",summary.data?.upcomingHearings,"calendar","orange","/cases/hearings","&view=upcoming"],["Overdue tasks",summary.data?.overdueTasks,"alert","red","/tasks/my","&status=OVERDUE"]];
 return <div className="suite-layout">
  <aside className="suite-sidebar">
   <Link to="/home" className="suite-brand"><span className="suite-brand-mark">C</span>CaseManager</Link>
   <nav aria-label="Personal navigation">
    <Link to="/home" className="suite-nav-link active"><SuiteIcon name="home"/>Home</Link>
    <button className="suite-nav-link" onClick={()=>setPersonalTarget({label:"My active cases",path:"/cases/my",extra:""})}><SuiteIcon name="cases"/>My work</button>
    <a href="#organisations" className="suite-nav-link"><SuiteIcon name="building"/>Organisations</a>
    <a href="#notifications" className="suite-nav-link"><SuiteIcon name="bell"/>Notifications</a>
    <Link to="/account" className="suite-nav-link"><SuiteIcon name="settings"/>Settings</Link>
   </nav>
  </aside>
  <main className="suite-main">
   <header className="suite-top"><Link to="/home" className="suite-brand suite-hide-mobile" style={{margin:0,padding:0,fontSize:13}}><span style={{color:"#26344d"}}>Personal workspace</span></Link><div className="suite-hide-mobile" style={{flex:1,maxWidth:330}}><GlobalSearch/></div><div className="suite-mobile-nav"><GlobalSearch/></div><AccountMenu user={me.data} organizations={list} selected={chosen} onSelect={setSelected}/></header>
   <div className="suite-content">
    <SuiteHeading crumb={new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"full"}).format(new Date())} title={"Good "+(Number(new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",hour:"numeric",hourCycle:"h23"}).format(new Date()))<12?"morning":Number(new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",hour:"numeric",hourCycle:"h23"}).format(new Date()))<18?"afternoon":"evening")+", "+(me.data?.first_name||"there")} description="Here's your work summary across organisations."/>
    <Result query={summary}>{()=> <div className="suite-stats personal-stats">{personal.map(([label,count,icon,tone,path,extra])=><button key={label} className="suite-stat" onClick={()=>setPersonalTarget({label,path,extra})}><span className={"suite-stat-icon "+tone}><SuiteIcon name={icon}/></span><span className="suite-stat-copy"><span className="suite-stat-label">{label}</span><strong>{count}</strong></span></button>)}</div>}</Result>
    {personalTarget&&<div className="suite-panel" style={{marginBottom:12}}><div className="suite-panel-head"><strong>Open {personalTarget.label.toLowerCase()} in an organisation</strong><button onClick={()=>setPersonalTarget(null)} aria-label="Close organisation chooser">×</button></div><div className="suite-actions">{list.map(o=><Link key={o.id} className="suite-link" to={url(personalTarget.path,o.id,personalTarget.extra)}>{o.name} →</Link>)}{!list.length&&<p className="suite-empty">Create or join an organisation first.</p>}</div></div>}
    <div className="suite-grid-2 personal-grid">
     <div id="organisations"><SuitePanel title="My Organisations"><div className="suite-panel-head"><Link className="suite-button" to="/organizations?create=1"><SuiteIcon name="plus" size={14}/> Create organisation</Link></div>
      <Result query={orgs}>{rows=>rows.length?rows.map(o=><div key={o.id} className="suite-org-card"><span className="suite-org-avatar">{o.name.split(" ").slice(0,2).map(w=>w[0]).join("").toUpperCase()}</span><div className="suite-org-copy"><strong>{o.name}</strong><small>{o.role} · {o.members} members · {o.summary.activeCases} active cases</small></div><Link className="suite-link" to={url(o.role==="owner"?"/dashboard":"/cases/my",o.id)}>Open →</Link></div>):<div className="suite-empty">Create an organisation or accept an invitation from your email. <Link className="suite-link" to="/organizations?create=1">Get started →</Link></div>}</Result>
     </SuitePanel></div>
     <SuitePanel title="Today's Schedule"><Result query={schedule}>{rows=>rows.length?rows.map(r=><Link key={r.type+r.organizationId+r.id} className="suite-row" to={url((r.type==="Task"?"/tasks/":"/cases/hearings/")+r.id,r.organizationId)}><span className="suite-row-icon"><SuiteIcon name={r.type==="Task"?"tasks":"calendar"} size={15}/></span><span><strong>{r.title}</strong><small>{r.organization} · {dateTime(r.time)} · {r.type}</small></span></Link>):<p className="suite-empty">Nothing scheduled for today.</p>}</Result></SuitePanel>
    </div>
    <div className="suite-grid-2 personal-grid">
     <SuitePanel title="Quick Actions" subtitle="Select an organisation to create work."><select aria-label="Organisation for quick actions" value={chosen} onChange={e=>setSelected(e.target.value)} className="suite-filter" style={{marginBottom:10,width:"100%"}}><option value="">Select organisation</option>{list.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select>
      <div className="suite-quick">{quick.filter(([,path])=>path!=="/tasks/new"||["owner","admin"].includes(list.find(o=>String(o.id)===String(chosen))?.role)).map(([label,path],i)=>{const icon=["cases","clients","tasks","calendar"][i];return chosen?<Link key={label} to={url(path,chosen)}><SuiteIcon name={icon}/>{label}</Link>:<span key={label}><SuiteIcon name={icon}/>{label}</span>;})}</div>
     </SuitePanel>
     <div id="notifications"><SuitePanel title="Recent Notifications"><Result query={notifications}>{rows=>rows.length?rows.map(n=><Link key={n.id} to={url("/notifications",n.org.id)} className="suite-row"><span className="suite-row-icon"><SuiteIcon name="bell" size={15}/></span><span><strong>{n.title}</strong><small>{n.org.name} · {dateTime(n.created_at)}</small></span></Link>):<p className="suite-empty">No recent notifications.</p>}</Result></SuitePanel></div>
    </div>
    <div className="suite-grid-2 personal-grid">
     <SuitePanel title="Recently viewed cases"><Result query={recent}>{rows=>rows.length?rows.map(r=><Link key={r.id} to={url("/cases/"+r.id,r.organization_id)} className="suite-row"><span><strong>{r.case_number} · {r.case_title}</strong><small>{r.organization}</small></span></Link>):<p className="suite-empty">Cases you open will appear here.</p>}</Result></SuitePanel>
     <SuitePanel title="Upcoming deadlines"><Result query={deadlines}>{rows=>rows.length?rows.map(r=><Link key={r.organizationId+":"+r.id} to={url("/tasks/"+r.id,r.organizationId)} className="suite-row"><span><strong>{r.title}</strong><small>{r.organization} · {dateTime(r.due_at)}</small></span></Link>):<p className="suite-empty">No upcoming deadlines.</p>}</Result></SuitePanel>
    </div>
    <SuitePanel title="Pending invitations"><Result query={invites}>{rows=>rows.length?rows.map(r=><p key={r.id} className="suite-row">{r.name} · {r.role} — open your invitation email to accept.</p>):<p className="suite-empty">No pending invitations.</p>}</Result></SuitePanel>
   </div>
  </main>
 </div>;
}

export function AccountPage(){
 const me=useData(["me"],"/auth/me"),orgs=useData(["home","organizations"],"/home/organizations");
 return <main className="mx-auto max-w-2xl space-y-5 p-6"><Link to="/home" className="text-sm text-indigo-700">← Home</Link><section className={panel}><h1 className="text-2xl font-bold">My profile</h1><Result query={me}>{u=><div className="mt-4 text-sm"><p>{u.first_name} {u.last_name}</p><p className="text-slate-500">{u.email}</p></div>}</Result><h2 className="mt-6 font-semibold">Account settings</h2><p className="mt-2 text-sm text-slate-500">Manage your notification preferences for each organisation.</p><Result query={orgs}>{rows=>rows.map(o=><Link key={o.id} to={url("/notification-preferences",o.id)} className="block py-2 text-sm text-indigo-700">{o.name} preferences →</Link>)}</Result></section></main>;
}
