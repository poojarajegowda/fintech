import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import axiosInstance from "../api/axiosInstance.js";
import { caseRequestConfig, formatCaseDate, formatCaseStatus } from "../utils/caseManagement.js";

const inputClass = "rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";
const badgeClass = { ACTIVE: "bg-emerald-50 text-emerald-700", ON_HOLD: "bg-amber-50 text-amber-700", CLOSED: "bg-slate-100 text-slate-600", ARCHIVED: "bg-slate-100 text-slate-500" };

export default function CaseList() {
  const { organization, organizationId, workspaceUrl } = useOutletContext();
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({ client_id: "", case_type: "", stage: "", assigned_to_user_id: "", status: "ALL" });
  const [options, setOptions] = useState({ clients: [], members: [] });
  const [result, setResult] = useState({ key: "", cases: [], pagination: null, error: "" });
  const [offset, setOffset] = useState(0);
  const limit = 20;
  const queryKey = JSON.stringify([organizationId, search, filters, offset]);
  const loading = result.key !== queryKey;
  const setFilter = (name, value) => { setFilters((current) => ({ ...current, [name]: value })); setOffset(0); };

  useEffect(() => {
    let active = true;
    Promise.all([
      axiosInstance.get("/clients", { ...caseRequestConfig(organizationId), params: { status: "ACTIVE", limit: 100 } }),
      axiosInstance.get(`/organizations/${encodeURIComponent(organizationId)}/members`),
    ]).then(([clients, members]) => {
      if (active) setOptions({ clients: clients.data.data || [], members: (members.data.data || []).filter((member) => member.status === "active") });
    }).catch(() => { if (active) setOptions({ clients: [], members: [] }); });
    return () => { active = false; };
  }, [organizationId]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      const params = { search: search.trim() || undefined, ...filters, limit, offset };
      Object.keys(params).forEach((key) => { if (params[key] === "" || params[key] === "ALL") delete params[key]; });
      axiosInstance.get("/cases", { ...caseRequestConfig(organizationId), params })
        .then(({ data }) => { if (active) setResult({ key: queryKey, cases: data.data || [], pagination: data.pagination, error: "" }); })
        .catch((error) => { if (active) setResult({ key: queryKey, cases: [], pagination: null, error: error.response?.data?.message || "Could not load cases." }); });
    }, 160);
    return () => { active = false; window.clearTimeout(timer); };
  }, [organizationId, queryKey, filters, offset, search]);

  const createUrl = workspaceUrl(organizationId, "/new");
  return <section>
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">Matter tracking · {organization?.name}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Cases</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Manage tax matters, responsibility and case progress across your firm.</p></div><Link to={createUrl} className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-700"><span aria-hidden="true">＋</span> Create case</Link></div>
    <div className="mt-7 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <label className="relative md:col-span-2"><span className="sr-only">Search cases</span><span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true">⌕</span><input value={search} onChange={(e) => { setSearch(e.target.value); setOffset(0); }} placeholder="Search case number, title or client" className={`${inputClass} w-full pl-10`} /></label>
        <label><span className="sr-only">Filter by client</span><select value={filters.client_id} onChange={(e) => setFilter("client_id", e.target.value)} className={`${inputClass} w-full`}><option value="">All clients</option>{options.clients.map((client) => <option key={client.id} value={client.id}>{client.client_name}</option>)}</select></label>
        <label><span className="sr-only">Filter by assigned employee</span><select value={filters.assigned_to_user_id} onChange={(e) => setFilter("assigned_to_user_id", e.target.value)} className={`${inputClass} w-full`}><option value="">All assignees</option>{options.members.map((member) => <option key={member.id} value={member.id}>{[member.first_name, member.last_name].filter(Boolean).join(" ") || member.email}</option>)}</select></label>
        <label><span className="sr-only">Filter by case type</span><input list="case-types" value={filters.case_type} onChange={(e) => setFilter("case_type", e.target.value)} placeholder="Case type" className={`${inputClass} w-full`} /><datalist id="case-types"><option value="Income Tax"/><option value="GST"/><option value="Corporate Tax"/></datalist></label>
        <label><span className="sr-only">Filter by stage</span><input list="case-stages" value={filters.stage} onChange={(e) => setFilter("stage", e.target.value)} placeholder="Current stage" className={`${inputClass} w-full`} /><datalist id="case-stages"><option value="Assessment"/><option value="Appeal"/><option value="Tribunal"/><option value="Closed"/></datalist></label>
        <label><span className="sr-only">Filter by status</span><select value={filters.status} onChange={(e) => setFilter("status", e.target.value)} className={`${inputClass} w-full`}><option value="ALL">All statuses</option><option value="ACTIVE">Active</option><option value="ON_HOLD">On hold</option><option value="CLOSED">Closed</option><option value="ARCHIVED">Archived</option></select></label>
      </div>
      <div className="mt-5 flex items-center justify-between border-b border-slate-100 pb-3 text-sm"><p className="font-medium text-slate-700">Case register</p><p className="text-xs text-slate-400">{result.pagination ? `${result.pagination.total} records` : ""}</p></div>
      {result.error && !loading && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{result.error}</p>}
      <div className="mt-4 overflow-x-auto">{loading ? <div role="status" className="flex min-h-52 items-center justify-center gap-3 text-sm text-slate-500"><span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600"/>Loading cases…</div> : result.cases.length === 0 ? <div className="flex min-h-60 flex-col items-center justify-center text-center"><span className="text-4xl text-indigo-300" aria-hidden="true">▤</span><h2 className="mt-3 font-semibold text-slate-900">{search || Object.values(filters).some(Boolean) ? "No cases match these filters" : "No cases yet"}</h2><p className="mt-1 text-sm text-slate-500">{search || Object.values(filters).some(Boolean) ? "Try changing your search or filters." : "Create a case and associate it with one of your clients."}</p>{!search && !Object.values(filters).some(Boolean) && <Link to={createUrl} className="mt-4 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white">Create case</Link>}</div> : <table className="w-full min-w-[1050px] text-left text-sm"><thead><tr className="border-y border-slate-100 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-400"><th className="px-4 py-3">Case</th><th className="px-4 py-3">Client</th><th className="px-4 py-3">Type · AY</th><th className="px-4 py-3">Stage</th><th className="px-4 py-3">Assigned to</th><th className="px-4 py-3">Next hearing</th><th className="px-4 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{result.cases.map((item) => <tr key={item.id} className="hover:bg-slate-50/70"><td className="px-4 py-4"><Link to={workspaceUrl(organizationId, `/${item.id}`)} className="font-semibold text-slate-900 hover:text-indigo-700">{item.case_number}</Link><p className="mt-1 max-w-64 truncate text-xs text-slate-500">{item.case_title} · {item.case_id}</p></td><td className="px-4 py-4 font-medium text-slate-700">{item.client_name}</td><td className="px-4 py-4 text-slate-600">{item.case_type}<span className="block text-xs text-slate-400">AY {item.assessment_year}</span></td><td className="px-4 py-4 text-slate-600">{item.current_stage}</td><td className="px-4 py-4 text-slate-600">{item.assigned_employee}</td><td className="px-4 py-4 text-slate-500">{formatCaseDate(item.next_hearing_date)}</td><td className="px-4 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${badgeClass[item.status] || badgeClass.ARCHIVED}`}>{formatCaseStatus(item.status)}</span></td></tr>)}</tbody></table>}</div>
      {result.pagination && result.pagination.total > limit && !loading && <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-sm"><span className="text-slate-500">Showing {offset + 1}–{Math.min(offset + result.cases.length, result.pagination.total)} of {result.pagination.total}</span><div className="flex gap-2"><button disabled={!offset} onClick={() => setOffset(Math.max(0, offset - limit))} className="rounded-lg border border-slate-200 px-3 py-2 text-slate-600 disabled:opacity-40">Previous</button><button disabled={!result.pagination.hasMore} onClick={() => setOffset(offset + limit)} className="rounded-lg border border-slate-200 px-3 py-2 text-slate-600 disabled:opacity-40">Next</button></div></div>}
    </div>
  </section>;
}
