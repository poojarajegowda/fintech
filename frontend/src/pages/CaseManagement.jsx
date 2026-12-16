import { Fragment, useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { GlobalSearch, AccountMenu } from "./Home.jsx";
import axiosInstance from "../api/axiosInstance.js";

const Icon = ({ children }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">{children}</svg>;
const caseUrl = (id, path = "") => `/cases${path}?organization=${encodeURIComponent(id)}`;
const links = [
  ["Dashboard", <Icon><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1V10Z" /></Icon>, "/dashboard", true],
  ["Clients", <Icon><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /></Icon>, "/clients"],
  ["Cases", <Icon><path d="M3 7h18v14H3zM8 7V4h8v3M3 12h18" /></Icon>, "/cases", true],
  ["Hearings", <Icon><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></Icon>, "/cases/hearings", true],
  ["Tasks", <Icon><path d="m9 11 3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></Icon>, "/tasks", true],
  ["Quotations", <Icon><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5" /></Icon>, "/quotations", true],
  ["Invoices", <Icon><path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" /></Icon>, "/invoices", true],
  ["Engagements", <Icon><path d="M3 12l4-4 4 2 4-3 6 5-5 6-4 2-6-4zM7 8l3-3 4 1 3-2 4 4" /></Icon>, "/engagements", true],
  ["Notifications", <Icon><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></Icon>, "/notifications", true],
  ["Activity log", <Icon><path d="M3 12h4l3-8 4 16 3-8h4" /></Icon>, "/activity", true],
  ["Analytics", <Icon><path d="M3 20h18M6 16v-5m6 5V6m6 10V3" /></Icon>, "/analytics", true],
  ["Members", <Icon><circle cx="9" cy="7" r="4"/><path d="M2 21v-2a7 7 0 0 1 14 0v2M17 4a4 4 0 0 1 0 8M22 21v-2a6 6 0 0 0-4-6" /></Icon>, "/organizations", true],
  ["Documents", <Icon><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6" /></Icon>],
  ["Settings", <Icon><circle cx="12" cy="12" r="3" /><path d="M19 13.5v-3l-2-.5-1-1.7.5-2-2.6-1.5-1.4 1.5h-2L9 4.8 6.4 6.3l.5 2-1 1.7-2 .5v3l2 .5 1 1.7-.5 2L9 19.7l1.5-1.5h2l1.4 1.5 2.6-1.5-.5-2 1-1.7z" /></Icon>],
];

export default function CaseManagement() {
  const [organizations, setOrganizations] = useState([]);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  useEffect(() => {
    let active = true;
    Promise.all([axiosInstance.get("/auth/me"), axiosInstance.get("/organizations")]).then(([me, orgs]) => {
      if (!active) return;
      setUser(me.data.data);
      setOrganizations(orgs.data.data || []);
    }).catch((err) => {
      if (!active) return;
      if (err.response?.status === 401) navigate("/login", { replace: true });
      else setError(err.response?.data?.message || "Could not load your organization workspace.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [navigate]);
  const organization = organizations.find((org) => String(org.id) === params.get("organization")) || organizations[0] || null;
  const organizationId = organization ? String(organization.id) : "";
  const workspaceUrl = (id, path = "") => caseUrl(id, path);
  const context = { organization, organizationId, workspaceUrl, user };
  const activeClass = "flex items-center gap-3 rounded-xl bg-indigo-500 px-3 py-3 text-sm font-semibold text-white";
  const idleClass = "flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-300 transition hover:bg-white/10 hover:text-white";
  return <div className="flex min-h-screen bg-[#f5f6fb] text-slate-900">
    <aside className="sticky top-0 flex h-screen w-[76px] shrink-0 flex-col overflow-y-auto bg-[#111936] px-2 py-5 text-white sm:w-60 sm:px-4 lg:w-64 lg:px-5">
      <Link to="/home" className="mb-9 flex items-center justify-center gap-3 px-1 py-1.5 sm:justify-start"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500 font-bold">F</span><span className="hidden font-semibold sm:inline">Fintech<span className="text-indigo-300">.</span></span></Link>
      {organization && <div className="mb-7 hidden rounded-xl border border-white/10 bg-white/[0.06] px-3 py-3 sm:block"><p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400">Organization</p>{organizations.length > 1 ? <select aria-label="Active organization" value={organizationId} onChange={(e) => navigate(caseUrl(e.target.value))} className="mt-2 w-full bg-transparent text-sm font-semibold text-white [&>option]:text-slate-900">{organizations.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}</select> : <p className="mt-2 truncate text-sm font-semibold">{organization.name}</p>}</div>}
      <nav aria-label="Main navigation" className="space-y-1.5">{links.map(([label, icon, path, active],index) => <Fragment key={label}>{[0,1,5,8].includes(index) && <p className="hidden px-3 pb-1 pt-3 text-[10px] font-bold uppercase tracking-widest text-slate-500 sm:block">{({0:"Workspace",1:"Work",5:"Finance",8:"Management"})[index]}</p>}{active ? <NavLink key={label} to={`${path}?organization=${organizationId}${label === "Settings" ? "&settings=1" : ""}`} className={({ isActive }) => {
        const onHearings = location.pathname.startsWith("/cases/hearings");
        const selected = label === "Settings" ? false : path === "/dashboard" ? location.pathname === "/dashboard" : path === "/cases" ? location.pathname.startsWith("/cases") && !onHearings : path === "/tasks" ? location.pathname.startsWith("/tasks") : isActive;
        return selected ? activeClass : idleClass;
      }}>{icon}<span className="hidden sm:inline">{label}</span></NavLink> : path ? <Link key={label} to={`${path}?organization=${organizationId}${label === "Settings" ? "&settings=1" : ""}`} className={idleClass}>{icon}<span className="hidden sm:inline">{label}</span></Link> : <button key={label} title={`${label} workspace is coming soon`} disabled className={`${idleClass} w-full cursor-not-allowed text-slate-500`}>{icon}<span className="hidden sm:inline">{label}</span></button>}</Fragment>)}</nav>
      <div className="mt-auto hidden rounded-2xl border border-white/10 bg-white/[0.06] p-4 sm:block"><p className="text-sm font-semibold">Case workspace</p><p className="mt-1 text-xs leading-5 text-slate-400">Track matters, ownership and progress in one place.</p></div>
    </aside>
    <main className="min-w-0 flex-1"><header className="flex min-h-[76px] items-center justify-between border-b border-indigo-100/70 bg-white/75 px-5 sm:px-8"><div><p className="text-xs font-medium text-slate-400">{organization?.name || "Firm workspace"}</p><p className="mt-1 text-sm font-semibold text-slate-700">{location.pathname.startsWith("/tasks") ? "Task management" : "Case management"}</p></div><div className="hidden flex-1 justify-center px-4 md:flex"><GlobalSearch /></div><div className="flex items-center gap-4"><div className="hidden text-right"><span className="block text-sm font-semibold text-slate-700">{user?.full_name || [user?.first_name, user?.last_name].filter(Boolean).join(" ") || "Your account"}</span><span className="text-xs text-slate-400">Organization team</span></div><AccountMenu user={user} selected={organizationId} organizations={organizations} onSelect={id=>navigate("/dashboard?organization="+id)} /></div></header>
      <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-7 lg:px-10 lg:py-8">{error && <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}{loading ? <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500">Loading your case workspace…</div> : organization ? <Outlet context={context} /> : <section className="mx-auto mt-10 max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center"><h1 className="text-xl font-semibold">Create an organization first</h1><p className="mt-2 text-sm text-slate-500">Cases belong to an organization. Create one or ask an owner to invite you.</p><Link to="/organizations" className="mt-5 inline-flex rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white">Manage organizations</Link></section>}</div>
    </main>
  </div>;
}
