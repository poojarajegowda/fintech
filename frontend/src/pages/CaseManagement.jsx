import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { GlobalSearch, AccountMenu } from "./Home.jsx";
import { SuiteIcon } from "../components/SuiteUI.jsx";
import axiosInstance from "../api/axiosInstance.js";

const groups=[
 ["Workspace",[["Dashboard","home","/dashboard"],["Clients","clients","/clients"],["Cases","cases","/cases"],["Hearings","calendar","/cases/hearings"],["Tasks","tasks","/tasks"],["Documents","docs",null]]],
 ["Finance",[["Quotations","docs","/quotations"],["Invoices & payments","money","/invoices"],["Engagements","cases","/engagements"]]],
 ["Management",[["Analytics","chart","/analytics"],["Members","clients","/members"],["Notifications","bell","/notifications"],["Activity log","activity","/activity"],["Settings","settings","/organizations"]]]
];
export default function CaseManagement(){
 const [organizations,setOrganizations]=useState([]),[user,setUser]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const navigate=useNavigate(),location=useLocation(),[params]=useSearchParams();
 useEffect(()=>{let active=true;
  Promise.all([axiosInstance.get("/auth/me"),axiosInstance.get("/organizations")]).then(([me,orgs])=>{if(active){setUser(me.data.data);setOrganizations(orgs.data.data||[]);}})
  .catch(e=>{if(active){if(e.response?.status===401)navigate("/login",{replace:true});else setError("Could not load this workspace.");}})
  .finally(()=>{if(active)setLoading(false);});return()=>{active=false;};
 },[navigate]);
 const organization=organizations.find(o=>String(o.id)===params.get("organization"))||organizations[0]||null;
 const organizationId=organization?String(organization.id):"";
 const workspaceUrl=(id,path="")=>"/cases"+path+"?organization="+encodeURIComponent(id);
 const context={organization,organizationId,workspaceUrl,user};
 const owner=organization?.role==="owner";
 const changeOrg=id=>{const org=organizations.find(o=>String(o.id)===String(id));navigate((org?.role==="owner"?"/dashboard":"/cases/my")+"?organization="+id);};
 return <div className="suite-layout">
  <aside className="suite-sidebar">
   <Link to="/home" className="suite-brand"><span className="suite-brand-mark">C</span><span>CaseManager</span></Link>
   {organization&&<div className="suite-org"><label htmlFor="suite-org-select">Organisation</label><select id="suite-org-select" value={organizationId} onChange={e=>changeOrg(e.target.value)}>{organizations.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></div>}
   <nav aria-label="Workspace navigation">{groups.map(([group,items])=><div key={group}><p className="suite-nav-label">{group}</p>{items.filter(([label])=>label!=="Dashboard"||owner).map(([label,icon,path])=>{
     if(!path)return <span key={label} className="suite-nav-link suite-hide-mobile" style={{opacity:.45}} title="Coming soon"><SuiteIcon name={icon}/>{label}</span>;
     const target=path+"?organization="+organizationId+(label==="Settings"?"&settings=1":"");
     const current=location.pathname;
     const active=label==="Settings"?current==="/organizations":path==="/cases"?current.startsWith("/cases")&&!current.startsWith("/cases/hearings"):path==="/dashboard"?current==="/dashboard":current===path||current.startsWith(path+"/");
     return <NavLink key={label} to={target} className={"suite-nav-link"+(active?" active":"")}><SuiteIcon name={icon}/>{label}</NavLink>;
   })}</div>)}</nav>
   {!owner&&<Link to={workspaceUrl(organizationId,"/my")} className="suite-nav-link"><SuiteIcon name="cases"/>My cases</Link>}
   <Link to="/home" className="suite-nav-link suite-hide-mobile" style={{marginTop:"auto"}}><SuiteIcon name="home"/>Personal home</Link>
  </aside>
  <main className="suite-main">
   <header className="suite-top"><div><div className="suite-crumb">{organization?.name||"Workspace"}</div><strong style={{fontSize:13}}>Organisation workspace</strong></div><div className="suite-hide-mobile" style={{flex:1,maxWidth:330}}><GlobalSearch/></div><AccountMenu user={user} selected={organizationId} organizations={organizations} onSelect={changeOrg}/></header>
   <div className="suite-content">{error&&<p role="alert">{error}</p>}{loading?<p>Loading workspace…</p>:organization?<Outlet context={context}/>:<section className="suite-panel"><h1>Create an organisation first</h1><Link to="/organizations" className="suite-link">Manage organisations →</Link></section>}</div>
  </main>
 </div>;
}
