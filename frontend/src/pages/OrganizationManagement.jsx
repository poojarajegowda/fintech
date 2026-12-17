import NotificationBell from "../components/NotificationBell.jsx";
import { useState } from "react";
import { Link, useLocation, useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import axiosInstance from "../api/axiosInstance.js";
import FeedbackToast from "../components/FeedbackToast.jsx";
import { PendingInvitations } from "./WorkspaceSetup.jsx";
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
  const { invitations, onJoined, organizations, setOrganizations, user, organization: selectedOrganization } = useOutletContext();
  const [organizationName, setOrganizationName] = useState("");
  const [dashboardSearch, setDashboardSearch] = useState("");
  const [dashboardTab, setDashboardTab] = useState("overview");
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState("");
  const location = useLocation();
  const [notice, setNotice] = useState(location.state?.notice || "");
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const handleCreateOrganization = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setIsCreating(true);

    try {
      const { data } = await axiosInstance.post("/organizations", { name: organizationName.trim() });
      setOrganizations((previous) => [...previous, data.data]);
      navigate(`/organizations?organization=${data.data.id}`, { replace: true });
      setOrganizationName("");
      setNotice("Your organization is ready.");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not create the organization.");
    } finally {
      setIsCreating(false);
    }
  };

  const dashboardUrl = selectedOrganization ? `/organizations?organization=${selectedOrganization.id}` : "/organizations";
  const creating = !organizations.length || searchParams.get("create") === "1";
  const personal = Boolean(selectedOrganization?.is_personal);
  const team = !creating && !personal;
  const selectWorkspace = id => {
    setDashboardTab("overview");
    setDashboardSearch("");
    navigate(`/organizations?organization=${id}`);
  };

  return (
    <div className="relative min-h-full overflow-clip bg-[#f4f5ff]">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 top-24 h-64 w-64 rounded-full bg-white/80 blur-2xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-28 left-1/4 h-72 w-72 rounded-full bg-[#e6e9ff] blur-2xl" />

        <header className="relative flex h-[76px] items-center justify-between gap-4 border-b border-indigo-100/70 px-5 sm:px-8 lg:px-10">
          <div>
            <p className="text-xs font-medium text-slate-400">Firmora</p>
            <p className="mt-1 text-sm font-semibold text-slate-700">{creating ? "Organization setup" : "Dashboard"}</p>
          </div>
          {team && dashboardTab === "members" && <label className="relative hidden min-w-0 max-w-sm flex-1 md:block"><span className="sr-only">Search organization members</span><Icon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" /></Icon><input type="search" value={dashboardSearch} onChange={(event) => setDashboardSearch(event.target.value)} placeholder="Search..." className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10" /></label>}
          <div className="flex items-center gap-3">
            <NotificationBell organizationId={selectedOrganization?.id} />
            {team && ["owner", "admin"].includes(selectedOrganization.role) && <button type="button" onClick={() => setDashboardTab("invitations")} aria-label="View invitations" className="relative rounded-lg p-2 text-slate-500 hover:bg-white hover:text-indigo-600"><Icon><path d="M3 6h18v12H3zM3 7l9 7 9-7" /></Icon></button>}
            <span className="hidden text-right sm:block">
              <span className="block text-sm font-semibold text-slate-700">{user?.full_name || user?.first_name || "Your account"}</span>
              <span className="block text-xs capitalize text-slate-400">{personal ? "Personal" : selectedOrganization?.role || "Firm owner"}</span>
            </span>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700" aria-hidden="true">
              {(user?.first_name || "U").slice(0, 1).toUpperCase()}
            </span>
          </div>
        </header>

        <div className={`relative mx-auto min-h-[calc(100vh-76px)] ${!creating ? "max-w-[1500px] px-0 py-4" : "flex max-w-5xl flex-col gap-5 items-center justify-center px-4 py-8 sm:px-8 lg:px-10"}`}>
          {error && <FeedbackToast message={error} type="error" onDismiss={() => setError("")} />}
          {notice && <FeedbackToast message={notice} type="success" onDismiss={() => setNotice("")} />}

          <PendingInvitations invitations={invitations} onJoined={onJoined} />
          {creating ? (
            <section className="w-full max-w-xl rounded-2xl border border-white bg-white/95 px-6 py-7 shadow-xl shadow-indigo-900/5 sm:px-10 sm:py-8">
              <CreateOrganizationIllustration />
              <div className="mx-auto mt-2 max-w-sm text-center">
                <h1 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-[28px]">Create your organization</h1>
                <p className="mt-2 text-sm leading-6 text-slate-500">Create a shared workspace for your firm’s clients, cases and deadlines.</p>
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
                  placeholder="e.g. Firmora Advisors"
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
                <Link to={selectedOrganization ? dashboardUrl : "/login"} className="block rounded-lg py-1 text-center text-xs font-semibold text-indigo-600 underline-offset-4 hover:underline">{organizations.length ? "Back to dashboard" : "Back to sign in"}</Link>
              </form>
            </section>
          ) : selectedOrganization ? (
            <OrganizationDashboard
              key={selectedOrganization.id}
              organization={selectedOrganization}
              organizations={organizations}
              onSelectOrganization={selectWorkspace}
              selectedTab={personal || (dashboardTab === "invitations" && selectedOrganization.role === "member") ? "overview" : dashboardTab}
              onSelectTab={setDashboardTab}
              search={dashboardSearch}
              onSearchChange={setDashboardSearch}
              user={user}
            />
          ) : null}
        </div>
    </div>
  );
};

export default OrganizationManagement;
