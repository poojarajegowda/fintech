import { useEffect, useState } from "react";
import { Link, useLocation, useOutletContext, useParams } from "react-router-dom";
import axiosInstance from "../api/axiosInstance.js";
import SearchableSelect from "../components/SearchableSelect.jsx";
import { caseRequestConfig, formatCaseDate, formatCaseStatus } from "../utils/caseManagement.js";

const box = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6";
const tabs = ["Overview", "Case History", "Hearings", "Tasks", "Documents", "Team", "Activity"];
const tabDescription = {
  Hearings: "Hearing scheduling and next hearing dates will appear here when the hearings module is available.",
  Tasks: "Tasks and deadlines linked to this case will appear here.",
  Documents: "Documents linked to this case will appear here.",
};
const statusClass = { ACTIVE: "bg-emerald-50 text-emerald-700", ON_HOLD: "bg-amber-50 text-amber-700", CLOSED: "bg-slate-100 text-slate-600", ARCHIVED: "bg-slate-100 text-slate-500" };
const roleOptions = [{ value: "SUPPORTING", label: "Supporting" }, { value: "PRIMARY", label: "Primary" }];
const formatCaseDateTime = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
};

export default function CaseDetails() {
  const { organizationId, workspaceUrl } = useOutletContext();
  const { caseId } = useParams();
  const location = useLocation();
  const [item, setItem] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [assignmentHistory, setAssignmentHistory] = useState([]);
  const [stageHistory, setStageHistory] = useState([]);
  const [statusHistory, setStatusHistory] = useState([]);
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
  const [stageChangedAt, setStageChangedAt] = useState("");
  const [documentReference, setDocumentReference] = useState("");
  const [pendingStatus, setPendingStatus] = useState("");
  const [statusRemarks, setStatusRemarks] = useState("");
  const [statusChangedAt, setStatusChangedAt] = useState("");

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
    ]).then(([caseResponse, teamResponse, historyResponse, membersResponse, stageResponse, statusResponse, stagesResponse]) => {
      if (!active) return;
      setItem(caseResponse.data.data);
      setAssignments(teamResponse.data.data || []);
      setAssignmentHistory(historyResponse.data.data || []);
      setMembers((membersResponse.data.data || []).filter((member) => member.status === "active"));
      setStageHistory(stageResponse.data.data || []);
      setStatusHistory(statusResponse.data.data || []);
      setStages((stagesResponse.data.data || []).filter((stage) => stage.case_type === caseResponse.data.data.case_type));
      setNextStageId("");
    })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || "Could not load this case."); });
    return () => { active = false; };
  }, [caseId, organizationId]);

  const refreshTimeline = async () => {
    const [caseResponse, stageResponse, statusResponse] = await Promise.all([
      axiosInstance.get(`/cases/${encodeURIComponent(caseId)}`, caseRequestConfig(organizationId)),
      axiosInstance.get(`/cases/${encodeURIComponent(caseId)}/stage-history`, caseRequestConfig(organizationId)),
      axiosInstance.get(`/cases/${encodeURIComponent(caseId)}/status-history`, caseRequestConfig(organizationId)),
    ]);
    const { data: stagesResponse } = await axiosInstance.get("/case-stages", { ...caseRequestConfig(organizationId), params: { case_type: caseResponse.data.data.case_type } });
    setItem(caseResponse.data.data); setStageHistory(stageResponse.data.data || []); setStatusHistory(statusResponse.data.data || []); setStages(stagesResponse.data.data || []);
  };

  const submitStageUpdate = async (event) => {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      await axiosInstance.patch(`/cases/${encodeURIComponent(caseId)}/stage`, {
        stage_id: Number(nextStageId), remarks: stageRemarks,
        changed_at: stageChangedAt || undefined,
        supporting_document_reference: documentReference || undefined,
      }, caseRequestConfig(organizationId));
      await refreshTimeline(); setStageDialog(false); setStageRemarks(""); setStageChangedAt(""); setDocumentReference("");
      setNotice("Case stage updated and recorded in its history.");
    } catch (requestError) { setError(requestError.response?.data?.message || "Could not update the case stage."); }
    finally { setBusy(false); }
  };

  const submitStatusUpdate = async (event) => {
    event.preventDefault(); if (!pendingStatus) return;
    setBusy(true); setError(""); setNotice("");
    const action = pendingStatus === "ARCHIVED" ? "/archive" : "/status";
    const payload = { status: pendingStatus, remarks: statusRemarks, changed_at: statusChangedAt || undefined };
    try {
      await axiosInstance.patch(`/cases/${encodeURIComponent(caseId)}${action}`, payload, caseRequestConfig(organizationId));
      await refreshTimeline(); setPendingStatus(""); setStatusRemarks(""); setStatusChangedAt("");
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
  const latestStageUpdate = stageHistory[0];
  const activeStages = stages.filter((stage) => stage.is_active);
  const currentStageIndex = activeStages.findIndex((stage) => Number(stage.id) === Number(item.current_stage_id));
  const timelineEvents = [
    ...stageHistory.map((event) => ({ ...event, timeline_type: "stage" })),
    ...statusHistory.map((event) => ({ ...event, timeline_type: "status" })),
  ].sort((left, right) => new Date(right.changed_at) - new Date(left.changed_at) || Number(right.id) - Number(left.id));
  const canEditTeam = item.can_manage && item.status !== "ARCHIVED";
  const availableMembers = members.filter((member) => !assignments.some((assignment) => String(assignment.user_id) === String(member.id)));
  return <section>
    <Link to={workspaceUrl(organizationId)} className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-indigo-700"><span aria-hidden="true">←</span> All cases</Link>
    <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">{item.case_id} · {item.case_type}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">{item.case_title}</h1><p className="mt-2 text-sm text-slate-500">{item.case_number} <span className="mx-1 text-slate-300">·</span> {item.client?.name || item.client_name}</p></div><div className="flex flex-wrap gap-2">{item.can_manage && item.status !== "ARCHIVED" && <Link to={editUrl} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Edit case</Link>}{item.can_manage && item.status !== "ARCHIVED" && <button disabled={busy || !activeStages.length} onClick={() => { setNextStageId(""); setStageDialog(true); }} className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Update stage</button>}{item.can_manage && ["ACTIVE", "ON_HOLD"].includes(item.status) && <button disabled={busy} onClick={() => { setPendingStatus(item.status === "ACTIVE" ? "ON_HOLD" : "ACTIVE"); setStatusRemarks(""); setStatusChangedAt(""); }} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-50">{item.status === "ACTIVE" ? "Put on hold" : "Resume case"}</button>}{item.can_manage && item.status !== "CLOSED" && item.status !== "ARCHIVED" && <button disabled={busy} onClick={() => { setPendingStatus("CLOSED"); setStatusRemarks(""); setStatusChangedAt(""); }} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-50">Close case</button>}{item.can_manage && item.status !== "ARCHIVED" && <button disabled={busy} onClick={() => { setPendingStatus("ARCHIVED"); setStatusRemarks(""); setStatusChangedAt(""); }} className="rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-sm font-semibold text-rose-700 disabled:opacity-50">Archive</button>}{item.can_manage && item.status === "ARCHIVED" && <button disabled={busy} onClick={() => { setPendingStatus("ACTIVE"); setStatusRemarks(""); setStatusChangedAt(""); }} className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Restore case</button>}</div></div>
    {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}{notice && <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700">{notice}</p>}
    {stageDialog && <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/40 p-4" role="presentation"><form onSubmit={submitStageUpdate} role="dialog" aria-modal="true" aria-labelledby="stage-dialog-title" className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl"><h2 id="stage-dialog-title" className="text-xl font-semibold text-slate-950">Update case stage</h2><p className="mt-1 text-sm text-slate-500">Record the next step in this case’s timeline.</p><label className="mt-5 block text-sm font-medium text-slate-700">New stage<SearchableSelect label="new case stage" value={nextStageId} options={activeStages.map((stage) => ({ value: String(stage.id), label: stage.stage_name }))} onChange={(value) => setNextStageId(String(value))} placeholder="Select a stage" /></label><label className="mt-4 block text-sm font-medium text-slate-700">Remarks<textarea required value={stageRemarks} onChange={(event) => setStageRemarks(event.target.value)} maxLength="2000" rows="3" className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10" placeholder="What happened or what should happen next?" /></label><label className="mt-4 block text-sm font-medium text-slate-700">Update date and time<input type="datetime-local" value={stageChangedAt} onChange={(event) => setStageChangedAt(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm" /></label><label className="mt-4 block text-sm font-medium text-slate-700">Supporting document reference <span className="font-normal text-slate-400">(optional, documents module coming later)</span><input value={documentReference} onChange={(event) => setDocumentReference(event.target.value)} maxLength="2048" className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm" placeholder="Link or reference" /></label><div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setStageDialog(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600">Cancel</button><button disabled={busy || !nextStageId} className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : "Save stage update"}</button></div></form></div>}
    {pendingStatus && <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/40 p-4" role="presentation"><form onSubmit={submitStatusUpdate} role="dialog" aria-modal="true" aria-labelledby="status-dialog-title" className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"><h2 id="status-dialog-title" className="text-xl font-semibold text-slate-950">Update case status</h2><p className="mt-1 text-sm text-slate-500">Set this case to {formatCaseStatus(pendingStatus)} and record why.</p><label className="mt-5 block text-sm font-medium text-slate-700">Remarks<textarea required value={statusRemarks} onChange={(event) => setStatusRemarks(event.target.value)} maxLength="2000" rows="3" className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm" placeholder="Reason for this status change" /></label><label className="mt-4 block text-sm font-medium text-slate-700">Update date and time<input type="datetime-local" value={statusChangedAt} onChange={(event) => setStatusChangedAt(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm" /></label><div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setPendingStatus("")} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600">Cancel</button><button disabled={busy} className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : "Save status update"}</button></div></form></div>}
    <div className="mt-6 border-b border-slate-200"><div role="tablist" aria-label="Case details" className="flex gap-1 overflow-x-auto">{tabs.map((name) => <button key={name} type="button" role="tab" aria-selected={tab === name} onClick={() => setTab(name)} className={`whitespace-nowrap border-b-2 px-3 py-3 text-sm font-semibold ${tab === name ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}>{name}</button>)}</div></div>
    {tab === "Overview" && <article className={`${box} mt-5`}><div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-indigo-600">Case progress</p><h2 className="mt-1 text-xl font-semibold text-slate-950">{item.current_stage || "No stage assigned"}</h2><p className="mt-1 text-sm text-slate-500">Status: <span className="font-semibold text-slate-700">{formatCaseStatus(item.status)}</span></p></div>{item.can_manage && item.status !== "ARCHIVED" && <button type="button" disabled={!activeStages.length} onClick={() => setStageDialog(true)} className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Update stage</button>}</div><div className="mt-5 flex items-center gap-2">{activeStages.map((stage, index) => <div key={stage.id} className="flex min-w-0 flex-1 items-center gap-2"><span title={stage.stage_name} className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${index <= currentStageIndex ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-400"}`}>{index + 1}</span>{index < activeStages.length - 1 && <span className={`h-1 min-w-2 flex-1 rounded ${index < currentStageIndex ? "bg-indigo-500" : "bg-slate-100"}`} />}</div>)}</div><div className="mt-2 grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.max(activeStages.length, 1)}, minmax(0, 1fr))` }}>{activeStages.map((stage, index) => <p key={stage.id} className={`text-[11px] leading-4 ${index === currentStageIndex ? "font-semibold text-indigo-700" : "text-slate-400"}`}>{stage.stage_name}</p>)}</div><div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 border-t border-slate-100 pt-4 text-xs text-slate-500"><span>Last updated {formatCaseDateTime(latestStageUpdate?.changed_at || item.updated_at)}</span><span>By {latestStageUpdate?.changed_by_name || "—"}</span></div></article>}
    {tab === "Overview" && <div className="mt-5 grid gap-5 lg:grid-cols-[1.5fr_1fr]"><div className="space-y-5"><article className={box}><h2 className="text-base font-semibold text-slate-900">Case overview</h2><div className="mt-5 grid gap-5 sm:grid-cols-2"><div>{accent("Current stage")}{value(item.current_stage)}</div><div>{accent("Status")}<span className={`mt-1.5 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass[item.status]}`}>{formatCaseStatus(item.status)}</span></div><div>{accent("Priority")}{value(item.priority?.toLowerCase())}</div><div>{accent("Assessment year")}{value(item.assessment_year)}</div><div>{accent("Case type")}{value(item.case_type)}</div><div>{accent("Next hearing")}{value(formatCaseDate(item.next_hearing_date))}</div><div>{accent("Authority / forum")}{value(item.authority)}</div><div>{accent("Authority reference")}{value(item.authority_reference)}</div></div>{item.description && <div className="mt-5 border-t border-slate-100 pt-4">{accent("Matter description")}<p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">{item.description}</p></div>}</article><article className={box}><h2 className="text-base font-semibold">Client details</h2><Link to={`/clients/${item.client?.id}?organization=${encodeURIComponent(organizationId)}`} className="mt-4 inline-flex font-semibold text-indigo-700 hover:text-indigo-900">{item.client?.name || item.client_name}</Link><div className="mt-3 grid gap-4 sm:grid-cols-2"><div>{accent("Email")}{value(item.client?.email)}</div><div>{accent("Phone")}{value(item.client?.phone)}</div></div></article></div><div className="space-y-5"><article className={box}><h2 className="text-base font-semibold">Assigned team</h2><p className="mt-4 text-sm font-semibold text-slate-800">{item.assigned_employee}</p><p className="mt-1 text-xs text-slate-500">Primary responsible employee</p><button type="button" onClick={() => setTab("Team")} className="mt-4 inline-flex text-sm font-semibold text-indigo-700 hover:text-indigo-900">{canEditTeam ? "View and manage team →" : "View assigned team →"}</button></article><article className={box}><h2 className="text-base font-semibold">Record</h2><div className="mt-4">{accent("Created")}{value(formatCaseDate(item.created_at))}</div><div className="mt-4">{accent("Last updated")}{value(formatCaseDate(item.updated_at))}</div></article></div></div>}
    {tab === "Case History" && <article className={`${box} mt-5`}><h2 className="text-base font-semibold">Case timeline</h2><p className="mt-1 text-sm text-slate-500">Stage and status changes are recorded separately and shown together by date.</p>{timelineEvents.length ? <ol className="mt-5 space-y-5">{timelineEvents.map((event) => <li key={`${event.timeline_type}-${event.id}`} className={`border-l-2 pl-4 ${event.timeline_type === "stage" ? "border-indigo-200" : "border-amber-200"}`}><p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{event.timeline_type === "stage" ? "Stage changed" : "Status changed"}</p><p className="mt-1 text-sm font-semibold text-slate-800">{event.timeline_type === "stage" ? (event.old_stage_name || "—") : (event.old_status ? formatCaseStatus(event.old_status) : "Initial status")} <span className="text-slate-400">→</span> {event.timeline_type === "stage" ? event.new_stage_name : formatCaseStatus(event.new_status)}</p>{event.remarks && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{event.remarks}</p>}<p className="mt-2 text-xs text-slate-500">{event.changed_by_name} · {formatCaseDateTime(event.changed_at)}</p>{event.supporting_document_reference && <p className="mt-1 break-all text-xs text-indigo-700">Document reference: {event.supporting_document_reference}</p>}</li>)}</ol> : <p className="mt-6 rounded-xl bg-slate-50 p-5 text-sm text-slate-500">No case history has been recorded yet.</p>}</article>}
    {tabDescription[tab] && <article className={`${box} mt-5`}><h2 className="text-base font-semibold">{tab}</h2><p className="mt-3 text-sm leading-6 text-slate-500">{tabDescription[tab]}</p>{tab === "Hearings" && <p className="mt-3 text-sm text-slate-500">No next hearing is scheduled.</p>}</article>}
    {tab === "Team" && <div className="mt-5 space-y-5"><article className={box}><div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between"><div><h2 className="text-base font-semibold">Assigned team</h2><p className="mt-1 text-sm text-slate-500">Current case ownership and supporting employees.</p></div><span className="w-fit rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">{assignments.length} assigned</span></div>{canEditTeam && <form onSubmit={addMember} className="mt-5 grid gap-3 rounded-xl bg-slate-50 p-4 md:grid-cols-[minmax(0,1fr)_12rem_auto] md:items-end"><div><label htmlFor="new-case-member" className="block text-sm font-medium text-slate-700">Add organization employee</label><SearchableSelect id="new-case-member" label="organization employee" value={newMemberId} options={availableMembers.map((member) => ({ value: String(member.id), label: `${[member.first_name, member.last_name].filter(Boolean).join(" ") || member.email} · ${member.email}` }))} onChange={setNewMemberId} placeholder="Search employees" /></div><div><label htmlFor="new-assignment-role" className="block text-sm font-medium text-slate-700">Assignment role</label><SearchableSelect id="new-assignment-role" label="assignment role" value={newMemberRole} options={roleOptions} onChange={setNewMemberRole} /></div><button type="submit" disabled={teamBusy || !newMemberId} className="rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">{teamBusy ? "Saving…" : "Assign employee"}</button></form>}
      {assignments.length ? <div className="mt-4 divide-y divide-slate-100">{assignments.map((assignment) => { const name = [assignment.first_name, assignment.last_name].filter(Boolean).join(" ") || assignment.email; const isPrimary = assignment.assignment_role === "PRIMARY"; return <div key={assignment.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center"><span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${isPrimary ? "bg-indigo-100 text-indigo-700" : "bg-slate-100 text-slate-600"}`}>{name.slice(0, 1).toUpperCase()}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-900">{name}</p><p className="truncate text-xs text-slate-500">{assignment.email}</p><p className="mt-1 text-xs text-slate-400">Assigned {formatCaseDate(assignment.assigned_at)}</p></div><span className={`w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${isPrimary ? "bg-indigo-50 text-indigo-700" : "bg-slate-100 text-slate-600"}`}>{isPrimary ? "Primary responsible" : "Supporting"}</span>{canEditTeam && <div className="flex gap-2">{!isPrimary && <button type="button" disabled={teamBusy} onClick={() => changeRole(assignment, "PRIMARY")} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Make primary</button>}{!isPrimary && <button type="button" disabled={teamBusy} onClick={() => removeMember(assignment)} className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">Remove</button>}</div>}</div>; })}</div> : <p className="mt-5 rounded-xl bg-slate-50 p-5 text-sm text-slate-500">No team assignments found. Create or edit the case to assign a primary employee.</p>}</article>
      <article className={box}><h2 className="text-base font-semibold">Assignment history</h2><p className="mt-1 text-sm text-slate-500">Changes to team membership and responsibility stay on the case record.</p>{assignmentHistory.length ? <ol className="mt-5 space-y-4">{assignmentHistory.map((event) => <li key={event.id} className="flex gap-3 border-l-2 border-indigo-100 pl-4"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-500"/><div className="min-w-0"><p className="text-sm font-semibold text-slate-800">{event.employee_name || event.employee_email} {event.action === "ASSIGNED" ? "assigned" : event.action === "REMOVED" ? "removed" : "role changed"}</p><p className="mt-1 text-xs text-slate-500">{event.old_role ? `${event.old_role.toLowerCase()} → ` : ""}{event.new_role?.toLowerCase() || "removed"} · {event.changed_by_name || "Team member"} · {formatCaseDate(event.changed_at)}</p></div></li>)}</ol> : <p className="mt-5 text-sm text-slate-500">No assignment changes recorded yet.</p>}</article></div>}
    {tab === "Activity" && <article className={`${box} mt-5`}><h2 className="text-base font-semibold">Activity history</h2>{item.activity.length ? <ol className="mt-5 space-y-4">{item.activity.map((event) => <li key={event.id} className="flex gap-3"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-500"/><div><p className="text-sm font-medium text-slate-800">{event.action.replaceAll("_", " ").toLowerCase()}</p><p className="mt-1 text-xs text-slate-500">{event.actor_name} · {formatCaseDate(event.created_at)}</p>{event.details?.from && <p className="mt-1 text-xs text-slate-500">{event.details.from} → {event.details.to}</p>}</div></li>)}</ol> : <p className="mt-5 text-sm text-slate-500">No activity recorded.</p>}</article>}
  </section>;
}
