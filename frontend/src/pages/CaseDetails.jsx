import { useEffect, useState } from "react";
import { Link, useLocation, useOutletContext, useParams } from "react-router-dom";
import axiosInstance from "../api/axiosInstance.js";
import SearchableSelect from "../components/SearchableSelect.jsx";
import { caseRequestConfig, formatCaseDate, formatCaseStatus } from "../utils/caseManagement.js";
import { formatHearingDate, formatHearingTime, hearingStatusLabel, isOverdueHearing } from "../utils/hearingManagement.js";
import { BillingPanel } from "./InvoiceWorkspace.jsx";
import { CaseQuotations } from "./QuotationWorkspace.jsx";

const box = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6";
const tabs = ["Overview", "Case History", "Hearings", "Tasks", "Documents", "Quotations", "Invoices", "Team", "Activity"];
const tabDescription = {
  Documents: "Documents linked to this case will appear here.",
};
const statusClass = { ACTIVE: "bg-emerald-50 text-emerald-700", ON_HOLD: "bg-amber-50 text-amber-700", CLOSED: "bg-slate-100 text-slate-600", ARCHIVED: "bg-slate-100 text-slate-500" };
const roleOptions = [{ value: "SUPPORTING", label: "Supporting" }, { value: "PRIMARY", label: "Primary" }];
const formatCaseDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
};

function StageUpdateDialog({ stages, value, onChange, remarks, onRemarksChange, busy, onClose, onSubmit }) {
  return <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/45 p-4" role="presentation">
    <form onSubmit={onSubmit} role="dialog" aria-modal="true" aria-labelledby="stage-dialog-title" className="w-full max-w-lg rounded-xl bg-white p-6 shadow-2xl">
      <div className="flex items-start justify-between"><div><h2 id="stage-dialog-title" className="text-lg font-semibold text-slate-900">Update case stage</h2><p className="mt-1 text-sm text-slate-500">Choose the next stage and explain the change.</p></div><button type="button" onClick={onClose} aria-label="Close" className="rounded-lg px-2 py-1 text-xl leading-none text-slate-400 hover:bg-slate-100">×</button></div>
      <label className="mt-6 block text-sm font-semibold text-slate-700">Next stage <span className="text-rose-500">*</span><select required value={value} onChange={(event) => onChange(event.target.value)} className="mt-2 w-full rounded-md border border-slate-300 bg-white px-3 py-3 text-sm font-normal text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"><option value="">Select the next stage</option>{stages.map((stage) => <option key={stage.id} value={stage.id}>{stage.stage_name}</option>)}</select></label>
      <label className="mt-5 block text-sm font-semibold text-slate-700">Reason for stage change <span className="text-rose-500">*</span><textarea required value={remarks} onChange={(event) => onRemarksChange(event.target.value)} maxLength="2000" rows="4" className="mt-2 w-full resize-y rounded-md border border-slate-300 px-3 py-3 text-sm font-normal text-slate-800 outline-none placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20" placeholder="Enter a clear reason for this stage change…" /></label>
      <p className="mt-2 text-xs text-slate-400">The current date and time and your account will be recorded automatically.</p>
      <div className="mt-6 flex justify-end gap-2"><button type="button" onClick={onClose} className="rounded-md border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancel</button><button disabled={busy || !value || !remarks.trim()} className="rounded-md bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50">{busy ? "Saving…" : "Confirm stage change"}</button></div>
    </form>
  </div>;
}

function StageOverview({ item, stages, currentIndex, history, onUpdate, onStatusChange, canUpdate }) {
  const count = stages.length;
  const completedEvent = (stageId) => history.find((event) => Number(event.new_stage_id) === Number(stageId));
  return <div className="mt-5 space-y-5">
    <article className={box}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600">Case stage</p><h2 className="mt-1 text-xl font-semibold text-slate-950">{item.current_stage || "No stage assigned"}</h2><div className="mt-3 flex flex-wrap items-end gap-4"><label className="block text-xs font-semibold text-slate-600">Case status<select aria-label="Case status" value={item.status} disabled={!canUpdate} onChange={(event) => onStatusChange(event.target.value)} className="mt-1.5 block min-w-40 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:bg-slate-50"><option value={item.status}>{formatCaseStatus(item.status)}</option>{(item.status === "ARCHIVED" ? ["ACTIVE"] : ["ACTIVE", "ON_HOLD", "CLOSED", "ARCHIVED"]).filter((status) => status !== item.status).map((status) => <option key={status} value={status}>{formatCaseStatus(status)}</option>)}</select></label><span className="pb-2 text-xs text-slate-500">{currentIndex >= 0 ? `Stage ${currentIndex + 1} of ${count}` : "Stage not configured"}</span></div></div>{canUpdate && <button type="button" disabled={!stages.some((stage) => Number(stage.id) !== Number(item.current_stage_id))} onClick={onUpdate} className="rounded-md bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50">Update stage</button>}</div>
      <div className="mt-7 flex items-start">{stages.map((stage, index) => { const complete = index < currentIndex; const current = index === currentIndex; return <div key={stage.id} className="relative flex min-w-0 flex-1 flex-col items-center text-center"><div className="flex w-full items-center"><span className={`z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${complete ? "border-emerald-600 bg-emerald-600 text-white" : current ? "border-indigo-700 bg-indigo-700 text-white" : "border-slate-300 bg-white text-slate-400"}`}>{complete ? "✓" : index + 1}</span>{index < count - 1 && <span className={`h-0.5 w-full ${index < currentIndex ? "bg-emerald-500" : "bg-slate-200"}`} />}</div><p className={`mt-2 w-full px-1 text-[11px] leading-4 ${current ? "font-semibold text-indigo-800" : complete ? "font-medium text-slate-600" : "text-slate-400"}`}>{stage.stage_name}</p></div>; })}</div>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{stages.map((stage, index) => { const complete = index < currentIndex; const current = index === currentIndex; const event = completedEvent(stage.id); return <article key={stage.id} className={`rounded-lg border p-4 ${current ? "border-indigo-300 bg-indigo-50/60 ring-1 ring-indigo-100" : complete ? "border-emerald-200 bg-emerald-50/40" : "border-slate-200 bg-white"}`}><div className="flex items-start gap-3"><span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${complete ? "bg-emerald-600 text-white" : current ? "bg-indigo-700 text-white" : "bg-slate-100 text-slate-400"}`}>{complete ? "✓" : current ? "●" : index + 1}</span><div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{complete ? "Completed" : current ? "Current stage" : "Upcoming"}</p><h3 className="mt-1 text-sm font-semibold text-slate-900">{stage.stage_name}</h3><p className="mt-1 text-xs text-slate-500">{complete ? `Updated ${formatCaseDateTime(event?.changed_at)}` : current ? "Work is in progress at this stage." : "This stage follows the configured workflow order."}</p>{current && <p className="mt-1 text-xs text-slate-500">Last updated by {event?.changed_by_name || "—"}</p>}</div></div>{complete && <button type="button" onClick={() => onUpdate("history")} className="mt-3 pl-10 text-xs font-semibold text-indigo-700 hover:text-indigo-900">View timeline →</button>}</article>; })}</div>
      <div className="mt-5 border-t border-slate-100 pt-4 text-xs text-slate-500">Last stage update: {formatCaseDateTime(history[0]?.changed_at || item.updated_at)} <span className="mx-1 text-slate-300">·</span> {history[0]?.changed_by_name || "—"}</div>
    </article>
  </div>;
}

function CaseTimeline({ item, events, stages, statusClass: statusStyles }) {
  const currentIndex = stages.findIndex((stage) => Number(stage.id) === Number(item.current_stage_id));
  return <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(15rem,0.8fr)_minmax(0,1.4fr)]">
    <aside className="space-y-4"><article className={box}><p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">Case snapshot</p><h2 className="mt-2 text-lg font-semibold text-slate-900">{item.case_title}</h2><p className="mt-1 text-sm text-slate-500">{item.case_number}</p><div className="mt-5 border-t border-slate-100 pt-4"><p className="text-xs uppercase tracking-wide text-slate-400">Client</p><p className="mt-1 text-sm font-medium text-slate-800">{item.client?.name || item.client_name}</p></div><div className="mt-4"><p className="text-xs uppercase tracking-wide text-slate-400">Current stage</p><p className="mt-1 text-sm font-medium text-slate-800">{item.current_stage}</p></div><div className="mt-4 flex items-center gap-2"><p className="text-xs uppercase tracking-wide text-slate-400">Status</p><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[item.status]}`}>{formatCaseStatus(item.status)}</span></div></article><article className={box}><div className="flex items-center justify-between"><div><p className="text-xs uppercase tracking-wide text-slate-400">Workflow progress</p><p className="mt-1 text-sm font-semibold text-slate-800">{currentIndex >= 0 ? `${currentIndex + 1} of ${stages.length} stages` : "Not configured"}</p></div><span className="text-lg font-semibold text-indigo-700">{currentIndex >= 0 && stages.length ? `${Math.round(((currentIndex + 1) / stages.length) * 100)}%` : "—"}</span></div><div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-indigo-600" style={{ width: `${currentIndex >= 0 && stages.length ? ((currentIndex + 1) / stages.length) * 100 : 0}%` }} /></div></article></aside>
    <article className={box}><div className="flex flex-col gap-1 border-b border-slate-100 pb-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600">Case history</p><h2 className="mt-1 text-xl font-semibold text-slate-950">Case timeline</h2></div><p className="text-xs text-slate-500">{events.length} recorded updates</p></div>{events.length ? <ol className="mt-5">{events.map((event, index) => { const stageEvent = event.timeline_type === "stage"; return <li key={`${event.timeline_type}-${event.id}`} className="relative flex gap-4 pb-7 last:pb-0"><div className="relative flex w-5 shrink-0 justify-center"><span className={`z-10 mt-0.5 flex h-5 w-5 items-center justify-center rounded-full text-[10px] text-white ${stageEvent ? "bg-indigo-600" : "bg-amber-500"}`}>{stageEvent ? "↗" : "•"}</span>{index < events.length - 1 && <span className="absolute bottom-0 top-5 w-px bg-slate-200" />}</div><div className="min-w-0 flex-1"><div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm font-semibold text-slate-900">{stageEvent ? (event.old_stage_name ? `${event.old_stage_name} → ${event.new_stage_name}` : `Case entered ${event.new_stage_name}`) : (event.old_status ? `${formatCaseStatus(event.old_status)} → ${formatCaseStatus(event.new_status)}` : `Case status set to ${formatCaseStatus(event.new_status)}`)}</p><time className="shrink-0 text-xs text-slate-500">{formatCaseDateTime(event.changed_at)}</time></div><p className="mt-1 text-xs font-medium text-slate-600">{stageEvent ? "Stage update" : "Status update"} · {event.changed_by_name}</p>{event.remarks && <p className="mt-3 whitespace-pre-wrap rounded-md bg-slate-50 p-3 text-sm leading-5 text-slate-600">{event.remarks}</p>}{event.supporting_document_reference && <p className="mt-2 break-all text-xs text-indigo-700">Supporting document: {event.supporting_document_reference}</p>}</div></li>; })}</ol> : <div className="py-12 text-center"><span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">◷</span><p className="mt-3 text-sm font-medium text-slate-700">No case updates yet</p><p className="mt-1 text-xs text-slate-500">Stage and status changes will appear here.</p></div>}</article>
  </div>;
}

export default function CaseDetails() {
  const { organizationId, workspaceUrl } = useOutletContext();
  const { caseId } = useParams();
  const location = useLocation();
  const [item, setItem] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [assignmentHistory, setAssignmentHistory] = useState([]);
  const [stageHistory, setStageHistory] = useState([]);
  const [statusHistory, setStatusHistory] = useState([]);
  const [hearings, setHearings] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [hearingTimezone, setHearingTimezone] = useState("Asia/Kolkata");
  const [stages, setStages] = useState([]);
  const [members, setMembers] = useState([]);
  const [newMemberId, setNewMemberId] = useState("");
  const [newMemberRole, setNewMemberRole] = useState("SUPPORTING");
  const [teamBusy, setTeamBusy] = useState(false);
  const [tab, setTab] = useState("Overview");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(location.state?.notice || "");
  const [stageDialog, setStageDialog] = useState(false);
  const [nextStageId, setNextStageId] = useState("");
  const [stageRemarks, setStageRemarks] = useState("");
  const [pendingStatus, setPendingStatus] = useState("");
  const [statusRemarks, setStatusRemarks] = useState("");

  const loadCase = async () => {
    try {
      const { data } = await axiosInstance.get(`/cases/${encodeURIComponent(caseId)}`, caseRequestConfig(organizationId));
      setItem(data.data);
    } catch (requestError) { setError(requestError.response?.data?.message || "Could not load this case."); }
  };
  useEffect(() => {
    let active = true;
    Promise.all([
      axiosInstance.get(`/cases/${encodeURIComponent(caseId)}`, caseRequestConfig(organizationId)),
      axiosInstance.get(`/cases/${encodeURIComponent(caseId)}/assignments`, caseRequestConfig(organizationId)),
      axiosInstance.get(`/cases/${encodeURIComponent(caseId)}/assignment-history`, caseRequestConfig(organizationId)),
      axiosInstance.get(`/organizations/${encodeURIComponent(organizationId)}/members`),
      axiosInstance.get(`/cases/${encodeURIComponent(caseId)}/stage-history`, caseRequestConfig(organizationId)),
      axiosInstance.get(`/cases/${encodeURIComponent(caseId)}/status-history`, caseRequestConfig(organizationId)),
      axiosInstance.get("/case-stages", caseRequestConfig(organizationId)),
      axiosInstance.get(`/cases/${encodeURIComponent(caseId)}/hearings`, caseRequestConfig(organizationId)),
      axiosInstance.get(`/cases/${encodeURIComponent(caseId)}/tasks`, caseRequestConfig(organizationId)),
    ]).then(([caseResponse, teamResponse, historyResponse, membersResponse, stageResponse, statusResponse, stagesResponse, hearingsResponse, tasksResponse]) => {
      if (!active) return;
      setItem(caseResponse.data.data);
      setAssignments(teamResponse.data.data || []);
      setAssignmentHistory(historyResponse.data.data || []);
      setMembers((membersResponse.data.data || []).filter((member) => member.status === "active"));
      setStageHistory(stageResponse.data.data || []);
      setStatusHistory(statusResponse.data.data || []);
      setStages((stagesResponse.data.data || []).filter((stage) => stage.case_type === caseResponse.data.data.case_type));
      setHearings(hearingsResponse.data.data || []);
      setHearingTimezone(hearingsResponse.data.timezone || "Asia/Kolkata");
      setTasks(tasksResponse.data.data || []);
      setNextStageId("");
    })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || "Could not load this case."); });
    return () => { active = false; };
  }, [caseId, organizationId]);

  const refreshTimeline = async (stageOverride = null) => {
    const [caseResponse, stageResponse, statusResponse] = await Promise.all([
      axiosInstance.get(`/cases/${encodeURIComponent(caseId)}`, caseRequestConfig(organizationId)),
      axiosInstance.get(`/cases/${encodeURIComponent(caseId)}/stage-history`, caseRequestConfig(organizationId)),
      axiosInstance.get(`/cases/${encodeURIComponent(caseId)}/status-history`, caseRequestConfig(organizationId)),
    ]);
    setItem({ ...caseResponse.data.data, ...stageOverride });
    setStageHistory(stageResponse.data.data || []);
    setStatusHistory(statusResponse.data.data || []);
  };

  const submitStageUpdate = async (event) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const { data } = await axiosInstance.patch(`/cases/${encodeURIComponent(caseId)}/stage`, {
        stage_id: Number(nextStageId), remarks: stageRemarks,
      }, caseRequestConfig(organizationId));
      const updatedStage = {
        current_stage_id: data.data.stage_id,
        current_stage: data.data.stage_name,
      };
      setItem((current) => ({ ...current, ...updatedStage }));
      await refreshTimeline(updatedStage); setStageDialog(false); setStageRemarks(""); setNextStageId("");
      setNotice("Case stage updated and recorded in its history.");
    } catch (requestError) { setError(requestError.response?.data?.message || "Could not update the case stage."); }
    finally { setBusy(false); }
  };

  const submitStatusUpdate = async (event) => {
    event.preventDefault(); if (!pendingStatus) return;
    setBusy(true); setError(""); setNotice("");
    const action = pendingStatus === "ARCHIVED" ? "/archive" : "/status";
    const payload = { status: pendingStatus, remarks: statusRemarks };
    try {
      await axiosInstance.patch(`/cases/${encodeURIComponent(caseId)}${action}`, payload, caseRequestConfig(organizationId));
      await refreshTimeline(); setPendingStatus(""); setStatusRemarks("");
      setNotice(`Case status updated to ${formatCaseStatus(pendingStatus)}.`);
    } catch (requestError) { setError(requestError.response?.data?.message || "Could not update case status."); }
    finally { setBusy(false); }
  };

  const refreshTeam = async () => {
    const [teamResponse, historyResponse] = await Promise.all([
      axiosInstance.get(`/cases/${encodeURIComponent(caseId)}/assignments`, caseRequestConfig(organizationId)),
      axiosInstance.get(`/cases/${encodeURIComponent(caseId)}/assignment-history`, caseRequestConfig(organizationId)),
    ]);
    setAssignments(teamResponse.data.data || []);
    setAssignmentHistory(historyResponse.data.data || []);
  };

  const changeRole = async (assignment, role) => {
    setTeamBusy(true); setError(""); setNotice("");
    try {
      await axiosInstance.put(`/cases/${encodeURIComponent(caseId)}/assignments/${encodeURIComponent(assignment.id)}`, { assignment_role: role }, caseRequestConfig(organizationId));
      await refreshTeam();
      await loadCase();
      setNotice(role === "PRIMARY" ? `${[assignment.first_name, assignment.last_name].filter(Boolean).join(" ") || assignment.email} is now the primary employee.` : "Case assignment role updated.");
    } catch (requestError) { setError(requestError.response?.data?.message || "Could not change this assignment."); }
    finally { setTeamBusy(false); }
  };

  const removeMember = async (assignment) => {
    setTeamBusy(true); setError(""); setNotice("");
    try {
      await axiosInstance.delete(`/cases/${encodeURIComponent(caseId)}/assignments/${encodeURIComponent(assignment.id)}`, caseRequestConfig(organizationId));
      await refreshTeam();
      await loadCase();
      setNotice("Employee removed from the case team.");
    } catch (requestError) { setError(requestError.response?.data?.message || "Could not remove this employee."); }
    finally { setTeamBusy(false); }
  };

  const addMember = async (event) => {
    event.preventDefault();
    if (!newMemberId) return;
    setTeamBusy(true); setError(""); setNotice("");
    try {
      await axiosInstance.post(`/cases/${encodeURIComponent(caseId)}/assignments`, {
        assignments: [{ user_id: Number(newMemberId), assignment_role: newMemberRole }],
      }, caseRequestConfig(organizationId));
      await refreshTeam();
      await loadCase();
      setNewMemberId("");
      setNotice("Employee assigned to the case.");
    } catch (requestError) { setError(requestError.response?.data?.message || "Could not assign this employee."); }
    finally { setTeamBusy(false); }
  };

  if (!item && !error) return <div role="status" className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500">Loading case…</div>;
  if (!item) return <section className={box}><p role="alert" className="text-sm text-rose-700">{error}</p><Link to={workspaceUrl(organizationId)} className="mt-4 inline-flex text-sm font-semibold text-indigo-700">Back to cases</Link></section>;
  const editUrl = workspaceUrl(organizationId, `/${item.id}/edit`);
  const accent = (name) => <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">{name}</p>;
  const value = (text) => <p className="mt-1.5 text-sm font-medium text-slate-800">{text || "—"}</p>;
  const activeStages = stages.filter((stage) => stage.is_active);
  const currentStageIndex = activeStages.findIndex((stage) => Number(stage.id) === Number(item.current_stage_id));
  const timelineEvents = [
    ...stageHistory.map((event) => ({ ...event, timeline_type: "stage" })),
    ...statusHistory.map((event) => ({ ...event, timeline_type: "status" })),
  ].sort((left, right) => new Date(left.changed_at) - new Date(right.changed_at) || Number(left.id) - Number(right.id));
  const canEditTeam = item.can_manage && item.status !== "ARCHIVED";
  const availableMembers = members.filter((member) => !assignments.some((assignment) => String(assignment.user_id) === String(member.id)));
  return <section>
    <Link to={workspaceUrl(organizationId)} className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-indigo-700"><span aria-hidden="true">←</span> All cases</Link>
    <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">{item.case_id} · {item.case_type}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">{item.case_title}</h1><p className="mt-2 text-sm text-slate-500">{item.case_number} <span className="mx-1 text-slate-300">·</span> {item.client?.name || item.client_name}</p></div><div className="flex flex-wrap gap-2">{item.can_manage && item.status !== "ARCHIVED" && <Link to={editUrl} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Edit case</Link>}{item.can_manage && item.status !== "ARCHIVED" && <button disabled={busy || !activeStages.length} onClick={() => { setNextStageId(""); setStageDialog(true); }} className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Update stage</button>}</div></div>
    {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}{notice && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700">{notice}</p>}
    {stageDialog && <StageUpdateDialog stages={activeStages.filter((stage) => Number(stage.id) !== Number(item.current_stage_id))} value={nextStageId} onChange={setNextStageId} remarks={stageRemarks} onRemarksChange={setStageRemarks} busy={busy} onClose={() => setStageDialog(false)} onSubmit={submitStageUpdate} />}
    {pendingStatus && <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/45 p-4" role="presentation"><form onSubmit={submitStatusUpdate} role="dialog" aria-modal="true" aria-labelledby="status-dialog-title" className="w-full max-w-lg rounded-xl bg-white p-6 shadow-2xl"><h2 id="status-dialog-title" className="text-lg font-semibold text-slate-900">Update case status</h2><p className="mt-1 text-sm text-slate-500">Set this case to {formatCaseStatus(pendingStatus)} and explain the change.</p><label className="mt-5 block text-sm font-semibold text-slate-700">Reason for status change <span className="text-rose-500">*</span><textarea required value={statusRemarks} onChange={(event) => setStatusRemarks(event.target.value)} maxLength="2000" rows="4" className="mt-2 w-full rounded-md border border-slate-300 px-3 py-3 text-sm font-normal outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20" placeholder="Enter a clear reason for this status change…" /></label><p className="mt-2 text-xs text-slate-400">The current date and time and your account will be recorded automatically.</p><div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setPendingStatus("")} className="rounded-md border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700">Cancel</button><button disabled={busy || !statusRemarks.trim()} className="rounded-md bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : "Confirm status change"}</button></div></form></div>}
    <div className="mt-6 border-b border-slate-200"><div role="tablist" aria-label="Case details" className="flex gap-1 overflow-x-auto">{tabs.map((name) => <button key={name} type="button" role="tab" aria-selected={tab === name} onClick={() => setTab(name)} className={`whitespace-nowrap border-b-2 px-3 py-3 text-sm font-semibold ${tab === name ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}>{name}</button>)}</div></div>
    {tab === "Overview" && <StageOverview item={item} stages={activeStages} currentIndex={currentStageIndex} history={stageHistory} onUpdate={(destination) => destination === "history" ? setTab("Case History") : setStageDialog(true)} onStatusChange={(nextStatus) => { setStatusRemarks(""); setPendingStatus(nextStatus); }} canUpdate={item.can_manage} />}
    {tab === "Overview" && <div className="mt-5 grid gap-5 lg:grid-cols-[1.5fr_1fr]"><div className="space-y-5"><article className={box}><h2 className="text-base font-semibold text-slate-900">Case overview</h2><div className="mt-5 grid gap-5 sm:grid-cols-2"><div>{accent("Current stage")}{value(item.current_stage)}</div><div>{accent("Status")}<span className={`mt-1.5 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass[item.status]}`}>{formatCaseStatus(item.status)}</span></div><div>{accent("Priority")}{value(item.priority?.toLowerCase())}</div><div>{accent("Assessment year")}{value(item.assessment_year)}</div><div>{accent("Case type")}{value(item.case_type)}</div><div>{accent("Next hearing")}{value(formatCaseDate(item.next_hearing_date))}</div><div>{accent("Authority / forum")}{value(item.authority)}</div><div>{accent("Authority reference")}{value(item.authority_reference)}</div></div>{item.description && <div className="mt-5 border-t border-slate-100 pt-4">{accent("Matter description")}<p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{item.description}</p></div>}</article><article className={box}><h2 className="text-base font-semibold">Client details</h2><Link to={`/clients/${item.client?.id}?organization=${encodeURIComponent(organizationId)}`} className="mt-4 inline-flex font-semibold text-indigo-700 hover:text-indigo-900">{item.client?.name || item.client_name}</Link><div className="mt-3 grid gap-4 sm:grid-cols-2"><div>{accent("Email")}{value(item.client?.email)}</div><div>{accent("Phone")}{value(item.client?.phone)}</div></div></article></div><div className="space-y-5"><article className={box}><h2 className="text-base font-semibold">Assigned team</h2><p className="mt-4 text-sm font-semibold text-slate-800">{item.assigned_employee}</p><p className="mt-1 text-xs text-slate-500">Primary responsible employee</p><button type="button" onClick={() => setTab("Team")} className="mt-4 inline-flex text-sm font-semibold text-indigo-700 hover:text-indigo-900">{canEditTeam ? "View and manage team →" : "View assigned team →"}</button></article><article className={box}><h2 className="text-base font-semibold">Record</h2><div className="mt-4">{accent("Created")}{value(formatCaseDate(item.created_at))}</div><div className="mt-4">{accent("Last updated")}{value(formatCaseDate(item.updated_at))}</div></article></div></div>}
    {tab === "Case History" && <CaseTimeline item={item} events={timelineEvents} stages={activeStages} statusClass={statusClass} />}
    {tab === "Hearings" && <article className={`${box} mt-5`}><div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600">Case history</p><h2 className="mt-1 text-xl font-semibold text-slate-950">Hearings</h2><p className="mt-1 text-sm text-slate-500">Scheduled dates, outcomes and follow-ups for this case.</p></div>{item.can_manage && item.status !== "CLOSED" && item.status !== "ARCHIVED" && <Link to={`${workspaceUrl(organizationId, "/hearings/new")}&case_id=${encodeURIComponent(item.id)}`} className="rounded-xl bg-indigo-600 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-indigo-700">＋ Schedule hearing</Link>}</div>{hearings.length ? <div className="mt-5 divide-y divide-slate-100">{hearings.map((hearing) => { const overdue = isOverdueHearing(hearing); return <Link key={hearing.id} to={workspaceUrl(organizationId, `/hearings/${hearing.id}`)} className="flex flex-col gap-2 py-4 transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-semibold text-slate-900">{hearing.title}</p><p className="mt-1 text-xs text-slate-500">{formatHearingDate(hearing.hearing_datetime, hearingTimezone)} · {formatHearingTime(hearing.hearing_datetime, hearingTimezone)} · {hearing.assigned_first_name} {hearing.assigned_last_name}</p></div><span className={`w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${overdue ? "bg-rose-50 text-rose-700" : hearing.status === "COMPLETED" ? "bg-emerald-50 text-emerald-700" : hearing.status === "SCHEDULED" ? "bg-indigo-50 text-indigo-700" : "bg-slate-100 text-slate-600"}`}>{hearingStatusLabel(hearing.status, overdue)}</span></Link>; })}</div> : <div className="mt-5 rounded-xl bg-slate-50 p-7 text-center"><p className="text-sm font-semibold text-slate-800">No hearings recorded for this case</p><p className="mt-1 text-sm text-slate-500">Schedule the first hearing to start the case timeline.</p></div>}</article>}
    {tab === "Tasks" && <article className={`${box} mt-5`}><div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600">Case work</p><h2 className="mt-1 text-xl font-semibold text-slate-950">Tasks and deadlines</h2><p className="mt-1 text-sm text-slate-500">Activities, owners and due dates connected to this case.</p></div>{item.can_manage && item.status !== "CLOSED" && item.status !== "ARCHIVED" && <Link to={`/tasks/new?organization=${encodeURIComponent(organizationId)}&case_id=${encodeURIComponent(item.id)}`} className="rounded-xl bg-indigo-600 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-indigo-700">＋ Create task</Link>}</div>{tasks.length ? <div className="mt-5 divide-y divide-slate-100">{tasks.map((task) => <Link key={task.id} to={`/tasks/${task.id}?organization=${encodeURIComponent(organizationId)}`} className="flex flex-col gap-2 py-4 hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-semibold text-slate-900">{task.title}</p><p className="mt-1 text-xs text-slate-500">{[task.assigned_first_name, task.assigned_last_name].filter(Boolean).join(" ")} · Due {formatCaseDateTime(task.due_at)}</p></div><div className="flex items-center gap-2"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{task.priority}</span><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${task.is_overdue ? "bg-rose-50 text-rose-700" : task.status === "COMPLETED" ? "bg-emerald-50 text-emerald-700" : "bg-indigo-50 text-indigo-700"}`}>{task.is_overdue ? "Overdue" : task.status.replaceAll("_", " ")}</span></div></Link>)}</div> : <div className="mt-5 rounded-xl bg-slate-50 p-7 text-center"><p className="text-sm font-semibold text-slate-800">No tasks for this case yet</p><p className="mt-1 text-sm text-slate-500">Create a task to assign work and keep the deadline visible.</p></div>}</article>}
    {tab === "Invoices" && <BillingPanel organizationId={organizationId} caseId={caseId} />}
    {tab === "Quotations" && <CaseQuotations organizationId={organizationId} caseId={caseId} />}
    {tabDescription[tab] && <article className={`${box} mt-5`}><h2 className="text-base font-semibold">{tab}</h2><p className="mt-3 text-sm leading-6 text-slate-500">{tabDescription[tab]}</p>{tab === "Hearings" && <p className="mt-3 text-sm text-slate-500">No next hearing is scheduled.</p>}</article>}
    {tab === "Team" && <div className="mt-5 space-y-5"><article className={box}><div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"><div><h2 className="text-base font-semibold">Assigned team</h2><p className="mt-1 text-sm text-slate-500">Current case ownership and supporting employees.</p></div><span className="w-fit rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">{assignments.length} assigned</span></div>{canEditTeam && <form onSubmit={addMember} className="mt-5 grid gap-3 rounded-xl bg-slate-50 p-4 md:grid-cols-[minmax(0,1fr)_12rem_auto] md:items-end"><div><label htmlFor="new-case-member" className="block text-sm font-medium text-slate-700">Add organization employee</label><SearchableSelect id="new-case-member" label="organization employee" value={newMemberId} options={availableMembers.map((member) => ({ value: String(member.id), label: `${[member.first_name, member.last_name].filter(Boolean).join(" ") || member.email} · ${member.email}` }))} onChange={setNewMemberId} placeholder="Search employees" /></div><div><label htmlFor="new-assignment-role" className="block text-sm font-medium text-slate-700">Assignment role</label><SearchableSelect id="new-assignment-role" label="assignment role" value={newMemberRole} options={roleOptions} onChange={setNewMemberRole} /></div><button type="submit" disabled={teamBusy || !newMemberId} className="rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">{teamBusy ? "Saving…" : "Assign employee"}</button></form>}
      {assignments.length ? <div className="mt-4 divide-y divide-slate-100">{assignments.map((assignment) => { const name = [assignment.first_name, assignment.last_name].filter(Boolean).join(" ") || assignment.email; const isPrimary = assignment.assignment_role === "PRIMARY"; return <div key={assignment.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center"><span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${isPrimary ? "bg-indigo-100 text-indigo-700" : "bg-slate-100 text-slate-600"}`}>{name.slice(0, 1).toUpperCase()}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-900">{name}</p><p className="truncate text-xs text-slate-500">{assignment.email}</p><p className="mt-1 text-xs text-slate-400">Assigned {formatCaseDate(assignment.assigned_at)}</p></div><span className={`w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${isPrimary ? "bg-indigo-50 text-indigo-700" : "bg-slate-100 text-slate-600"}`}>{isPrimary ? "Primary responsible" : "Supporting"}</span>{canEditTeam && <div className="flex gap-2">{!isPrimary && <button type="button" disabled={teamBusy} onClick={() => changeRole(assignment, "PRIMARY")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Make primary</button>}{!isPrimary && <button type="button" disabled={teamBusy} onClick={() => removeMember(assignment)} className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">Remove</button>}</div>}</div>; })}</div> : <p className="mt-5 rounded-xl bg-slate-50 p-5 text-sm text-slate-500">No team assignments found. Create or edit the case to assign a primary employee.</p>}</article>
      <article className={box}><h2 className="text-base font-semibold">Assignment history</h2><p className="mt-1 text-sm text-slate-500">Changes to team membership and responsibility stay on the case record.</p>{assignmentHistory.length ? <ol className="mt-5 space-y-4">{assignmentHistory.map((event) => <li key={event.id} className="flex gap-3 border-l-2 border-indigo-100 pl-4"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-500"/><div className="min-w-0"><p className="text-sm font-semibold text-slate-800">{event.employee_name || event.employee_email} {event.action === "ASSIGNED" ? "assigned" : event.action === "REMOVED" ? "removed" : "role changed"}</p><p className="mt-1 text-xs text-slate-500">{event.old_role ? `${event.old_role.toLowerCase()} → ` : ""}{event.new_role?.toLowerCase() || "removed"} · {event.changed_by_name || "Team member"} · {formatCaseDate(event.changed_at)}</p></div></li>)}</ol> : <p className="mt-5 text-sm text-slate-500">No assignment changes recorded yet.</p>}</article></div>}
    {tab === "Activity" && <article className={`${box} mt-5`}><h2 className="text-base font-semibold">Activity history</h2>{item.activity.length ? <ol className="mt-5 space-y-4">{item.activity.map((event) => <li key={event.id} className="flex gap-3"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-500"/><div><p className="text-sm font-medium text-slate-800">{event.action.replaceAll("_", " ").toLowerCase()}</p><p className="mt-1 text-xs text-slate-500">{event.actor_name} · {formatCaseDate(event.created_at)}</p>{event.details?.from && <p className="mt-1 text-xs text-slate-500">{event.details.from} → {event.details.to}</p>}</div></li>)}</ol> : <p className="mt-5 text-sm text-slate-500">No activity recorded.</p>}</article>}
  </section>;
}
