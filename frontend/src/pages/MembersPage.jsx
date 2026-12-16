import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import api from "../api/axiosInstance.js";
import { SuiteHeading, SuiteIcon, SuitePanel, SuiteStats } from "../components/SuiteUI.jsx";

const name=m=>[m.first_name,m.last_name].filter(Boolean).join(" ")||m.email||"Invited member";
const blank={first_name:"",last_name:"",email:"",role:"member"};
export default function MembersPage(){
 const {organizationId:id,organization}=useOutletContext(),client=useQueryClient(),key=["suite-members",id];
 const members=useQuery({queryKey:key,queryFn:async()=> (await api.get("/organizations/"+id+"/members")).data.data||[]});
 const [search,setSearch]=useState(""),[role,setRole]=useState(""),[status,setStatus]=useState(""),[invite,setInvite]=useState(false),[form,setForm]=useState(blank),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState("");
 const canInvite=["owner","admin"].includes(organization?.role);
 const run=async(fn,message)=>{setBusy(true);setError("");setNotice("");try{await fn();await client.invalidateQueries({queryKey:key});setNotice(message);return true;}catch(e){setError(e.response?.data?.message||"Could not update members.");return false;}finally{setBusy(false);}};
 const send=async e=>{e.preventDefault();if(await run(()=>api.post("/organizations/"+id+"/invitations",form),"Invitation sent.")){setInvite(false);setForm(blank);}};
 const remove=m=>{if(window.confirm(m.status==="active"?"Remove this member from the organisation?":"Revoke this invitation?"))void run(()=>api.delete("/organizations/"+id+"/members/"+m.membership_id),"Member access updated.");};
 const resend=m=>void run(()=>api.post("/organizations/"+id+"/invitations",{first_name:m.first_name,last_name:m.last_name,email:m.email,role:m.role}),"Invitation sent.");
 const rows=members.data||[],filtered=rows.filter(m=>(!role||m.role===role)&&(!status||m.status===status)&&[name(m),m.email].join(" ").toLowerCase().includes(search.toLowerCase().trim()));
 return <div>
  <SuiteHeading crumb={organization?.name+" / Management"} title="Organisation Members" description="Manage your team, roles and invitations.">{canInvite&&<button className="suite-button" onClick={()=>{setError("");setInvite(true);}}><SuiteIcon name="plus" size={15}/>Invite member</button>}</SuiteHeading>
  {error&&<p role="alert" className="suite-message error">{error}</p>}{notice&&<p role="status" className="suite-message">{notice}</p>}
  {members.isPending?<p className="suite-panel">Loading members…</p>:members.isError?<p role="alert" className="suite-panel">Could not load members. <button onClick={()=>members.refetch()}>Retry</button></p>:<>
   <SuiteStats items={[
    {label:"Total members",value:rows.length,icon:"clients"},
    {label:"Active members",value:rows.filter(m=>m.status==="active").length,icon:"user",tone:"green"},
    {label:"Pending invites",value:rows.filter(m=>m.status==="pending").length,icon:"clock",tone:"orange"},
    {label:"Admins",value:rows.filter(m=>m.role==="admin"&&m.status==="active").length,icon:"settings",tone:"blue"},
    {label:"Owners",value:rows.filter(m=>m.role==="owner").length,icon:"building",tone:"violet"}
   ]}/>
   <SuitePanel title="Members directory" subtitle="Organisation access and invitation status">
    <div className="suite-filters"><input aria-label="Search members" placeholder="Search name or email…" value={search} onChange={e=>setSearch(e.target.value)} className="suite-filter"/><select aria-label="Filter role" value={role} onChange={e=>setRole(e.target.value)} className="suite-filter"><option value="">All roles</option>{["owner","admin","member"].map(r=><option key={r} value={r}>{r}</option>)}</select><select aria-label="Filter status" value={status} onChange={e=>setStatus(e.target.value)} className="suite-filter"><option value="">All statuses</option>{["active","pending","expired"].map(r=><option key={r} value={r}>{r}</option>)}</select></div>
    <div className="suite-table-wrap"><table className="suite-table"><thead><tr>{["Member","Email","Role","Status","Joined","Actions"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>
     {filtered.map(m=><tr key={m.membership_id}><td><span className="suite-member"><i>{name(m).split(" ").slice(0,2).map(x=>x[0]).join("").toUpperCase()}</i><strong>{name(m)}</strong></span></td><td>{m.email}</td><td>{m.can_change_role?<select aria-label={"Role for "+name(m)} className="suite-filter" value={m.role} disabled={busy} onChange={e=>void run(()=>api.patch("/organizations/"+id+"/members/"+m.membership_id+"/role",{role:e.target.value}),"Role updated.")}><option value="member">Member</option><option value="admin">Admin</option></select>:<span className="suite-badge">{m.role}</span>}</td>
     <td><span className={"suite-badge "+(m.status==="active"?"green":"orange")}>{m.status}</span></td><td>{m.status==="active"&&m.joined_at?new Date(m.joined_at).toLocaleDateString("en-IN"):"—"}</td>
     <td><div className="suite-actions">{m.can_remove&&<button disabled={busy} className="suite-link" onClick={()=>remove(m)}>{m.status==="active"?"Remove":"Revoke"}</button>}{canInvite&&["pending","expired"].includes(m.status)&&(organization.role==="owner"||m.role==="member")&&<button disabled={busy} className="suite-link" onClick={()=>resend(m)}>Resend</button>}</div></td></tr>)}
     {!filtered.length&&<tr><td colSpan="6">No matching members.</td></tr>}
    </tbody></table></div><p className="suite-empty" style={{marginTop:12}}>Showing {filtered.length} of {rows.length} members</p>
   </SuitePanel>
  </>}
  {invite&&<div className="suite-overlay" onClick={()=>!busy&&setInvite(false)}><section role="dialog" aria-modal="true" aria-labelledby="invite-title" className="suite-dialog" onClick={e=>e.stopPropagation()}>
   <div className="suite-panel-head"><h2 id="invite-title">Invite member</h2><button aria-label="Close invitation" onClick={()=>setInvite(false)}>×</button></div>
   <form onSubmit={send} className="suite-form">{[["first_name","First name"],["last_name","Last name"],["email","Email address"]].map(([k,label])=><label key={k}>{label}<input required type={k==="email"?"email":"text"} value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})} className="suite-filter"/></label>)}
   <label>Role<select value={form.role} onChange={e=>setForm({...form,role:e.target.value})} className="suite-filter"><option value="member">Member</option>{organization.role==="owner"&&<option value="admin">Admin</option>}</select></label>
   {error&&<p role="alert" className="suite-message error">{error}</p>}<button disabled={busy} className="suite-button">{busy?"Sending…":"Send invitation"}</button></form>
  </section></div>}
 </div>;
}
