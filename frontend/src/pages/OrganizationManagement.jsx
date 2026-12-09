import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axiosInstance from "../api/AxiosInstance";

const fieldClass = "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";

const OrganizationManagement = () => {
  const [organizations, setOrganizations] = useState([]);
  const [selectedOrganizationId, setSelectedOrganizationId] = useState("");
  const [members, setMembers] = useState([]);
  const [organizationName, setOrganizationName] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberRole, setMemberRole] = useState("member");
  const [isLoading, setIsLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [isSendingInvitation, setIsSendingInvitation] = useState(false);
  const [removingMembershipId, setRemovingMembershipId] = useState(null);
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
        email: memberEmail,
        role: memberRole,
      });
      const { data } = await axiosInstance.get(`/organizations/${selectedOrganizationId}/members`);
      setMembers(data.data || []);
      setMemberEmail("");
      setMemberRole("member");
      setNotice("Invitation sent. The user will become a member after accepting it.");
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

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <Link to="/home" className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:text-indigo-700">
          <span aria-hidden="true">←</span> Back to dashboard
        </Link>

        <header className="mb-8 mt-7">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">Workspace setup</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Organizations</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Create your firm workspace and invite people by email. They become members only after accepting the invitation.</p>
        </header>

        {error && <p role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
        {notice && <p role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

        <div className="grid gap-6 lg:grid-cols-[0.85fr_1.15fr]">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-semibold tracking-tight">Create an organization</h2>
            <p className="mt-1 text-sm leading-6 text-slate-500">You’ll become the owner and can manage its members.</p>
            <form onSubmit={handleCreateOrganization} className="mt-5 space-y-4">
              <div>
                <label htmlFor="organization-name" className="text-sm font-medium text-slate-700">Organization name</label>
                <input id="organization-name" name="organizationName" required maxLength={150} value={organizationName} onChange={(event) => setOrganizationName(event.target.value)} placeholder="e.g. Sharma & Associates" className={fieldClass} />
              </div>
              <button type="submit" disabled={isCreating} className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-wait disabled:opacity-60">
                {isCreating ? "Creating…" : "Create organization"}
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold tracking-tight">Organization members</h2>
                <p className="mt-1 text-sm leading-6 text-slate-500">Invite someone using their email address.</p>
              </div>
              {organizations.length > 0 && (
                <select aria-label="Select organization" value={selectedOrganizationId} onChange={(event) => { setError(""); setMembers([]); setSelectedOrganizationId(event.target.value); }} className="max-w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700">
                  {organizations.map((organization) => <option key={organization.id} value={organization.id}>{organization.name}</option>)}
                </select>
              )}
            </div>

            {isLoading ? (
              <p className="mt-6 text-sm text-slate-500">Loading organizations…</p>
            ) : !organizations.length ? (
              <div className="mt-6 rounded-xl bg-slate-50 p-5 text-sm leading-6 text-slate-500">Create an organization first. Your account will be added as its owner.</div>
            ) : (
              <>
                <div className="mt-5 rounded-xl bg-indigo-50 px-4 py-3">
                  <p className="text-xs font-medium text-indigo-700">Selected organization</p>
                  <p className="mt-1 font-semibold text-indigo-950">{selectedOrganization?.name}</p>
                </div>

                <form onSubmit={handleSendInvitation} className="mt-5 grid gap-3 sm:grid-cols-[1fr_130px_auto] sm:items-end">
                  <div>
                    <label htmlFor="member-email" className="text-sm font-medium text-slate-700">Invite email</label>
                    <input id="member-email" type="email" required autoComplete="email" value={memberEmail} onChange={(event) => setMemberEmail(event.target.value)} placeholder="colleague@example.com" className={fieldClass} />
                  </div>
                  <div>
                    <label htmlFor="member-role" className="text-sm font-medium text-slate-700">Role</label>
                    <select id="member-role" value={memberRole} onChange={(event) => setMemberRole(event.target.value)} className={fieldClass}>
                      <option value="member">Member</option>
                      <option value="admin" disabled={selectedOrganization?.role !== "owner"}>Admin</option>
                    </select>
                  </div>
                  <button type="submit" disabled={isSendingInvitation} className="rounded-xl border border-indigo-600 px-4 py-3 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50 disabled:cursor-wait disabled:opacity-60">
                    {isSendingInvitation ? "Sending…" : "Send invite"}
                  </button>
                </form>

                <div className="mt-7 overflow-x-auto">
                  <table className="w-full min-w-[420px] text-left text-sm">
                    <thead><tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400"><th className="pb-3 font-semibold">User</th><th className="pb-3 font-semibold">Email</th><th className="pb-3 font-semibold">Role</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {members.map((member) => (
                        <tr key={member.membership_id}>
                          <td className="py-3 pr-3 font-medium text-slate-800">{member.first_name} {member.last_name}</td>
                          <td className="py-3 pr-3 text-slate-500">{member.email}</td>
                          <td className="py-3">
                            <span className="capitalize text-slate-600">{member.role}</span>
                            {member.status !== "active" && (
                              <span className="ml-2 rounded-full bg-amber-50 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                                {member.status === "expired" ? "Expired" : "Pending"}
                              </span>
                            )}
                            {member.can_remove && (
                              <button
                                type="button"
                                onClick={() => handleRemoveMember(member)}
                                disabled={removingMembershipId !== null}
                                aria-label={`${member.status === "active" ? "Remove" : "Revoke invitation for"} ${member.email}`}
                                className="ml-3 rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 disabled:cursor-wait disabled:opacity-50"
                              >
                                {removingMembershipId === member.membership_id
                                  ? "Removing…"
                                  : member.status === "active" ? "Remove" : "Revoke"}
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                      {!members.length && <tr><td colSpan="3" className="py-5 text-center text-slate-500">No members to show yet.</td></tr>}
                    </tbody>
                  </table>
                </div>
                <p className="mt-4 text-xs leading-5 text-slate-400">Invitations expire after 7 days. Enter a pending invite’s email again to resend it. Recipients must sign in with the invited email and accept. Admins can invite members; only the owner can invite another admin.</p>
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
};

export default OrganizationManagement;
