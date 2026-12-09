import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axiosInstance from "../api/AxiosInstance";

const fieldClass = "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";

const OrganizationManagement = () => {
  const [organizations, setOrganizations] = useState([]);
  const [selectedOrganizationId, setSelectedOrganizationId] = useState("");
  const [members, setMembers] = useState([]);
  const [organizationName, setOrganizationName] = useState("");
  const [inviteeFirstName, setInviteeFirstName] = useState("");
  const [inviteeLastName, setInviteeLastName] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberRole, setMemberRole] = useState("member");
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [isSendingInvitation, setIsSendingInvitation] = useState(false);
  const [removingMembershipId, setRemovingMembershipId] = useState(null);
  const [isInviteDrawerOpen, setIsInviteDrawerOpen] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    axiosInstance.get("/organizations")
      .then(({ data }) => {
        if (!active) return;
        const rows = data.data || [];
        setOrganizations(rows);
        if (rows.length) setSelectedOrganizationId(String(rows[0].id));
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || "Could not load your organizations.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!selectedOrganizationId) return undefined;

    let active = true;
    axiosInstance.get(`/organizations/${selectedOrganizationId}/members`)
      .then(({ data }) => {
        if (active) setMembers(data.data || []);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || "Could not load organization members.");
      });
    return () => { active = false; };
  }, [selectedOrganizationId]);

  useEffect(() => {
    if (!isInviteDrawerOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setIsInviteDrawerOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isInviteDrawerOpen]);

  const handleCreateOrganization = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setIsCreating(true);
    try {
      const { data } = await axiosInstance.post("/organizations", { name: organizationName });
      const organization = data.data;
      setOrganizations((previous) => [...previous, organization]);
      setSelectedOrganizationId(String(organization.id));
      setOrganizationName("");
      setNotice("Organization created. You are its owner.");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not create the organization.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleSendInvitation = async (event) => {
    event.preventDefault();
    if (!selectedOrganizationId) return;
    setError("");
    setNotice("");
    setIsSendingInvitation(true);
    try {
      await axiosInstance.post(`/organizations/${selectedOrganizationId}/invitations`, {
        first_name: inviteeFirstName,
        last_name: inviteeLastName,
        email: memberEmail,
        role: memberRole,
      });
      const { data } = await axiosInstance.get(`/organizations/${selectedOrganizationId}/members`);
      setMembers(data.data || []);
      setInviteeFirstName("");
      setInviteeLastName("");
      setMemberEmail("");
      setMemberRole("member");
      setIsInviteDrawerOpen(false);
      setNotice("Invitation sent. The user becomes a member after accepting it.");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not send this invitation.");
    } finally {
      setIsSendingInvitation(false);
    }
  };

  const handleRemoveMember = async (member) => {
    setError("");
    setNotice("");
    setRemovingMembershipId(member.membership_id);
    try {
      await axiosInstance.delete(
        `/organizations/${selectedOrganizationId}/members/${member.membership_id}`,
      );
      const { data } = await axiosInstance.get(`/organizations/${selectedOrganizationId}/members`);
      setMembers(data.data || []);
      setNotice(member.status === "active" ? "Member removed from the organization." : "Invitation revoked.");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not remove this member.");
    } finally {
      setRemovingMembershipId(null);
    }
  };

  const selectedOrganization = organizations.find((org) => String(org.id) === selectedOrganizationId);
  const canInviteMembers = ["owner", "admin"].includes(selectedOrganization?.role);

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <Link to="/home" className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:text-indigo-700">
          <span aria-hidden="true">←</span> Back to dashboard
        </Link>

        <header className="mb-8 mt-7">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">Firm workspace</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            {organizations.length ? "Manage organization" : "Create your organization"}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            {organizations.length
              ? "View your organization and manage the people who work in it."
              : "Create your firm workspace to get started. You’ll be its owner."}
          </p>
        </header>

        {error && <p role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
        {notice && <p role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

        {isLoading ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-sm">Loading your organization…</section>
        ) : organizations.length === 0 ? (
          <section className="max-w-2xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <h2 className="text-lg font-semibold tracking-tight">Organization details</h2>
            <p className="mt-1 text-sm leading-6 text-slate-500">Enter your firm name. You can invite your team after it’s created.</p>
            <form onSubmit={handleCreateOrganization} className="mt-5 space-y-4">
              <div>
                <label htmlFor="organization-name" className="text-sm font-medium text-slate-700">Organization name</label>
                <input id="organization-name" name="organizationName" required maxLength={150} value={organizationName} onChange={(event) => setOrganizationName(event.target.value)} placeholder="e.g. Sharma & Associates" className={fieldClass} />
              </div>
              <button type="submit" disabled={isCreating} className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-wait disabled:opacity-60">
                {isCreating ? "Creating…" : "Create organization"}
              </button>
            </form>
          </section>
        ) : (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <div className="flex flex-col gap-5 border-b border-slate-100 pb-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">Organization details</p>
                {organizations.length > 1 ? (
                  <select
                    aria-label="Select organization"
                    value={selectedOrganizationId}
                    onChange={(event) => {
                      setError("");
                      setMembers([]);
                      setSelectedOrganizationId(event.target.value);
                    }}
                    className={`${fieldClass} max-w-xl`}
                  >
                    {organizations.map((organization) => <option key={organization.id} value={organization.id}>{organization.name}</option>)}
                  </select>
                ) : (
                  <h2 className="mt-2 truncate text-2xl font-semibold tracking-tight">{selectedOrganization?.name}</h2>
                )}
                <p className="mt-2 text-sm capitalize text-slate-500">Your role: {selectedOrganization?.role}</p>
              </div>
              {canInviteMembers && (
                <button
                  type="button"
                  onClick={() => { setError(""); setIsInviteDrawerOpen(true); }}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                >
                  <span aria-hidden="true" className="text-lg leading-none">+</span> Invite member
                </button>
              )}
            </div>

            <div className="mt-6">
              <h3 className="text-lg font-semibold tracking-tight">Members</h3>
              <p className="mt-1 text-sm text-slate-500">Members become active after they accept their email invitation.</p>
            </div>

            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead><tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400"><th className="pb-3 font-semibold">Name</th><th className="pb-3 font-semibold">Email</th><th className="pb-3 font-semibold">Role and actions</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {members.map((member) => (
                    <tr key={member.membership_id}>
                      <td className="py-3 pr-3 font-medium text-slate-800">{member.first_name} {member.last_name}</td>
                      <td className="py-3 pr-3 text-slate-500">{member.email}</td>
                      <td className="py-3">
                        <span className="capitalize text-slate-600">{member.role}</span>
                        {member.status !== "active" && <span className="ml-2 rounded-full bg-amber-50 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-amber-700">{member.status === "expired" ? "Expired" : "Pending"}</span>}
                        {member.can_remove && (
                          <button
                            type="button"
                            onClick={() => handleRemoveMember(member)}
                            disabled={removingMembershipId !== null}
                            aria-label={`${member.status === "active" ? "Remove" : "Revoke invitation for"} ${member.email}`}
                            className="ml-3 rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 disabled:cursor-wait disabled:opacity-50"
                          >
                            {removingMembershipId === member.membership_id ? "Removing…" : member.status === "active" ? "Remove" : "Revoke"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!members.length && <tr><td colSpan="3" className="py-8 text-center text-slate-500">No members yet. Invite someone to join your organization.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>

      {isInviteDrawerOpen && (
        <div className="fixed inset-0 z-50">
          <button
            type="button"
            aria-label="Close invite member panel"
            onClick={() => setIsInviteDrawerOpen(false)}
            className="absolute inset-0 h-full w-full cursor-default bg-slate-950/40"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="invite-member-title"
            className="invite-member-drawer absolute right-0 top-0 flex h-full w-full flex-col overflow-y-auto bg-white shadow-2xl sm:w-1/2"
          >
            <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5 sm:px-8">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600">{selectedOrganization?.name}</p>
                <h2 id="invite-member-title" className="mt-2 text-2xl font-semibold tracking-tight">Invite a member</h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">They’ll receive an email invitation and join after accepting it.</p>
              </div>
              <button type="button" onClick={() => setIsInviteDrawerOpen(false)} aria-label="Close panel" className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
              </button>
            </div>

            <form onSubmit={handleSendInvitation} className="flex flex-1 flex-col px-6 py-6 sm:px-8">
              <div className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="invite-first-name" className="text-sm font-medium text-slate-700">First name</label>
                    <input id="invite-first-name" name="first_name" autoComplete="given-name" required maxLength={100} value={inviteeFirstName} onChange={(event) => setInviteeFirstName(event.target.value)} placeholder="First name" className={fieldClass} />
                  </div>
                  <div>
                    <label htmlFor="invite-last-name" className="text-sm font-medium text-slate-700">Last name</label>
                    <input id="invite-last-name" name="last_name" autoComplete="family-name" required maxLength={100} value={inviteeLastName} onChange={(event) => setInviteeLastName(event.target.value)} placeholder="Last name" className={fieldClass} />
                  </div>
                </div>
                <div>
                  <label htmlFor="invite-email" className="text-sm font-medium text-slate-700">Email address</label>
                  <input id="invite-email" type="email" name="email" autoComplete="email" autoCapitalize="none" required value={memberEmail} onChange={(event) => setMemberEmail(event.target.value)} placeholder="colleague@example.com" className={fieldClass} />
                </div>
                <div>
                  <label htmlFor="invite-role" className="text-sm font-medium text-slate-700">Organization role</label>
                  <select id="invite-role" name="role" value={memberRole} onChange={(event) => setMemberRole(event.target.value)} className={fieldClass}>
                    <option value="member">Member</option>
                    <option value="admin" disabled={selectedOrganization?.role !== "owner"}>Admin</option>
                  </select>
                  {selectedOrganization?.role !== "owner" && <p className="mt-2 text-xs text-slate-400">Only the organization owner can invite an admin.</p>}
                </div>
              </div>

              <div className="mt-auto pt-8">
                {error && <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
                <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                  <button type="button" onClick={() => setIsInviteDrawerOpen(false)} className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50">Cancel</button>
                  <button type="submit" disabled={isSendingInvitation} className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-wait disabled:opacity-60">
                    {isSendingInvitation ? "Sending invitation…" : "Invite member"}
                  </button>
                </div>
              </div>
            </form>
          </aside>
        </div>
      )}
    </main>
  );
};

export default OrganizationManagement;
