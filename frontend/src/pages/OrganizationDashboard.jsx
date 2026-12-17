import { can } from "../workspaceAccess.js";
import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import axiosInstance from "../api/axiosInstance.js";
import FeedbackToast from "../components/FeedbackToast.jsx";

const Icon = ({ children, className = "h-5 w-5" }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">{children}</svg>
);

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};

const initials = (firstName, lastName, email) => {
  const name = [firstName, lastName].filter(Boolean).join(" ").trim();
  if (name) return name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  return (email || "?").slice(0, 1).toUpperCase();
};

const roleTone = {
  owner: "bg-violet-50 text-violet-700",
  admin: "bg-indigo-50 text-indigo-700",
  member: "bg-slate-100 text-slate-600",
};

const statusTone = {
  active: "bg-emerald-50 text-emerald-700",
  pending: "bg-amber-50 text-amber-700",
  expired: "bg-rose-50 text-rose-700",
};

const RoleBadge = ({ role }) => (
  <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${roleTone[role] || roleTone.member}`}>
    {role}
  </span>
);

const StatusBadge = ({ status }) => (
  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${statusTone[status] || statusTone.pending}`}>
    <span className={`h-1.5 w-1.5 rounded-full ${status === "active" ? "bg-emerald-500" : status === "expired" ? "bg-rose-500" : "bg-amber-500"}`} />
    {status}
  </span>
);

const OrganizationDashboard = ({ organization, organizations, onSelectOrganization, selectedTab, onSelectTab, search, onSearchChange, user }) => {
  const [editingAdmin, setEditingAdmin] = useState(null);
  const personal = Boolean(organization.is_personal);
  const [members, setMembers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [activeMenuId, setActiveMenuId] = useState(null);
  const [isSendingInvitation, setIsSendingInvitation] = useState(false);
  const [savingMembershipId, setSavingMembershipId] = useState(null);
  const [inviteForm, setInviteForm] = useState({ first_name: "", last_name: "", email: "", role: "member" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function leave() {
    if (!window.confirm(`Leave ${organization.name}? You will need a new invitation to return.`)) return;
    try {
      await axiosInstance.post(`/organizations/${organization.id}/leave`);
      window.location.replace("/organizations");
    } catch (err) {
      setError(err.response?.data?.message || "Could not leave the organization.");
    }
  }

  const loadMembers = async () => {
    if (!organization?.id) return;
    setIsLoading(true);
    try {
      const { data } = await axiosInstance.get(`/organizations/${organization.id}/members`);
      setMembers(data.data || []);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not load organization members.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (personal) return;
    let active = true;
    axiosInstance.get(`/organizations/${organization.id}/members`)
      .then(({ data }) => {
        if (active) setMembers(data.data || []);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || "Could not load organization members.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, [organization.id, personal]);

  useEffect(() => {
    if (!isInviteOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setIsInviteOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isInviteOpen]);

  const activeMembers = members.filter((member) => member.status === "active");
  const pendingInvitations = members.filter((member) => member.status === "pending" || member.status === "expired");
  const canInvite = !personal && ["owner", "admin"].includes(organization?.role);
  const filteredMembers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return members;
    return members.filter((member) => `${member.first_name || ""} ${member.last_name || ""} ${member.email || ""} ${member.role}`.toLowerCase().includes(query));
  }, [members, search]);

  const sendInvitation = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setIsSendingInvitation(true);
    try {
      const { data } = await axiosInstance.post(`/organizations/${organization.id}/invitations`, inviteForm);
      setInviteForm({ first_name: "", last_name: "", email: "", role: "member" });
      setIsInviteOpen(false);
      setNotice(data.message || "Invitation sent.");
      await loadMembers();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not send this invitation.");
    } finally {
      setIsSendingInvitation(false);
    }
  };

  const updateRole = async (member, role) => {
    setError("");
    setNotice("");
    setSavingMembershipId(member.membership_id);
    try {
      await axiosInstance.patch(`/organizations/${organization.id}/members/${member.membership_id}/role`, { role });
      setNotice(`${member.first_name || member.email}’s role was updated.`);
      await loadMembers();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not update this member’s role.");
    } finally {
      setSavingMembershipId(null);
    }
  };

  const removeMember = async (member) => {
    setActiveMenuId(null);
    setError("");
    setNotice("");
    setSavingMembershipId(member.membership_id);
    try {
      const { data } = await axiosInstance.delete(`/organizations/${organization.id}/members/${member.membership_id}`);
      setNotice(data.message || "Member removed from the organization.");
      await loadMembers();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not remove this member.");
    } finally {
      setSavingMembershipId(null);
    }
  };

  const resendInvitation = async (member) => {
    setError("");
    setNotice("");
    setSavingMembershipId(member.membership_id);
    try {
      const { data } = await axiosInstance.post(`/organizations/${organization.id}/invitations`, {
        first_name: member.first_name,
        last_name: member.last_name,
        email: member.email,
        role: member.role,
      });
      setNotice(data.message || `Invitation resent to ${member.email}.`);
      await loadMembers();
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not resend this invitation.");
    } finally {
      setSavingMembershipId(null);
    }
  };


  const expiryCopy = (member) => {
    if (member.status === "expired") return "Expired";
    if (!member.invitation_expires_at) return "Pending";
    return `Expires ${formatDate(member.invitation_expires_at)}`;
  };
  const createdAt = formatDate(organization?.created_at);
  const ownerName = user?.full_name || [user?.first_name, user?.last_name].filter(Boolean).join(" ") || "Organization owner";
  const orgInitials = (organization?.name || "O").split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <FeedbackToast message={error} type="error" onDismiss={() => setError("")} />
      <FeedbackToast message={notice} type="success" onDismiss={() => setNotice("")} />

      <div className="flex flex-col gap-5 border-b border-slate-200 pb-6 md:flex-row md:items-start md:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-lg font-bold text-white shadow-lg shadow-indigo-600/20">{orgInitials}</span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {organizations.length > 1 ? (
                <select aria-label="Select workspace" value={organization.id} onChange={(event) => onSelectOrganization(event.target.value)} className="max-w-full rounded-lg border-0 bg-transparent p-0 pr-7 text-xl font-bold tracking-tight text-slate-950 focus:ring-2 focus:ring-indigo-500 sm:text-2xl">
                  {organizations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              ) : <h1 className="truncate text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">{organization.name}</h1>}
              {!personal && <RoleBadge role={organization.role} />}
            </div>
            <p className="mt-1 text-sm text-slate-500">{personal ? "Only you can access this workspace." : "Your firm workspace and team."}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-slate-500">
              {!personal && <span className="inline-flex items-center gap-1.5"><Icon className="h-4 w-4"><circle cx="9" cy="8" r="3" /><path d="M3.5 20a5.5 5.5 0 0 1 11 0M16 11a3 3 0 1 0-1.3-5.7M17 15a5 5 0 0 1 3.5 4.8" /></Icon>{activeMembers.length} {activeMembers.length === 1 ? "Member" : "Members"}</span>}
              <span className="inline-flex items-center gap-1.5"><Icon className="h-4 w-4"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></Icon>Created on {createdAt}</span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/organizations?organization=${organization.id}&create=1`} className="w-fit rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-indigo-700 shadow-sm hover:bg-indigo-50">Create an organization</Link>
          {!personal && organization.role !== "owner" && <button className="rounded-lg px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50" onClick={leave}>Leave organization</button>}
          {!personal && can(organization, "settings") && <button type="button" onClick={() => setIsSettingsOpen(true)} className="inline-flex w-fit items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">
          <Icon className="h-4 w-4"><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z" /></Icon>
          Organization settings
        </button>}
        </div>
      </div>

      <div className="mt-5 flex gap-6 border-b border-slate-200" role="tablist" aria-label="Workspace sections">
        {[
          { id: "overview", label: "Overview" },
          ...(!personal ? [{ id: "members", label: "Members" }] : []),
          ...(canInvite ? [{ id: "invitations", label: "Invitations", count: pendingInvitations.length }] : []),
        ].map((tab) => (
          <button key={tab.id} type="button" role="tab" aria-selected={selectedTab === tab.id} onClick={() => onSelectTab(tab.id)} className={`relative -mb-px flex items-center gap-2 border-b-2 px-1 pb-3 text-sm font-semibold transition ${selectedTab === tab.id ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
            {tab.label}{tab.count > 0 && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">{tab.count}</span>}
          </button>
        ))}
      </div>

      {selectedTab === "members" && (
        <div className={`mt-6 grid gap-5 ${canInvite ? "xl:grid-cols-[minmax(0,1.8fr)_minmax(290px,1fr)]" : ""}`}>
          <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-slate-950">Organization members</h2>
                <p className="mt-1 text-sm text-slate-500">{canInvite ? "Manage your team members and their roles." : "People who share your assigned cases."}</p>
              </div>
              {canInvite && <button type="button" onClick={() => { setError(""); setIsInviteOpen(true); }} className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"><Icon className="h-4 w-4"><path d="M12 5v14M5 12h14" /></Icon>Invite member</button>}
            </div>
            <label className="relative mt-5 block max-w-sm md:hidden">
              <span className="sr-only">Search members</span>
              <Icon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" /></Icon>
              <input type="search" value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder="Search members..." className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10" />
            </label>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-800px text-left text-sm">
                <thead><tr className="border-y border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-slate-400"><th className="px-3 py-3">Name</th><th className="px-3 py-3">Email</th><th className="px-3 py-3">Role</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Joined on</th><th className="px-3 py-3 text-right">Actions</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoading ? <tr><td colSpan="6" className="px-3 py-12 text-center text-sm text-slate-500">Loading members…</td></tr> : filteredMembers.map((member) => (
                    <tr key={member.membership_id} className="hover:bg-slate-50/60">
                      <td className="px-3 py-3"><div className="flex items-center gap-2.5"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-[11px] font-bold text-indigo-700">{initials(member.first_name, member.last_name, member.email)}</span><span className="font-semibold text-slate-800">{nameFor(member)}</span></div></td>
                      <td className="px-3 py-3 text-slate-500">{member.email}</td>
                      <td className="px-3 py-3">{member.role === "owner" || !member.can_change_role ? <RoleBadge role={member.role} /> : <select aria-label={`Role for ${nameFor(member)}`} value={member.role} disabled={savingMembershipId === member.membership_id} onChange={(event) => updateRole(member, event.target.value)} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold capitalize text-slate-700 outline-none focus:border-indigo-500 disabled:opacity-60"><option value="member">Member</option><option value="admin">Admin</option></select>}</td>
                      <td className="px-3 py-3"><StatusBadge status={member.status} /></td>
                      <td className="px-3 py-3 text-xs text-slate-500">{member.status === "active" ? formatDate(member.joined_at) : "—"}</td>
                      <td className="relative px-3 py-3 text-right">
                        {member.can_change_role && member.role === "admin" &&
                          <button className="mr-2 font-semibold text-indigo-700" onClick={() => setEditingAdmin(member)}>Permissions</button>}
                        {member.can_remove && <button type="button" aria-label={`Actions for ${nameFor(member)}`} aria-expanded={activeMenuId === member.membership_id} onClick={() => setActiveMenuId(activeMenuId === member.membership_id ? null : member.membership_id)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"><Icon className="h-4 w-4"><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></Icon></button>}
                        {activeMenuId === member.membership_id && <div className="absolute right-4 top-11 z-20 w-40 rounded-xl border border-slate-200 bg-white p-1 text-left shadow-xl"><button type="button" onClick={() => removeMember(member)} className="w-full rounded-lg px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50">{member.status === "active" ? "Remove member" : "Revoke invitation"}</button></div>}
                      </td>
                    </tr>
                  ))}
                  {!isLoading && filteredMembers.length === 0 && <tr><td colSpan="6" className="px-3 py-12 text-center text-sm text-slate-500">{search ? "No matching members." : "No members to show yet."}</td></tr>}
                </tbody>
              </table>
            </div>
          </section>

          {canInvite && <div className="space-y-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Icon className="h-4 w-4 text-indigo-600"><path d="M4 5h16v15H4zM8 3v4m8-4v4M4 10h16" /></Icon>Pending invitations</h2>
                <button type="button" onClick={() => onSelectTab("invitations")} className="text-xs font-semibold text-indigo-600 hover:underline">View all <span aria-hidden="true">→</span></button>
              </div>
              {pendingInvitations.length ? (
                <ul className="mt-4 divide-y divide-slate-100">
                  {pendingInvitations.slice(0, 3).map((member) => <li key={member.membership_id} className="flex items-center gap-3 py-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-[11px] font-bold text-indigo-700">{initials(member.first_name, member.last_name, member.email)}</span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold text-slate-800">{nameFor(member)}</span><span className="block truncate text-[11px] text-slate-400">{member.email}</span></span><span className="shrink-0 text-[10px] text-amber-700">{expiryCopy(member)}</span><button type="button" onClick={() => resendInvitation(member)} disabled={!canInvite || savingMembershipId === member.membership_id} className="shrink-0 text-[11px] font-semibold text-indigo-600 hover:underline disabled:text-slate-300">Resend</button></li>)}
                </ul>
              ) : <p className="mt-4 rounded-xl bg-slate-50 px-3 py-4 text-xs leading-5 text-slate-500">No pending invitations. Invite a teammate to get started.</p>}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Icon className="h-4 w-4 text-indigo-600"><path d="M3 20h18M5 17l4-5 3 3 6-8" /><path d="M15 7h3v3" /></Icon>Organization overview</h2>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <Metric icon={<Icon className="h-4 w-4"><circle cx="9" cy="8" r="3" /><path d="M3.5 20a5.5 5.5 0 0 1 11 0" /></Icon>} label="Total members" value={activeMembers.length} />
                <Metric icon={<Icon className="h-4 w-4"><path d="M4 5h16v15H4zM8 3v4m8-4v4M4 10h16" /></Icon>} label="Pending invites" value={pendingInvitations.length} />
              </div>
              <div className="mt-3 rounded-xl bg-slate-50 px-3 py-3"><p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Organization owner</p><p className="mt-1 text-xs font-semibold text-slate-700">{ownerName}</p></div>
            </section>
          </div>}
        </div>
      )}

      {selectedTab === "invitations" && (
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-lg font-bold text-slate-950">Invitations</h2><p className="mt-1 text-sm text-slate-500">Track and resend invitations to join {organization.name}.</p></div>{canInvite && <button type="button" onClick={() => setIsInviteOpen(true)} className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">Invite member</button>}</div>
          <div className="mt-5 overflow-x-auto"><table className="w-full min-w-680px text-left text-sm"><thead><tr className="border-y border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-slate-400"><th className="px-3 py-3">Name</th><th className="px-3 py-3">Email</th><th className="px-3 py-3">Role</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Expires</th><th className="px-3 py-3">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{pendingInvitations.map((member) => <tr key={member.membership_id}><td className="px-3 py-3 font-semibold text-slate-800">{nameFor(member)}</td><td className="px-3 py-3 text-slate-500">{member.email}</td><td className="px-3 py-3"><RoleBadge role={member.role} /></td><td className="px-3 py-3"><StatusBadge status={member.status} /></td><td className="px-3 py-3 text-slate-500">{formatDate(member.invitation_expires_at)}</td><td className="px-3 py-3"><button type="button" onClick={() => resendInvitation(member)} disabled={!canInvite || savingMembershipId === member.membership_id} className="text-xs font-semibold text-indigo-600 hover:underline disabled:text-slate-300">Resend</button></td></tr>)}{pendingInvitations.length === 0 && <tr><td colSpan="6" className="px-3 py-12 text-center text-sm text-slate-500">No pending invitations.</td></tr>}</tbody></table></div>
        </section>
      )}

      {selectedTab === "overview" && (
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            ["clients", "Clients", "View client profiles and contact details", "M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM3 21a8 7 0 0 1 16 0"],
            ["cases", "Cases", "Track case stages and hearings", "M3 7h18v14H3zM8 7V4h8v3M3 12h18"],
            ["tasks", "Tasks", "Review work and upcoming deadlines", "M4 5h14v16H4zM8 12l3 3 9-10"],
          ].map(([path, title, description, icon]) => (
            <Link key={path} to={`/${path}?organization=${organization.id}`} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-400 hover:shadow-md">
              <span className="flex items-center justify-between text-indigo-600">
                <span className="rounded-xl bg-indigo-50 p-3"><Icon><path d={icon} /></Icon></span>
                <span aria-hidden="true">→</span>
              </span>
              <span className="mt-4 block font-bold text-slate-950">{title}</span>
              <span className="mt-1 block text-sm text-slate-500">{description}</span>
            </Link>
          ))}
        </div>
      )}

      {canInvite && selectedTab === "overview" && (
        <div className="mt-6 grid gap-5 md:grid-cols-3">
          <MetricCard icon={<Icon><circle cx="9" cy="8" r="3" /><path d="M3.5 20a5.5 5.5 0 0 1 11 0" /></Icon>} label="Active members" value={activeMembers.length} hint="People with access to this organization" />
          <MetricCard icon={<Icon><path d="M4 5h16v15H4zM8 3v4m8-4v4M4 10h16" /></Icon>} label="Pending invitations" value={pendingInvitations.length} hint="Invites waiting to be accepted" />
          <MetricCard icon={<Icon><path d="M3 20h18M5 17l4-5 3 3 6-8" /><path d="M15 7h3v3" /></Icon>} label="Organization role" value={organization.role} hint={`Created ${createdAt}`} capitalize />
        </div>
      )}

      {isInviteOpen && (
        <div className="fixed inset-0 z-50">
          <button type="button" aria-label="Close invite member panel" onClick={() => setIsInviteOpen(false)} className="absolute inset-0 h-full w-full bg-slate-950/40" />
          <aside role="dialog" aria-modal="true" aria-labelledby="invite-member-title" className="absolute right-0 top-0 flex h-full w-full flex-col overflow-y-auto bg-white shadow-2xl sm:w-1/2">
            <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5 sm:px-8"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600">{organization.name}</p><h2 id="invite-member-title" className="mt-2 text-2xl font-semibold tracking-tight">Invite a member</h2><p className="mt-2 text-sm leading-6 text-slate-500">They’ll receive an email invitation and join after accepting it.</p></div><button type="button" onClick={() => setIsInviteOpen(false)} aria-label="Close panel" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Icon><path d="m6 6 12 12M18 6 6 18" /></Icon></button></div>
            <form onSubmit={sendInvitation} className="flex flex-1 flex-col px-6 py-6 sm:px-8"><div className="space-y-5"><div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium text-slate-700">First name<input required maxLength={100} autoComplete="given-name" value={inviteForm.first_name} onChange={(event) => setInviteForm((current) => ({ ...current, first_name: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10" /></label><label className="text-sm font-medium text-slate-700">Last name<input required maxLength={100} autoComplete="family-name" value={inviteForm.last_name} onChange={(event) => setInviteForm((current) => ({ ...current, last_name: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10" /></label></div><label className="block text-sm font-medium text-slate-700">Email address<input type="email" required autoComplete="email" autoCapitalize="none" value={inviteForm.email} onChange={(event) => setInviteForm((current) => ({ ...current, email: event.target.value }))} placeholder="colleague@example.com" className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10" /></label><label className="block text-sm font-medium text-slate-700">Organization role<select value={inviteForm.role} onChange={(event) => setInviteForm((current) => ({ ...current, role: event.target.value }))} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10"><option value="member">Member</option>{organization.role === "owner" && <option value="admin">Admin</option>}</select></label></div><div className="mt-auto flex flex-col-reverse gap-3 pt-8 sm:flex-row sm:justify-end"><button type="button" onClick={() => setIsInviteOpen(false)} className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50">Cancel</button><button type="submit" disabled={isSendingInvitation} className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">{isSendingInvitation ? "Sending invitation…" : "Invite member"}</button></div></form>
          </aside>
        </div>
      )}

      {editingAdmin && <AdminPermissions member={editingAdmin} organizationId={organization.id}
        onClose={() => setEditingAdmin(null)} onSaved={() => {
          setEditingAdmin(null);
          setNotice("Permissions updated.");
          loadMembers();
        }} />}
      {isSettingsOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"><section role="dialog" aria-modal="true" aria-labelledby="organization-settings-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"><div className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-indigo-600">Organization</p><h2 id="organization-settings-title" className="mt-2 text-xl font-bold">Organization settings</h2></div><button type="button" aria-label="Close settings" onClick={() => setIsSettingsOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><Icon><path d="m6 6 12 12M18 6 6 18" /></Icon></button></div><dl className="mt-6 space-y-4 text-sm"><div><dt className="text-slate-500">Organization name</dt><dd className="mt-1 font-semibold text-slate-900">{organization.name}</dd></div><div><dt className="text-slate-500">Your role</dt><dd className="mt-1"><RoleBadge role={organization.role} /></dd></div><div><dt className="text-slate-500">Created</dt><dd className="mt-1 font-semibold text-slate-900">{createdAt}</dd></div></dl><button type="button" onClick={() => setIsSettingsOpen(false)} className="mt-7 w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700">Done</button></section></div>}
    </div>
  );
};

const Metric = ({ icon, label, value }) => <div className="rounded-xl bg-slate-50 p-3"><span className="flex items-center gap-2 text-slate-400">{icon}<span className="text-[10px] font-medium uppercase tracking-wide">{label}</span></span><span className="mt-2 block text-xl font-bold text-slate-900">{value}</span></div>;

const MetricCard = ({ icon, label, value, hint, capitalize = false }) => <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">{icon}</span><p className="mt-4 text-sm font-semibold text-slate-500">{label}</p><p className={`mt-1 text-3xl font-bold tracking-tight text-slate-950 ${capitalize ? "capitalize" : ""}`}>{value}</p><p className="mt-2 text-xs leading-5 text-slate-400">{hint}</p></section>;

export default OrganizationDashboard;

const adminOptions = [
  ["quotations", "Quotations and engagements"],
  ["invoices", "Create and manage invoices"],
  ["payments", "Record and reverse payments"],
  ["analytics", "View financial totals"],
  ["settings", "View organization settings"],
];

function AdminPermissions({ member, organizationId, onClose, onSaved }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function save(event) {
    event.preventDefault();
    const permissions = new FormData(event.currentTarget).getAll("permission");
    setSaving(true);
    try {
      await axiosInstance.put(`/organizations/${organizationId}/members/${member.membership_id}/permissions`, { permissions });
      onSaved();
    } catch (err) {
      setError(err.response?.data?.message || "Could not save permissions.");
      setSaving(false);
    }
  }
  return <dialog ref={node => { if (node && !node.open) node.showModal(); }} onCancel={onClose}
    aria-labelledby="permissions-title" className="m-auto w-full max-w-md rounded-2xl p-6 text-slate-900 shadow-xl backdrop:bg-slate-950/40">
    <form onSubmit={save}>
      <h2 id="permissions-title" className="text-xl font-semibold">Admin permissions</h2>
      <p className="mt-1 text-sm text-slate-500">{nameFor(member)} · {member.email}</p>
      <div className="my-5 divide-y divide-slate-100">
        {adminOptions.map(([key, label]) => <label key={key} className="flex cursor-pointer items-center gap-3 py-3 text-sm">
          <input type="checkbox" name="permission" value={key} defaultChecked={member.grants_json?.includes(key)}
            className="size-4 accent-indigo-600" />{label}
        </label>)}
      </div>
      <p className="mb-4 text-xs text-slate-500">Payment access includes viewing invoices. Financial totals are granted separately.</p>
      {error && <p role="alert" className="mb-3 text-sm text-rose-700">{error}</p>}
      <div className="flex justify-end gap-3">
        <button type="button" disabled={saving} className="px-3 text-sm" onClick={onClose}>Cancel</button>
        <button disabled={saving} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Save permissions</button>
      </div>
    </form>
  </dialog>;
}

const nameFor = (member) => [member.first_name, member.last_name].filter(Boolean).join(" ") || member.email;
