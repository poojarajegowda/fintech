import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate, useSearchParams } from "react-router-dom";
import axiosInstance from "../api/axiosInstance.js";
import NotificationBell from "../components/NotificationBell.jsx";
import FeedbackToast from "../components/FeedbackToast.jsx";

const Icon = ({ children, className = "h-5 w-5" }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">{children}</svg>
);

const workspaceUrl = (organizationId, path = "") => `/clients${path}?organization=${encodeURIComponent(organizationId)}`;

const navigation = [
  { label: "Dashboard", icon: <Icon><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1V10Z" /></Icon>, dashboard: true },
  { label: "Clients", icon: <Icon><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></Icon>, active: true },
  { label: "Cases", icon: <Icon><path d="M3 7h18v14H3zM8 7V4h8v3M3 12h18m-11 0v2h4v-2" /></Icon> },
  { label: "Hearings", icon: <Icon><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M16 2v4M8 2v4M3 10h18m-13 4h3m-3 3h7" /></Icon> },
  { label: "Tasks", icon: <Icon><path d="m9 11 3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></Icon> },
  { label: "Documents", icon: <Icon><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8m-8 4h8" /></Icon> },
  { label: "Settings", icon: <Icon><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z" /></Icon> },
];

const ClientManagement = () => {
  const [organizations, setOrganizations] = useState([]);
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedOrganizationId = searchParams.get("organization") || "";

  useEffect(() => {
    let active = true;
    Promise.all([axiosInstance.get("/auth/me"), axiosInstance.get("/organizations")])
      .then(([userResponse, organizationResponse]) => {
        if (!active) return;
        setUser(userResponse.data.data);
        setOrganizations(organizationResponse.data.data || []);
      })
      .catch((requestError) => {
        if (!active) return;
        if (requestError.response?.status === 401) {
          navigate("/login", { replace: true });
          return;
        }
        setError(requestError.response?.data?.message || "Could not load your organization workspace.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, [navigate]);

  const selectedOrganization = organizations.find((item) => String(item.id) === requestedOrganizationId) || organizations[0] || null;
  const organizationId = selectedOrganization ? String(selectedOrganization.id) : "";
  const outletContext = { organization: selectedOrganization, organizationId, workspaceUrl };

  const handleOrganizationChange = (event) => {
    navigate(workspaceUrl(event.target.value));
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await axiosInstance.post("/auth/logout");
      navigate("/login", { replace: true });
    } catch (logoutError) {
      setError(logoutError.response?.data?.message || "Could not sign out. Please try again.");
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#f5f6fb] text-slate-900">
      <aside className="sticky top-0 flex h-screen w-[76px] shrink-0 flex-col bg-[#111936] px-2 py-5 text-white sm:w-60 sm:px-4 lg:w-64 lg:px-5">
        <Link to="/home" className="mb-9 flex items-center justify-center gap-3 rounded-xl px-1 py-1.5 sm:justify-start sm:px-2" aria-label="Fintech home">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500 text-sm font-bold text-white">F</span>
          <span className="hidden text-base font-semibold tracking-tight sm:inline">Fintech<span className="text-indigo-300">.</span></span>
        </Link>

        {selectedOrganization && (
          <div className="mb-7 hidden rounded-xl border border-white/10 bg-white/[0.06] px-3 py-3 sm:block">
            <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400">Organization</p>
            {organizations.length > 1 ? (
              <select aria-label="Active organization" value={organizationId} onChange={handleOrganizationChange} className="mt-2 w-full truncate bg-transparent text-sm font-semibold text-white outline-none [&>option]:text-slate-900">
                {organizations.map((organization) => <option key={organization.id} value={organization.id}>{organization.name}</option>)}
              </select>
            ) : (
              <p className="mt-2 truncate text-sm font-semibold text-white">{selectedOrganization.name}</p>
            )}
          </div>
        )}

        <nav aria-label="Main navigation" className="space-y-1.5">
          {navigation.map((item) => item.label === "Cases" ? (
            <Link key={item.label} to={organizationId ? `/cases?organization=${organizationId}` : "/cases"} className="flex items-center justify-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-300 transition hover:bg-white/10 hover:text-white sm:justify-start">
              {item.icon}<span className="hidden sm:inline">{item.label}</span>
            </Link>
          ) : item.active ? (
            <NavLink key={item.label} to={workspaceUrl(organizationId)} className="flex items-center justify-center gap-3 rounded-xl bg-indigo-500 px-3 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-950/20 sm:justify-start">
              {item.icon}<span className="hidden sm:inline">{item.label}</span>
            </NavLink>
          ) : item.dashboard ? (
            <Link key={item.label} to={organizationId ? `/organizations?organization=${organizationId}` : "/organizations"} className="flex items-center justify-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-300 transition hover:bg-white/10 hover:text-white sm:justify-start">
              {item.icon}<span className="hidden sm:inline">{item.label}</span>
            </Link>
          ) : (
            <button key={item.label} type="button" disabled title={`${item.label} workspace is coming soon`} className="flex w-full cursor-not-allowed items-center justify-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-500 sm:justify-start">
              {item.icon}<span className="hidden sm:inline">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="mt-auto hidden rounded-2xl border border-white/10 bg-white/[0.06] p-4 sm:block">
          <p className="text-sm font-semibold">Client workspace</p>
          <p className="mt-1 text-xs leading-5 text-slate-400">Keep every client relationship organized and ready for the work ahead.</p>
        </div>
        <button type="button" onClick={handleLogout} disabled={isLoggingOut} className="mt-4 flex items-center justify-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-300 transition hover:bg-white/10 hover:text-white disabled:opacity-60 sm:justify-start">
          <Icon><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></Icon>
          <span className="hidden sm:inline">{isLoggingOut ? "Signing out…" : "Sign out"}</span>
        </button>
      </aside>

      <main className="min-w-0 flex-1">
        <header className="flex min-h-[76px] items-center justify-between gap-4 border-b border-indigo-100/70 bg-white/75 px-5 sm:px-8 lg:px-10">
          <div>
            <p className="text-xs font-medium text-slate-400">{selectedOrganization?.name || "Firm workspace"}</p>
            <p className="mt-1 text-sm font-semibold text-slate-700">Client management</p>
          </div>
          <div className="flex items-center gap-3">
            <NotificationBell organizationId={organizationId} />
            <span className="hidden text-right sm:block">
              <span className="block text-sm font-semibold text-slate-700">{user?.full_name || "Your account"}</span>
              <span className="block text-xs text-slate-400">Organization team</span>
            </span>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700" aria-hidden="true">{(user?.first_name || "U").slice(0, 1).toUpperCase()}</span>
          </div>
        </header>

        <div className="relative mx-auto max-w-[1500px] px-4 py-6 sm:px-7 lg:px-10 lg:py-8">
          {error && <FeedbackToast message={error} type="error" onDismiss={() => setError("")} />}
          {isLoading ? (
            <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Loading your client workspace…</section>
          ) : selectedOrganization ? (
            <Outlet context={outletContext} />
          ) : (
            <section className="mx-auto mt-10 max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600"><Icon><path d="M3 21h18M5 21V7l7-4 7 4v14M9 10h.01M9 14h.01M9 18h.01M15 10h.01M15 14h.01M15 18h.01" /></Icon></span>
              <h1 className="mt-5 text-xl font-semibold text-slate-950">Create an organization first</h1>
              <p className="mt-2 text-sm leading-6 text-slate-500">Client records belong to an organization. Create one or ask an organization owner to invite you.</p>
              <Link to="/organizations" className="mt-5 inline-flex rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700">Manage organizations</Link>
            </section>
          )}
        </div>
      </main>
    </div>
  );
};

export default ClientManagement;
