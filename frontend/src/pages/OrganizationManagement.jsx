import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axiosInstance from "../api/axiosInstance";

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
  const [isAddingMember, setIsAddingMember] = useState(false);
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

  const handleAddMember = async (event) => {
    event.preventDefault();
    if (!selectedOrganizationId) return;
    setError("");
    setNotice("");
    setIsAddingMember(true);
    try {
      await axiosInstance.post(`/organizations/${selectedOrganizationId}/members`, {
        email: memberEmail,
        role: memberRole,
      });
      const { data } = await axiosInstance.get(`/organizations/${selectedOrganizationId}/members`);
      setMembers(data.data || []);
      setMemberEmail("");
      setMemberRole("member");
      setNotice("User added to the organization.");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not add this user.");
    } finally {
      setIsAddingMember(false);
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
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Create your firm workspace, then add verified Fintech accounts and give each person the right access.</p>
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
                <p className="mt-1 text-sm leading-6 text-slate-500">Add an existing account by its verified email address.</p>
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

                <form onSubmit={handleAddMember} className="mt-5 grid gap-3 sm:grid-cols-[1fr_130px_auto] sm:items-end">
                  <div>
                    <label htmlFor="member-email" className="text-sm font-medium text-slate-700">User email</label>
                    <input id="member-email" type="email" required autoComplete="email" value={memberEmail} onChange={(event) => setMemberEmail(event.target.value)} placeholder="colleague@example.com" className={fieldClass} />
                  </div>
                  <div>
                    <label htmlFor="member-role" className="text-sm font-medium text-slate-700">Role</label>
                    <select id="member-role" value={memberRole} onChange={(event) => setMemberRole(event.target.value)} className={fieldClass}>
                      <option value="member">Member</option>
                      <option value="admin" disabled={selectedOrganization?.role !== "owner"}>Admin</option>
                    </select>
                  </div>
                  <button type="submit" disabled={isAddingMember} className="rounded-xl border border-indigo-600 px-4 py-3 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50 disabled:cursor-wait disabled:opacity-60">
                    {isAddingMember ? "Adding…" : "Add user"}
                  </button>
                </form>

                <div className="mt-7 overflow-x-auto">
                  <table className="w-full min-w-[420px] text-left text-sm">
                    <thead><tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400"><th className="pb-3 font-semibold">User</th><th className="pb-3 font-semibold">Email</th><th className="pb-3 font-semibold">Role</th></tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {members.map((member) => (
                        <tr key={member.id}>
                          <td className="py-3 pr-3 font-medium text-slate-800">{member.first_name} {member.last_name}</td>
                          <td className="py-3 pr-3 text-slate-500">{member.email}</td>
                          <td className="py-3 capitalize text-slate-600">{member.role}</td>
                        </tr>
                      ))}
                      {!members.length && <tr><td colSpan="3" className="py-5 text-center text-slate-500">No members to show yet.</td></tr>}
                    </tbody>
                  </table>
                </div>
                <p className="mt-4 text-xs leading-5 text-slate-400">Users must sign up and verify their email before they can be added. Admins can add members; only the owner can add another admin.</p>
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
};

export default OrganizationManagement;
