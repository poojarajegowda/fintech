import NotificationBell from "../components/NotificationBell.jsx";
import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import axiosInstance from "../api/axiosInstance.js";
import FeedbackToast from "../components/FeedbackToast.jsx";
import OrganizationDashboard from "./OrganizationDashboard.jsx";

const inputClass = "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";

const Icon = ({ children, className = "h-5 w-5" }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    {children}
  </svg>
);

const CreateOrganizationIllustration = () => (
  <svg viewBox="0 0 180 116" className="mx-auto h-28 w-44" fill="none" aria-hidden="true">
    <path d="M19 98h142" stroke="#CBD5FF" strokeWidth="2" strokeLinecap="round" />
    <path d="M43 98V48a5 5 0 0 1 5-5h28v55H43Z" fill="#DCE4FF" />
    <path d="M70 98V27a5 5 0 0 1 5-5h34a5 5 0 0 1 5 5v71H70Z" fill="#6170E8" />
    <path d="M113 98V51a5 5 0 0 1 5-5h19a5 5 0 0 1 5 5v47h-29Z" fill="#A9B5FF" />
    <path d="M83 35h8m10 0h8M83 48h8m10 0h8M83 61h8m10 0h8M83 74h8m10 0h8" stroke="white" strokeWidth="3" strokeLinecap="round" />
    <path d="M53 57h9m-9 12h9m-9 12h9m63-18h10m-10 12h10" stroke="#7885E8" strokeWidth="3" strokeLinecap="round" />
    <circle cx="31" cy="37" r="5" fill="#C5B8FF" />
    <circle cx="147" cy="26" r="4" fill="#C5B8FF" />
    <path d="M29 20v8m-4-4h8m111 22v7m-3.5-3.5h7" stroke="#8A70EA" strokeWidth="2" strokeLinecap="round" />
    <circle cx="82" cy="93" r="12" fill="#273891" />
    <circle cx="82" cy="77" r="6" fill="#F5C7AA" />
    <circle cx="101" cy="94" r="10" fill="#4D5DD6" />
    <circle cx="101" cy="80" r="5" fill="#E7B693" />
    <circle cx="119" cy="94" r="9" fill="#8995F0" />
    <circle cx="119" cy="82" r="4.5" fill="#F1C7A9" />
  </svg>
);

const Benefit = ({ icon, title, description }) => (
  <li className="flex items-center gap-3">
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
      {icon}
    </span>
    <span>
      <span className="block text-sm font-semibold text-slate-800">{title}</span>
      <span className="mt-0.5 block text-xs text-slate-500">{description}</span>
    </span>
  </li>
);

const OrganizationManagement = () => {
  const [organizations, setOrganizations] = useState([]);
  const [selectedOrganizationId, setSelectedOrganizationId] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [dashboardSearch, setDashboardSearch] = useState("");
  const [dashboardTab, setDashboardTab] = useState("members");
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [error, setError] = useState("");
  const location = useLocation();
  const [notice, setNotice] = useState(location.state?.notice || "");
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const creatingOrganization = searchParams.get("create") === "1";
  const requestedOrganizationId = searchParams.get("organization") || "";

  useEffect(() => {
    let active = true;

    axiosInstance.get("/auth/me")
      .then((userResponse) => axiosInstance.get("/organizations").then((organizationResponse) => ({ userResponse, organizationResponse })))
      .then(({ organizationResponse, userResponse }) => {
        if (!active) return;
        const rows = organizationResponse.data.data || [];
        setOrganizations(rows);
        const requestedOrganization = rows.find((organization) => String(organization.id) === requestedOrganizationId);
        if (rows.length) setSelectedOrganizationId(String(requestedOrganization?.id || rows[0].id));
        setUser(userResponse.data.data);
      })
      .catch((requestError) => {
        if (!active) return;
        if (requestError.response?.status === 401) {
          navigate("/login", { replace: true });
          return;
        }
        setError(requestError.response?.data?.message || "Could not load your workspace.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => { active = false; };
  }, [navigate, requestedOrganizationId]);

  const handleCreateOrganization = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setIsCreating(true);

    try {
      const { data } = await axiosInstance.post("/organizations", { name: organizationName.trim() });
      setOrganizations((previous) => [...previous, data.data]);
      setSelectedOrganizationId(String(data.data.id));
      setOrganizationName("");
      setNotice("Your organization is ready.");
      if (creatingOrganization) navigate("/dashboard?organization=" + data.data.id);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not create the organization.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await axiosInstance.post("/auth/logout");
      navigate("/login", { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not sign out. Please try again.");
    } finally {
      setIsLoggingOut(false);
    }
  };

  const selectedOrganization = organizations.find((organization) => String(organization.id) === selectedOrganizationId);

  return (
    <div className="flex min-h-screen bg-[#f4f5ff] text-slate-900">
      <aside className="sticky top-0 flex h-screen w-72px shrink-0 flex-col bg-[#111936] px-2 py-5 text-white sm:w-60 sm:px-4 lg:w-64 lg:px-5">
        <Link to="/home" className="mb-10 flex items-center justify-center gap-3 rounded-xl px-1 py-1.5 sm:justify-start sm:px-2" aria-label="Fintech home">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500 text-sm font-bold text-white">F</span>
          <span className="hidden text-base font-semibold tracking-tight sm:inline">Fintech<span className="text-indigo-300">.</span></span>
        </Link>

        <nav aria-label="Main navigation" className="space-y-2">
          <NavLink to="/home" className={({ isActive }) => `flex items-center justify-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition sm:justify-start ${isActive ? "bg-indigo-500 text-white shadow-lg shadow-indigo-950/20" : "text-slate-300 hover:bg-white/10 hover:text-white"}`}>
            <Icon><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1V10Z" /></Icon>
            <span className="hidden sm:inline">Home</span>
          </NavLink>
          <NavLink to="/organizations" className={({ isActive }) => `flex items-center justify-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition sm:justify-start ${isActive ? "bg-indigo-500 text-white shadow-lg shadow-indigo-950/20" : "text-slate-300 hover:bg-white/10 hover:text-white"}`}>
            <Icon><path d="M3 21h18M5 21V7l7-4 7 4v14M9 10h.01M9 14h.01M9 18h.01M15 10h.01M15 14h.01M15 18h.01" /></Icon>
            <span className="hidden sm:inline">Organizations</span>
          </NavLink>
          <NavLink to={selectedOrganization ? `/clients?organization=${selectedOrganization.id}` : "/clients"} className={({ isActive }) => `flex items-center justify-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition sm:justify-start ${isActive ? "bg-indigo-500 text-white shadow-lg shadow-indigo-950/20" : "text-slate-300 hover:bg-white/10 hover:text-white"}`}>
            <Icon><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></Icon>
            <span className="hidden sm:inline">Clients</span>
          </NavLink>
          <button type="button" disabled title="Profile settings are coming soon" className="flex w-full cursor-not-allowed items-center justify-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-500 sm:justify-start">
            <Icon><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></Icon>
            <span className="hidden sm:inline">Profile</span>
          </button>
          <button type="button" disabled title="Workspace settings are coming soon" className="flex w-full cursor-not-allowed items-center justify-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-500 sm:justify-start">
            <Icon><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z" /></Icon>
            <span className="hidden sm:inline">Settings</span>
          </button>
          <button type="button" onClick={handleLogout} disabled={isLoggingOut} className="flex w-full items-center justify-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-300 transition hover:bg-white/10 hover:text-white disabled:opacity-60 sm:justify-start">
            <Icon><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></Icon>
            <span className="hidden sm:inline">{isLoggingOut ? "Signing out…" : "Log out"}</span>
          </button>
        </nav>

        <div className="mt-auto hidden rounded-2xl border border-white/10 bg-white/0.06 p-4 sm:block">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-400/20 text-indigo-200">
            <Icon><path d="M12 3v3m0 12v3m9-9h-3M6 12H3m15.4 6.4-2.1-2.1M7.7 7.7 5.6 5.6m12.8 0-2.1 2.1M7.7 16.3l-2.1 2.1" /><circle cx="12" cy="12" r="4" /></Icon>
          </span>
          <p className="mt-4 text-sm font-semibold">Grow together</p>
          <p className="mt-1 text-xs leading-5 text-slate-400">Bring your firm’s work into one shared workspace.</p>
        </div>
      </aside>

      <main className="relative min-h-screen min-w-0 flex-1 overflow-y-auto">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 top-24 h-64 w-64 rounded-full bg-white/80 blur-2xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 left-1/4 h-72 w-72 rounded-full bg-[#e6e9ff] blur-2xl" />

        <header className="relative flex h-76px items-center justify-between gap-4 border-b border-indigo-100/70 px-5 sm:px-8 lg:px-10">
          <div>
            <p className="text-xs font-medium text-slate-400">Firm workspace</p>
            <p className="mt-1 text-sm font-semibold text-slate-700">{organizations.length ? "Organization dashboard" : "Organization setup"}</p>
          </div>
          {organizations.length > 0 && <label className="relative hidden min-w-0 max-w-sm flex-1 md:block"><span className="sr-only">Search organization members</span><Icon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" /></Icon><input type="search" value={dashboardSearch} onChange={(event) => setDashboardSearch(event.target.value)} placeholder="Search..." className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10" /></label>}
          <div className="flex items-center gap-3">
            <NotificationBell organizationId={selectedOrganization?.id} />
            {organizations.length > 0 && <button type="button" onClick={() => setDashboardTab("invitations")} aria-label="View invitations" className="relative rounded-lg p-2 text-slate-500 hover:bg-white hover:text-indigo-600"><Icon><path d="M3 6h18v12H3zM3 7l9 7 9-7" /></Icon></button>}
            <span className="hidden text-right sm:block">
              <span className="block text-sm font-semibold text-slate-700">{user?.full_name || user?.first_name || "Your account"}</span>
              <span className="block text-xs capitalize text-slate-400">{selectedOrganization?.role || "Firm owner"}</span>
            </span>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700" aria-hidden="true">
              {(user?.first_name || "U").slice(0, 1).toUpperCase()}
            </span>
          </div>
        </header>

        <div className={`relative mx-auto min-h-[calc(100vh-76px)] ${organizations.length ? "max-w-1500px px-0 py-4" : "flex max-w-5xl items-center justify-center px-4 py-8 sm:px-8 lg:px-10"}`}>
          {error && <FeedbackToast message={error} type="error" onDismiss={() => setError("")} />}
          {notice && <FeedbackToast message={notice} type="success" onDismiss={() => setNotice("")} />}

          {isLoading ? (
            <section className="w-full max-w-xl rounded-2xl border border-white bg-white/90 p-8 text-center text-sm text-slate-500 shadow-xl shadow-indigo-900/5">Loading your organization…</section>
          ) : organizations.length === 0 || creatingOrganization ? (
            <section className="w-full max-w-xl rounded-2xl border border-white bg-white/95 px-6 py-7 shadow-xl shadow-indigo-900/5 sm:px-10 sm:py-8">
              <CreateOrganizationIllustration />
              <div className="mx-auto mt-2 max-w-sm text-center">
                <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">Create your organization</h1>
                <p className="mt-2 text-sm leading-6 text-slate-500">Start a new workspace to collaborate with your team, manage projects, and grow together.</p>
              </div>

              <form onSubmit={handleCreateOrganization} className="mx-auto mt-6 max-w-sm">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="organization-name" className="text-sm font-semibold text-slate-800">Organization name <span className="text-rose-500">*</span></label>
                  <span className="text-xs text-slate-400">{organizationName.length}/150</span>
                </div>
                <input
                  id="organization-name"
                  name="organizationName"
                  type="text"
                  autoComplete="organization"
                  required
                  maxLength={150}
                  value={organizationName}
                  onChange={(event) => setOrganizationName(event.target.value)}
                  placeholder="e.g. Fintech Advisors"
                  className={inputClass}
                  aria-describedby="organization-name-hint"
                />
                <p id="organization-name-hint" className="mt-2 text-xs text-slate-400">You can update your organization details later.</p>

                <div className="mt-6 rounded-xl bg-slate-50 px-4 py-4">
                  <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">What’s next?</p>
                  <ul className="mt-4 space-y-4">
                    <Benefit icon={<Icon><circle cx="9" cy="8" r="3" /><path d="M3.5 20a5.5 5.5 0 0 1 11 0M16 11a3 3 0 1 0-1.3-5.7M17 15a5 5 0 0 1 3.5 4.8" /></Icon>} title="Invite team members" description="Add your colleagues or teammates" />
                    <Benefit icon={<Icon><path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></Icon>} title="Manage roles" description="Assign roles and permissions" />
                    <Benefit icon={<Icon><path d="M3 20h18M5 17l4-5 3 3 6-8" /><path d="M15 7h3v3" /></Icon>} title="Achieve more together" description="Collaborate and grow your firm" />
                  </ul>
                </div>

                <button type="submit" disabled={isCreating || !organizationName.trim()} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:opacity-60">
                  {isCreating ? "Creating organization…" : "Create organization"}
                  {!isCreating && <span aria-hidden="true">→</span>}
                </button>
                <div className="my-4 flex items-center gap-3 text-xs text-slate-300"><span className="h-px flex-1 bg-slate-200" />or<span className="h-px flex-1 bg-slate-200" /></div>
                <Link to="/home" className="block rounded-lg py-1 text-center text-xs font-semibold text-indigo-600 underline-offset-4 hover:underline">Skip for now</Link>
              </form>
            </section>
          ) : selectedOrganization ? (
            <OrganizationDashboard
              key={selectedOrganization.id}
              organization={selectedOrganization}
              organizations={organizations}
              onSelectOrganization={setSelectedOrganizationId}
              selectedTab={dashboardTab}
              onSelectTab={setDashboardTab}
              search={dashboardSearch}
              onSearchChange={setDashboardSearch}
              user={user}
            />
          ) : null}
        </div>
      </main>
    </div>
  );
};

export default OrganizationManagement;
