import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useOutletContext, useParams } from "react-router-dom";
import axiosInstance from "../api/axiosInstance.js";
import SearchableSelect from "../components/SearchableSelect.jsx";
import { caseRequestConfig } from "../utils/caseManagement.js";
import { formatHearingDate, formatHearingTime, hearingStatusLabel, isOverdueHearing, toOrgDateTimeInput, fromOrgDateTimeInput } from "../utils/hearingManagement.js";

const box = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6";
const input = "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";
const label = "block text-sm font-medium text-slate-700";
const pretty = (value) => value ? value.split("_").map((part) => `${part[0]}${part.slice(1).toLowerCase()}`).join(" ") : "—";
const peopleName = (record) => [record?.first_name, record?.last_name].filter(Boolean).join(" ") || "Team member";
const historyObject = (value) => {
  if (!value) return {};
  if (typeof value === "object") return value;
  try { return JSON.parse(value); } catch { return {}; }
};

export default function HearingDetails() {
  const { organization, organizationId, workspaceUrl } = useOutletContext();
  const { hearingId } = useParams();
  const location = useLocation();
  const [hearing, setHearing] = useState(null);
  const [history, setHistory] = useState([]);
  const [members, setMembers] = useState([]);
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState(location.state?.notice || "");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);
  const [outcomeOpen, setOutcomeOpen] = useState(false);
  const [form, setForm] = useState({ title: "", hearing_datetime: "", authority: "", hearing_mode: "OFFLINE", location: "", meeting_link: "", assigned_to: "", reminder_minutes: "", instructions: "" });
  const [reschedule, setReschedule] = useState({ date: "", reason: "" });
  const [outcome, setOutcome] = useState({ outcome: "", remarks: "", additional_information: "", required_documents: "", submission_deadline: "", next_hearing_datetime: "", next_hearing_title: "" });
  const [transitionReason, setTransitionReason] = useState("");

  const requestConfig = useCallback(() => ({ ...caseRequestConfig(organizationId), params: { organization: String(organizationId) } }), [organizationId]);
  const load = useCallback(async () => {
    const [hearingResponse, historyResponse, memberResponse] = await Promise.all([
      axiosInstance.get(`/hearings/${encodeURIComponent(hearingId)}`, requestConfig()),
      axiosInstance.get(`/hearings/${encodeURIComponent(hearingId)}/history`, requestConfig()),
      axiosInstance.get(`/organizations/${encodeURIComponent(organizationId)}/members`),
    ]);
    const current = hearingResponse.data.data;
    setHearing(current); setHistory(historyResponse.data.data || []); setTimezone(hearingResponse.data.timezone || "Asia/Kolkata");
    setMembers((memberResponse.data.data || []).filter(member => member.status === "active" && (organization.role !== "member" || member.id === memberResponse.data.currentUserId)));
    setForm({ title: current.title || "", hearing_datetime: toOrgDateTimeInput(current.hearing_datetime, hearingResponse.data.timezone), authority: current.authority || "", hearing_mode: current.hearing_mode || "OFFLINE", location: current.location || "", meeting_link: current.meeting_link || "", assigned_to: String(current.assigned_to), reminder_minutes: current.reminder_minutes == null ? "" : String(current.reminder_minutes), instructions: current.instructions || "" });
  }, [hearingId, organizationId, requestConfig, organization.role]);

  useEffect(() => { let active = true; Promise.resolve().then(() => load()).catch((requestError) => { if (active) setError(requestError.response?.data?.message || "Could not load this hearing."); }); return () => { active = false; }; }, [load]);

  const submitEdit = async (event) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      await axiosInstance.put(`/hearings/${encodeURIComponent(hearingId)}`, { ...form, assigned_to: Number(form.assigned_to), reminder_minutes: form.reminder_minutes || null, remarks: "Hearing details updated." }, requestConfig());
      await load(); setEditing(false); setNotice("Hearing details updated.");
    } catch (requestError) { setError(requestError.response?.data?.message || "Could not update the hearing."); }
    finally { setBusy(false); }
  };

  const submitReschedule = async (event) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      await axiosInstance.patch(`/hearings/${encodeURIComponent(hearingId)}/reschedule`, { hearing_datetime: fromOrgDateTimeInput(reschedule.date, timezone), reason: reschedule.reason }, requestConfig());
      await load(); setRescheduling(false); setNotice("Hearing rescheduled. The previous date is recorded in history.");
    } catch (requestError) { setError(requestError.response?.data?.message || "Could not reschedule the hearing."); }
    finally { setBusy(false); }
  };

  const submitOutcome = async (event) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const payload = { ...outcome, submission_deadline: outcome.submission_deadline ? fromOrgDateTimeInput(outcome.submission_deadline, timezone) : "", next_hearing_datetime: outcome.next_hearing_datetime ? fromOrgDateTimeInput(outcome.next_hearing_datetime, timezone) : "" };
      const { data } = await axiosInstance.patch(`/hearings/${encodeURIComponent(hearingId)}/complete`, payload, requestConfig());
      await load(); setOutcomeOpen(false); setNotice(data.next_hearing ? "Outcome recorded and follow-up hearing scheduled." : "Hearing outcome recorded.");
    } catch (requestError) { setError(requestError.response?.data?.message || "Could not record the hearing outcome."); }
    finally { setBusy(false); }
  };

  const transition = async (action) => {
    setBusy(true); setError("");
    try {
      const payload = { reason: transitionReason, remarks: transitionReason };
      if (action === "adjourn") payload.next_hearing_datetime = "";
      await axiosInstance.patch(`/hearings/${encodeURIComponent(hearingId)}/${action}`, payload, requestConfig());
      await load(); setTransitionReason(""); setNotice(`Hearing marked ${action === "cancel" ? "cancelled" : "adjourned"}.`);
    } catch (requestError) { setError(requestError.response?.data?.message || "Could not update hearing status."); }
    finally { setBusy(false); }
  };

  if (!hearing && !error) return <div role="status" className={`${box} text-center text-sm text-slate-500`}>Loading hearing…</div>;
  if (!hearing) return <section className={box}><p role="alert" className="text-sm text-rose-700">{error}</p><Link to={workspaceUrl(organizationId, "/hearings")} className="mt-4 inline-flex text-sm font-semibold text-indigo-700">Back to hearings</Link></section>;
  const overdue = isOverdueHearing(hearing);
  const canChange = hearing.can_manage && ["SCHEDULED", "ADJOURNED"].includes(hearing.status);
  const updateField = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const followUpInput = <div className="grid gap-4 sm:grid-cols-2"><label className={label}>Next hearing date/time<input type="datetime-local" value={outcome.next_hearing_datetime} onChange={(event) => setOutcome((current) => ({ ...current, next_hearing_datetime: event.target.value }))} className={input} /><span className="mt-1 block text-xs text-slate-400">Optional · interpreted in {timezone}.</span></label><label className={label}>Follow-up title<input maxLength="200" value={outcome.next_hearing_title} onChange={(event) => setOutcome((current) => ({ ...current, next_hearing_title: event.target.value }))} className={input} placeholder="Follow-up hearing" /></label></div>;

  return <section className="mx-auto max-w-5xl">
    <Link to={workspaceUrl(organizationId, "/hearings")} className="text-sm font-medium text-slate-500 hover:text-indigo-700">← Back to hearings</Link>
    {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}{notice && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700">{notice}</p>}
    <header className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-indigo-600">{hearing.case_number} · {hearing.client_name}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">{hearing.title}</h1><p className="mt-2 text-sm text-slate-500">{hearing.case_title} · {hearing.authority || "Authority not set"}</p></div><span className={`w-fit rounded-full px-3 py-1.5 text-xs font-semibold ${overdue ? "bg-rose-50 text-rose-700" : hearing.status === "COMPLETED" ? "bg-emerald-50 text-emerald-700" : hearing.status === "SCHEDULED" ? "bg-indigo-50 text-indigo-700" : "bg-slate-100 text-slate-600"}`}>{hearingStatusLabel(hearing.status, overdue)}</span></header>
    <div className="mt-6 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
      <div className="space-y-5">
        <article className={box}><div className="flex items-center justify-between"><h2 className="text-base font-semibold text-slate-900">Hearing details</h2>{canChange && <button onClick={() => setEditing((value) => !value)} className="text-sm font-semibold text-indigo-700">{editing ? "Close edit" : "Edit details"}</button>}</div>
          {editing ? <form onSubmit={submitEdit} className="mt-5 grid gap-4 sm:grid-cols-2"><label className={label}>Title<input required maxLength="200" value={form.title} onChange={(event) => updateField("title", event.target.value)} className={input} /></label><label className={label}>Authority / Forum<input value={form.authority} onChange={(event) => updateField("authority", event.target.value)} className={input} /></label><label className={label}>Mode<select value={form.hearing_mode} onChange={(event) => updateField("hearing_mode", event.target.value)} className={input}><option value="OFFLINE">Offline</option><option value="ONLINE">Online</option></select></label>{form.hearing_mode === "ONLINE" ? <label className={label}>Meeting link<input type="url" value={form.meeting_link} onChange={(event) => updateField("meeting_link", event.target.value)} className={input} /></label> : <label className={label}>Location<input value={form.location} onChange={(event) => updateField("location", event.target.value)} className={input} /></label>}<div className={label}>Assigned employee<SearchableSelect label="assigned employee" value={form.assigned_to} options={members.map((member) => ({ value: String(member.id), label: `${peopleName(member)} · ${member.email}` }))} onChange={(value) => updateField("assigned_to", value)} placeholder="Select employee" /></div><label className={label}>Reminder<select value={form.reminder_minutes} onChange={(event) => updateField("reminder_minutes", event.target.value)} className={input}><option value="">No reminder</option><option value="10080">7 days before</option><option value="1440">1 day before</option><option value="60">1 hour before</option></select></label><label className={`${label} sm:col-span-2`}>Instructions<textarea rows="3" value={form.instructions} onChange={(event) => updateField("instructions", event.target.value)} className={input} /></label><div className="flex justify-end gap-2 sm:col-span-2"><button type="button" onClick={() => setEditing(false)} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600">Cancel</button><button disabled={busy} className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : "Save changes"}</button></div></form> : <div className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-2"><div><p className="text-xs uppercase tracking-wide text-slate-400">Scheduled</p><p className="mt-1 text-sm font-semibold text-slate-800">{formatHearingDate(hearing.hearing_datetime, timezone)} · {formatHearingTime(hearing.hearing_datetime, timezone)}</p></div><div><p className="text-xs uppercase tracking-wide text-slate-400">Assigned employee</p><p className="mt-1 text-sm font-semibold text-slate-800">{hearing.assigned_first_name} {hearing.assigned_last_name}</p><p className="text-xs text-slate-500">{hearing.assigned_email}</p></div><div><p className="text-xs uppercase tracking-wide text-slate-400">Mode &amp; location</p><p className="mt-1 text-sm text-slate-700">{pretty(hearing.hearing_mode)} · {hearing.hearing_mode === "ONLINE" ? (hearing.meeting_link || "Link not provided") : (hearing.location || "Location not provided")}</p></div><div><p className="text-xs uppercase tracking-wide text-slate-400">Preparation instructions</p><p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{hearing.instructions || "No instructions provided."}</p></div></div>}
        </article>
        {hearing.status === "COMPLETED" && <article className={box}><h2 className="text-base font-semibold">Outcome</h2><p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{hearing.outcome || "No outcome recorded."}</p>{hearing.remarks && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-600">{hearing.remarks}</p>}{hearing.additional_information && <div className="mt-4"><p className="text-xs uppercase tracking-wide text-slate-400">Additional information requested</p><p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{hearing.additional_information}</p></div>}{hearing.required_documents && <div className="mt-4"><p className="text-xs uppercase tracking-wide text-slate-400">Required documents</p><p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{hearing.required_documents}</p></div>}{hearing.submission_deadline && <p className="mt-4 text-sm text-slate-700"><strong>Submission deadline:</strong> {formatHearingDate(hearing.submission_deadline, timezone)} · {formatHearingTime(hearing.submission_deadline, timezone)}</p>}</article>}
        <article className={box}><div className="flex items-center justify-between"><h2 className="text-base font-semibold text-slate-900">Hearing history</h2><span className="text-xs text-slate-400">{history.length} updates</span></div>{history.length ? <ol className="mt-5 space-y-5">{history.map((entry) => { const previous = historyObject(entry.old_values); const next = historyObject(entry.new_values); return <li key={entry.id} className="flex gap-3 border-l-2 border-indigo-100 pl-4"><span className="-ml-[21px] mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-indigo-500 ring-4 ring-white"/><div><p className="text-sm font-semibold text-slate-800">{pretty(entry.action)}</p><p className="mt-1 text-xs text-slate-500">{peopleName({ first_name: entry.first_name, last_name: entry.last_name })} · {formatHearingDate(entry.changed_at, timezone)} {formatHearingTime(entry.changed_at, timezone)}</p>{previous.hearing_datetime && next.hearing_datetime && <p className="mt-2 text-sm text-slate-700">{formatHearingDate(previous.hearing_datetime, timezone)} · {formatHearingTime(previous.hearing_datetime, timezone)} <span className="px-1 text-slate-400">→</span> {formatHearingDate(next.hearing_datetime, timezone)} · {formatHearingTime(next.hearing_datetime, timezone)}</p>}{previous.status && next.status && <p className="mt-2 text-sm text-slate-700">{pretty(previous.status)} → {pretty(next.status)}</p>}{entry.remarks && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{entry.remarks}</p>}</div></li>; })}</ol> : <p className="mt-4 text-sm text-slate-500">No updates recorded.</p>}</article>
      </div>
      <aside className="space-y-5">
        <article className={box}><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Case</p><Link to={workspaceUrl(organizationId, `/${hearing.case_id}`)} className="mt-2 block text-lg font-semibold text-indigo-700 hover:text-indigo-900">{hearing.case_number}</Link><p className="mt-1 text-sm text-slate-600">{hearing.client_name} · {hearing.case_title}</p><p className="mt-4 border-t border-slate-100 pt-4 text-xs text-slate-500">All dates and times use {timezone}.</p></article>
        {canChange && <article className={box}><h2 className="text-base font-semibold text-slate-900">Update hearing</h2><div className="mt-4 grid gap-2"><button onClick={() => { setReschedule((current) => ({ ...current, date: toOrgDateTimeInput(hearing.hearing_datetime, timezone) })); setRescheduling((value) => !value); }} className="rounded-xl border border-slate-200 px-4 py-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50">Reschedule hearing</button><button onClick={() => setOutcomeOpen((value) => !value)} className="rounded-xl bg-indigo-600 px-4 py-3 text-left text-sm font-semibold text-white hover:bg-indigo-700">Record outcome</button></div>
          {rescheduling && <form onSubmit={submitReschedule} className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4"><label className={label}>Revised date and time<input required type="datetime-local" value={reschedule.date} onChange={(event) => setReschedule((current) => ({ ...current, date: event.target.value }))} className={input} /></label><label className={label}>Reason for rescheduling<textarea required rows="3" value={reschedule.reason} onChange={(event) => setReschedule((current) => ({ ...current, reason: event.target.value }))} className={input} placeholder="Why was the hearing changed?" /></label><button disabled={busy} className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white">{busy ? "Saving…" : "Confirm reschedule"}</button></form>}
          {outcomeOpen && <form onSubmit={submitOutcome} className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4"><label className={label}>Hearing outcome <span className="text-rose-500">*</span><textarea required rows="3" value={outcome.outcome} onChange={(event) => setOutcome((current) => ({ ...current, outcome: event.target.value }))} className={input} placeholder="What happened at the hearing?" /></label><label className={label}>Remarks<textarea rows="2" value={outcome.remarks} onChange={(event) => setOutcome((current) => ({ ...current, remarks: event.target.value }))} className={input} /></label><label className={label}>Additional information requested<textarea rows="2" value={outcome.additional_information} onChange={(event) => setOutcome((current) => ({ ...current, additional_information: event.target.value }))} className={input} /></label><label className={label}>Required documents<textarea rows="2" value={outcome.required_documents} onChange={(event) => setOutcome((current) => ({ ...current, required_documents: event.target.value }))} className={input} /></label><label className={label}>Submission deadline<input type="datetime-local" value={outcome.submission_deadline} onChange={(event) => setOutcome((current) => ({ ...current, submission_deadline: event.target.value }))} className={input} /></label>{followUpInput}<button disabled={busy} className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white">{busy ? "Saving…" : "Save outcome"}</button></form>}
          <div className="mt-5 border-t border-slate-100 pt-4"><label className={label}>Reason for adjournment / cancellation<textarea rows="2" value={transitionReason} onChange={(event) => setTransitionReason(event.target.value)} className={input} placeholder="Required before updating status" /></label><div className="mt-3 flex gap-2"><button disabled={busy || !transitionReason.trim()} onClick={() => transition("adjourn")} className="flex-1 rounded-lg border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-700 disabled:opacity-50">Mark adjourned</button><button disabled={busy || !transitionReason.trim()} onClick={() => transition("cancel")} className="flex-1 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 disabled:opacity-50">Cancel hearing</button></div></div>
        </article>}
      </aside>
    </div>
  </section>;
}
