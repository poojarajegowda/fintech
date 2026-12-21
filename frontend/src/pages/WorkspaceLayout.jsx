import { canOpen } from "../workspaceAccess.js";
import FirmoraLogo from "../components/FirmoraLogo.jsx";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useOutletContext, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import WorkspaceHeader from "../components/WorkspaceHeader.jsx";
import axiosInstance from "../api/axiosInstance.js";

const Icon = ({ children }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">{children}</svg>;

const links = [
  ["Dashboard", <Icon><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1V10Z" /></Icon>, "/organizations"],
  ["Clients", <Icon><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /></Icon>, "/clients"],
  ["Cases", <Icon><path d="M3 7h18v14H3zM8 7V4h8v3M3 12h18" /></Icon>, "/cases"],
  ["Hearings", <Icon><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></Icon>, "/cases/hearings"],
  ["Tasks", <Icon><path d="m9 11 3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></Icon>, "/tasks"],
  ["Quotations", <Icon><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5" /></Icon>, "/quotations"],
  ["Invoices", <Icon><path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" /></Icon>, "/invoices"],
  ["Engagements", <Icon><path d="M3 12l4-4 4 2 4-3 6 5-5 6-4 2-6-4zM7 8l3-3 4 1 3-2 4 4" /></Icon>, "/engagements"],
  ["Notifications", <Icon><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></Icon>, "/notifications"],
  ["Activity log", <Icon><path d="M3 12h4l3-8 4 16 3-8h4" /></Icon>, "/activity"],
];

export default function WorkspaceLayout() {
  const main = useRef(null);
  const setup = useOutletContext();
  const [organizations, setOrganizations] = useState([]);
  const [user, setUser] = useState(null);
  const [error, setError] = useState("");
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { pathname: route } = useLocation();
  const pathname = route.toLowerCase().replace(/\/+$/, "");

  useEffect(() => {
    main.current?.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    let active = true;
    Promise.all([axiosInstance.get("/auth/me"), axiosInstance.get("/organizations")])
      .then(([me, orgs]) => {
        if (!active) return;
        setUser(me.data.data);
        setOrganizations(orgs.data.data);
      }).catch(err => {
        if (!active) return;
        if (err.response?.status === 401) navigate("/login", { replace: true });
        else setError("Could not load your workspaces. Please reload.");
      });
    return () => { active = false; };
  }, [setup.invitations, navigate]);

  async function logout() {
    try {
      await axiosInstance.post("/auth/logout");
      navigate("/login", { replace: true });
    } catch {
      setError("Could not sign out. Please try again.");
    }
  }

  const organization = organizations.find(org => String(org.id) === params.get("organization")) || organizations[0];
  const organizationId = String(organization?.id || "");
  const [unreadByWorkspace, setUnreadByWorkspace] = useState({});
  const unreadCount = unreadByWorkspace[organizationId] ?? 0;
  const setUnreadCount = useCallback(count => {
    setUnreadByWorkspace(previous => previous[organizationId] === count ? previous : { ...previous, [organizationId]: count });
  }, [organizationId]);

  if (!user) return <p className="p-8" role="status">{error || "Loading workspace…"}</p>;
  const url = path => organizationId ? `${path}?organization=${organizationId}` : path;
  const dashboard = url("/organizations");
  const base = pathname.startsWith("/clients") ? "/clients" : "/cases";
  const workspaceUrl = (id, path = "") => `${base}${path}?organization=${encodeURIComponent(id)}`;
  const context = { ...setup, user, organization, organizations, setOrganizations, organizationId, workspaceUrl, unreadCount, setUnreadCount };
  const current = links.findLast(([, , path]) => pathname === path || pathname.startsWith(path + "/"));
  const member = organization?.role === "member";
  const linkStyle = "flex h-11 shrink-0 items-center justify-center gap-3 rounded-xl px-3 text-sm font-medium sm:justify-start";

  return <div className="flex h-dvh overflow-hidden bg-[#f5f6fb] text-slate-900">
    <aside className="flex w-[76px] shrink-0 flex-col bg-[#111936] px-2 py-4 text-white sm:w-60 sm:px-4 lg:w-64">
      <Link to={dashboard} aria-label="Firmora home" className="flex h-14 shrink-0 items-center justify-center sm:justify-start sm:px-3"><FirmoraLogo dark /></Link>
      <nav aria-label="Main navigation" className="my-4 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain">
        {organization && links.map(([label, icon, path]) => {
          if (!canOpen(organization, path)) return null;
          const selected = current?.[2] === path;
          const name = member && ["Clients", "Cases", "Hearings", "Tasks"].includes(label) ? "My " + label : label;
          const unread = path === "/notifications" && unreadCount > 0;
          const accessibleName = unread ? `${name}, ${unreadCount} unread` : name;
          return <Link key={path} to={url(path)} title={accessibleName} aria-label={accessibleName} aria-current={selected ? "page" : undefined}
            className={`relative ${linkStyle} ${selected ? "bg-indigo-500 text-white" : "text-slate-300 hover:bg-white/10 hover:text-white"}`}>
            {icon}<span className="hidden sm:inline">{name}</span>
            {unread && <span aria-hidden="true" className="absolute top-1 right-1 min-w-4 rounded-full bg-red-500 px-1 text-center text-[10px] leading-4 font-bold text-white sm:static sm:ml-auto sm:min-w-5 sm:px-1.5 sm:text-xs sm:leading-5">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>}
          </Link>;
        })}
      </nav>
      <button onClick={logout} aria-label="Log out" title="Log out" className={`${linkStyle} text-slate-300 hover:bg-white/10`}>
        <Icon><path d="M10 4H4v16h6M9 12h12m-5-5 5 5-5 5" /></Icon><span className="hidden sm:inline">Log out</span>
      </button>
    </aside>
    <main ref={main} className="min-w-0 flex-1 overflow-auto [scrollbar-gutter:stable]">
      <WorkspaceHeader key={`header-${organizationId}`} organization={organization} organizations={organizations}
        unreadCount={unreadCount} setUnreadCount={setUnreadCount}
        invitations={setup.invitations} onJoined={setup.onJoined} user={user} onProfileSaved={setUser} logout={logout} />
      {error && <p role="alert" className="p-3 text-rose-700">{error}</p>}
      {pathname === "/organizations" ? <Outlet key={organizationId} context={context} /> :
        !organization || !canOpen(organization, pathname) ? <Navigate to={dashboard} replace /> :
        <div key={organizationId}>
          <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-7 lg:px-10 lg:py-8"><Outlet context={context} /></div>
        </div>}
    </main>
  </div>;
}
