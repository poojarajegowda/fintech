import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import axiosInstance from "../api/axiosInstance.js";
import { caseRequestConfig } from "../utils/caseManagement.js";

const inputClass = "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";

export default function CaseStageSettings() {
  const { organization, organizationId, workspaceUrl } = useOutletContext();
  const canConfigure = ["owner", "admin"].includes(organization?.role);
  const [stages, setStages] = useState([]);
  const [form, setForm] = useState({ case_type: "Income Tax", stage_name: "", stage_order: "0" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const { data } = await axiosInstance.get("/case-stages", { ...caseRequestConfig(organizationId), params: { include_inactive: "true" } });
    setStages(data.data || []);
  };
  useEffect(() => { let active = true; axiosInstance.get("/case-stages", { ...caseRequestConfig(organizationId), params: { include_inactive: "true" } }).then(({ data }) => { if (active) setStages(data.data || []); }).catch((requestError) => { if (active) setError(requestError.response?.data?.message || "Could not load configured stages."); }); return () => { active = false; }; }, [organizationId]);

  const createStage = async (event) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      await axiosInstance.post("/case-stages", { ...form, stage_order: Number(form.stage_order) }, caseRequestConfig(organizationId));
      await load(); setForm((current) => ({ ...current, stage_name: "", stage_order: String(Number(current.stage_order) + 1) })); setNotice("Stage added to this organization’s workflow.");
    } catch (requestError) { setError(requestError.response?.data?.message || "Could not create this stage."); }
    finally { setBusy(false); }
  };
  const saveStage = async (stage, event) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    const data = new FormData(event.currentTarget);
    try {
      await axiosInstance.put(`/case-stages/${stage.id}`, { stage_name: data.get("stage_name"), stage_order: Number(data.get("stage_order")) }, caseRequestConfig(organizationId));
      await load(); setNotice("Stage configuration saved.");
    } catch (requestError) { setError(requestError.response?.data?.message || "Could not update this stage."); }
    finally { setBusy(false); }
  };
  const deactivate = async (stage) => {
    setBusy(true); setError(""); setNotice("");
    try { await axiosInstance.patch(`/case-stages/${stage.id}/deactivate`, {}, caseRequestConfig(organizationId)); await load(); setNotice("Stage deactivated. Its history is preserved."); }
    catch (requestError) { setError(requestError.response?.data?.message || "Could not deactivate this stage."); }
    finally { setBusy(false); }
  };

  return <section className="mx-auto max-w-5xl">
    <Link to={workspaceUrl(organizationId)} className="text-sm font-medium text-slate-500 hover:text-indigo-700">← Back to cases</Link>
    <div className="mt-4"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">{organization?.name}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Case stage workflows</h1><p className="mt-2 text-sm leading-6 text-slate-500">Set the stage names and order your firm uses for each case type. These are workflow labels, not prescribed legal steps.</p></div>
    {error && <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}{notice && <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700">{notice}</p>}
    {!canConfigure ? <article className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">Only organization owners and admins can configure stage workflows.</article> : <>
      <form onSubmit={createStage} className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="font-semibold text-slate-900">Add a stage</h2><div className="mt-4 grid gap-4 sm:grid-cols-[1fr_1fr_10rem_auto] sm:items-end"><label className="text-sm font-medium text-slate-700">Case type<input required maxLength="100" value={form.case_type} onChange={(event) => setForm({ ...form, case_type: event.target.value })} className={inputClass} placeholder="e.g. Income Tax" /></label><label className="text-sm font-medium text-slate-700">Stage name<input required maxLength="100" value={form.stage_name} onChange={(event) => setForm({ ...form, stage_name: event.target.value })} className={inputClass} placeholder="e.g. Notice received" /></label><label className="text-sm font-medium text-slate-700">Display order<input required type="number" min="0" value={form.stage_order} onChange={(event) => setForm({ ...form, stage_order: event.target.value })} className={inputClass} /></label><button disabled={busy} className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">Add stage</button></div></form>
      <div className="mt-6 space-y-4">{stages.length ? stages.map((stage) => <form key={stage.id} onSubmit={(event) => saveStage(stage, event)} className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-end"><div className="min-w-32 flex-1"><p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{stage.case_type}{!stage.is_active && " · Inactive"}</p><label className="text-sm font-medium text-slate-700">Stage name<input name="stage_name" defaultValue={stage.stage_name} required maxLength="100" className={inputClass} /></label></div><label className="text-sm font-medium text-slate-700">Order<input name="stage_order" type="number" min="0" defaultValue={stage.stage_order} required className={`${inputClass} w-28`} /></label><button disabled={busy || !stage.is_active} className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Save</button>{stage.is_active && <button type="button" disabled={busy} onClick={() => deactivate(stage)} className="rounded-xl border border-rose-200 px-4 py-3 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">Deactivate</button>}</form>) : <article className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">No stages configured yet. Add the first stage for a case type above.</article>}</div>
    </>}
  </section>;
}
