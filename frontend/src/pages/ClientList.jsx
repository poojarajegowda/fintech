import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import axiosInstance from "../api/axiosInstance.js";
import FeedbackToast from "../components/FeedbackToast.jsx";
import { clientRequestConfig, formatClientDate } from "../utils/clientManagement.js";

const Icon = ({ children, className = "h-5 w-5" }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">{children}</svg>
);

const inputClass = "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";

const ClientList = () => {
  const { organization, organizationId, workspaceUrl } = useOutletContext();
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("ACTIVE");
  const [offset, setOffset] = useState(0);
  const [result, setResult] = useState({ key: "", clients: [], pagination: null, error: "" });
  const limit = 20;
  const requestKey = `${organizationId}|${search}|${type}|${status}|${offset}`;
  const isLoading = result.key !== requestKey;

  useEffect(() => {
    let active = true;
    const timeoutId = window.setTimeout(async () => {
      try {
        const { data } = await axiosInstance.get("/clients", {
          ...clientRequestConfig(organizationId),
          params: { search, type: type || undefined, status, limit, offset },
        });
        if (active) setResult({ key: requestKey, clients: data.data || [], pagination: data.pagination, error: "" });
      } catch (error) {
        if (active) setResult({
          key: requestKey,
          clients: [],
          pagination: null,
          error: error.response?.data?.message || "Could not load clients.",
        });
      }
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, [organizationId, requestKey, search, type, status, offset]);

  const updateSearch = (value) => {
    setSearch(value);
    setOffset(0);
  };

  const updateType = (value) => {
    setType(value);
    setOffset(0);
  };

  const updateStatus = (value) => {
    setStatus(value);
    setOffset(0);
  };

  const member = organization.role === "member";
  const createUrl = workspaceUrl(organizationId, "/new");

  return (
    <section>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">Relationship management</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">{member ? "My Clients" : "Clients"}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{member ? "Clients linked to your assigned cases." : "A central record for your clients and the work your firm does for them."}</p>
        </div>
        {!member && <Link to={createUrl} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">
          <Icon><path d="M12 5v14m-7-7h14" /></Icon> Add client
        </Link>}
      </div>

      <div className="mt-7 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search clients</span>
            <Icon className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" /></Icon>
            <input type="search" value={search} onChange={(event) => updateSearch(event.target.value)} placeholder={member ? "Search name, email or phone" : "Search name, email, PAN or phone"} className={`${inputClass} pl-10`} />
          </label>
          <label className="flex items-center gap-3 text-sm text-slate-500">
            <span>Type</span>
            <select value={type} onChange={(event) => updateType(event.target.value)} className="min-w-36 rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10">
              <option value="">All clients</option>
              <option value="INDIVIDUAL">Individuals</option>
              <option value="BUSINESS">Businesses</option>
            </select>
          </label>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100">
          <div className="flex gap-1" role="tablist" aria-label="Client status filter">
            {[{ value: "ACTIVE", label: "Active" }, { value: "ARCHIVED", label: "Archived" }, { value: "ALL", label: "All clients" }].map((item) => (
              <button key={item.value} type="button" role="tab" aria-selected={status === item.value} onClick={() => updateStatus(item.value)} className={`border-b-2 px-3 py-3 text-sm font-semibold transition ${status === item.value ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
                {item.label}
              </button>
            ))}
          </div>
          <p className="pb-2 text-xs text-slate-400">{result.pagination ? `${result.pagination.total} ${result.pagination.total === 1 ? "client" : "clients"}` : ""}</p>
        </div>

        {result.error && !isLoading && <FeedbackToast message={result.error} type="error" onDismiss={() => setResult((current) => ({ ...current, error: "" }))} />}

        <div className="mt-4 overflow-x-auto">
          {isLoading ? (
            <div role="status" className="flex min-h-52 items-center justify-center gap-3 text-sm text-slate-500"><span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" /> Loading clients…</div>
          ) : result.clients.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600"><Icon><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M19 8v6m3-3h-6" /></Icon></span>
              <h2 className="mt-4 text-base font-semibold text-slate-900">{search || type ? "No clients match these filters" : status === "ARCHIVED" ? "No archived clients" : member ? "No assigned clients" : "Add your first client"}</h2>
              <p className="mt-1 max-w-md text-sm leading-6 text-slate-500">{search || type ? "Try changing the search term or filters." : status === "ARCHIVED" ? "Archived clients stay available here with their history intact." : member ? "Clients appear here when you join a case." : `Create a client record for ${organization?.name || "your organization"} to keep their contact and tax details together.`}</p>
              {!member && !search && !type && status === "ACTIVE" && <Link to={createUrl} className="mt-4 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">Add client</Link>}
            </div>
          ) : (
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead>
                <tr className="border-y border-slate-100 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-3">Client</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Email</th><th className="px-4 py-3">Phone</th><th className="px-4 py-3">PAN</th><th className="px-4 py-3">Cases</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {result.clients.map((client) => (
                  <tr key={client.id} className="transition hover:bg-slate-50/70">
                    <td className="px-4 py-4"><Link to={workspaceUrl(organizationId, `/${client.id}`)} className="font-semibold text-slate-900 hover:text-indigo-700">{client.client_name}</Link></td>
                    <td className="px-4 py-4"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">{client.client_type === "BUSINESS" ? "Business" : "Individual"}</span></td>
                    <td className="max-w-52 truncate px-4 py-4 text-slate-600">{client.email || "—"}</td>
                    <td className="px-4 py-4 text-slate-600">{client.phone || "—"}</td>
                    <td className="px-4 py-4 font-mono text-xs text-slate-600">{client.pan_masked || "—"}</td>
                    <td className="px-4 py-4 text-slate-600">{client.case_count}</td>
                    <td className="px-4 py-4"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${client.status === "ACTIVE" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}><span className={`h-1.5 w-1.5 rounded-full ${client.status === "ACTIVE" ? "bg-emerald-500" : "bg-slate-400"}`} />{client.status === "ACTIVE" ? "Active" : "Archived"}</span></td>
                    <td className="px-4 py-4 text-xs text-slate-500">{formatClientDate(client.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {result.pagination && result.pagination.total > limit && !isLoading && (
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-sm">
            <span className="text-slate-500">Showing {offset + 1}–{Math.min(offset + result.clients.length, result.pagination.total)} of {result.pagination.total}</span>
            <div className="flex gap-2">
              <button type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - limit))} className="rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-600 disabled:cursor-not-allowed disabled:opacity-40">Previous</button>
              <button type="button" disabled={!result.pagination.hasMore} onClick={() => setOffset(offset + limit)} className="rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-600 disabled:cursor-not-allowed disabled:opacity-40">Next</button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

export default ClientList;
