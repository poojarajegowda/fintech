import { useEffect, useState } from "react";
import { Link, useNavigate, useOutletContext, useParams } from "react-router-dom";
import axiosInstance from "../api/axiosInstance.js";
import CaseTeamPicker from "../components/CaseTeamPicker.jsx";
import SearchableSelect from "../components/SearchableSelect.jsx";
import { caseRequestConfig } from "../utils/caseManagement.js";

const fieldClass = "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";
const freshForm = { client_id: "", case_number: "", case_title: "", case_type: "Income Tax", assessment_year: "", authority: "", authority_reference: "", current_stage: "", assigned_to_user_id: "", priority: "MEDIUM", description: "", status: "ACTIVE" };
const sections = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7";
const caseTypeOptions = ["Income Tax", "GST", "Corporate Tax", "TDS"].map((label) => ({ value: label, label }));
const authorityOptions = ["Assessing Officer", "Commissioner of Income Tax (Appeals)", "Income Tax Appellate Tribunal", "High Court", "GST Appellate Tribunal"].map((label) => ({ value: label, label }));
const priorityOptions = [{ value: "LOW", label: "Low" }, { value: "MEDIUM", label: "Medium" }, { value: "HIGH", label: "High" }];
const statusOptions = [{ value: "ACTIVE", label: "Active" }, { value: "ON_HOLD", label: "On hold" }, { value: "CLOSED", label: "Closed" }];

export default function CaseForm() {
  const { organization, organizationId, workspaceUrl } = useOutletContext();
  const { caseId } = useParams();
  const navigate = useNavigate();
  const editing = Boolean(caseId);
  const [form, setForm] = useState(freshForm);
  const [clients, setClients] = useState([]);
  const [members, setMembers] = useState([]);
  const [supportingIds, setSupportingIds] = useState([]);
  const [loading, setLoading] = useState(editing);
  const [canManage, setCanManage] = useState(!editing);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [stages, setStages] = useState([]);
  const [currentStageId, setCurrentStageId] = useState("");
  const [stageLoadError, setStageLoadError] = useState("");
  const [stageLoading, setStageLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    let active = true;
    Promise.all([
      axiosInstance.get("/clients", { ...caseRequestConfig(organizationId), params: { status: "ACTIVE", limit: 100 } }),
      axiosInstance.get(`/organizations/${encodeURIComponent(organizationId)}/members`),
      ...(editing ? [axiosInstance.get(`/cases/${encodeURIComponent(caseId)}`, caseRequestConfig(organizationId))] : []),
      ...(editing ? [axiosInstance.get(`/cases/${encodeURIComponent(caseId)}/assignments`, caseRequestConfig(organizationId))] : []),
    ]).then(([clientResponse, memberResponse, caseResponse, assignmentResponse]) => {
      if (!active) return;
      setClients(clientResponse.data.data || []);
      const activeMembers = (memberResponse.data.data || []).filter((member) => member.status === "active");
      setMembers(activeMembers);
      if (caseResponse) {
        const item = caseResponse.data.data;
        const assignments = assignmentResponse?.data.data || [];
        const primaryAssignment = assignments.find((assignment) => assignment.assignment_role === "PRIMARY");
        setCanManage(Boolean(item.can_manage) && item.status !== "ARCHIVED");
        setForm({
          case_title: item.case_title || "", case_type: item.case_type || "", assessment_year: item.assessment_year || "",
          authority: item.authority || "", authority_reference: item.authority_reference || "", current_stage: item.current_stage || "",
          assigned_to_user_id: String(primaryAssignment?.user_id || item.assigned_to_user_id || ""), priority: item.priority || "MEDIUM", description: item.description || "",
        });
        setCurrentStageId(String(item.current_stage_id || ""));
        const activeMemberIds = new Set(activeMembers.map((member) => String(member.id)));
        setSupportingIds(assignments.filter((assignment) => assignment.assignment_role === "SUPPORTING" && activeMemberIds.has(String(assignment.user_id))).map((assignment) => String(assignment.user_id)));
      }
    }).catch((requestError) => { if (active) setError(requestError.response?.data?.message || "Could not load the case form."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [organizationId, editing, caseId]);

  useEffect(() => {
    if (!form.case_type) { setStages([]); return undefined; }
    let active = true;
    setStageLoading(true);
    setStageLoadError("");
    setStages([]);
    axiosInstance.get("/case-stages", { ...caseRequestConfig(organizationId), params: { case_type: form.case_type, include_inactive: "true" } })
      .then(({ data }) => { if (active) setStages(data.data || []); })
      .catch(() => { if (active) setStageLoadError("Could not load stages for this case type. Refresh the page to try again."); })
      .finally(() => { if (active) setStageLoading(false); });
    return () => { active = false; };
  }, [organizationId, form.case_type]);

  const clearFieldError = (name) => { setFieldErrors((current) => { const next = { ...current }; delete next[name]; return next; }); setError(""); };
  const update = (event) => { setForm((current) => ({ ...current, [event.target.name]: event.target.value })); clearFieldError(event.target.name); };
  const submit = async (event) => {
    event.preventDefault(); setError("");
    const missing = {};
    if (!editing && !form.client_id) missing.client_id = "Select a client from the list.";
    if (!form.case_type.trim()) missing.case_type = "Select or enter a case type.";
    if (!form.authority.trim()) missing.authority = "Select or enter an authority.";
    if (!editing && !stages.some((stage) => stage.is_active && String(stage.id) === currentStageId)) missing.current_stage = "Select an active configured stage.";
    if (!form.assigned_to_user_id) missing.assigned_to_user_id = "Select a primary employee.";
    if (!form.priority) missing.priority = "Select a priority.";
    if (!editing && !form.status) missing.status = "Select a status.";
    setFieldErrors(missing);
    if (Object.keys(missing).length) {
      setError("Complete the highlighted fields before saving.");
      const ids = { current_stage: "current-stage-select" };
      document.getElementById(ids[Object.keys(missing)[0]] || Object.keys(missing)[0])?.focus();
      return;
    }
    setSaving(true);
    const payload = editing ? {
      case_title: form.case_title, case_type: form.case_type, assessment_year: form.assessment_year, authority: form.authority,
      authority_reference: form.authority_reference,
      assigned_to_user_id: Number(form.assigned_to_user_id), supporting_user_ids: organization.role === "member" ? undefined : supportingIds.map(Number), priority: form.priority, description: form.description,
    } : {
      ...form, current_stage: stages.find((stage) => String(stage.id) === currentStageId)?.stage_name || "", client_id: Number(form.client_id), assigned_to_user_id: Number(form.assigned_to_user_id), supporting_user_ids: organization.role === "member" ? undefined : supportingIds.map(Number),
    };
    try {
      if (editing) await axiosInstance.put(`/cases/${encodeURIComponent(caseId)}`, payload, caseRequestConfig(organizationId));
      else await axiosInstance.post("/cases", payload, caseRequestConfig(organizationId));
      navigate(workspaceUrl(organizationId, editing ? `/${caseId}` : ""), { replace: true, state: { notice: editing ? "Case details updated." : "Case created." } });
    } catch (requestError) {
      setError(requestError.response?.data?.errors?.[0]?.message || requestError.response?.data?.message || "Could not save this case.");
    } finally { setSaving(false); }
  };

  if (loading) return <div role="status" className="rounded-2xl bg-white p-8 text-center text-sm text-slate-500">Loading case details…</div>;
  if (editing && !canManage) return <section className={sections}><h1 className="text-xl font-semibold">Case can’t be edited</h1><p className="mt-2 text-sm text-slate-500">You need permission to manage this case, and archived cases must be restored first.</p>{error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}<Link to={workspaceUrl(organizationId, `/${caseId}`)} className="mt-5 inline-flex rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white">Return to case</Link></section>;

  const label = (text, name, control, required = false) => <div><label htmlFor={name} className="block text-sm font-medium text-slate-700">{text}{required && <span className="text-rose-500"> *</span>}</label>{control}{fieldErrors[name] && <p className="mt-1 text-xs text-rose-700">{fieldErrors[name]}</p>}</div>;
  const input = (name, props = {}) => <input id={name} name={name} value={form[name] ?? ""} onChange={update} required={props.required} placeholder={props.placeholder} className={fieldClass} />;
  const searchable = (name, options, placeholder, allowCustom = false) => <SearchableSelect id={name} label={name.replaceAll("_", " ")} value={form[name]} options={options} placeholder={placeholder} allowCustom={allowCustom} onChange={(value) => { setForm((current) => ({ ...current, [name]: value, ...(name === "case_type" ? { current_stage: "" } : {}) })); if (name === "case_type") { setCurrentStageId(""); clearFieldError("current_stage"); } clearFieldError(name); }} />;
  const changePrimary = (value) => {
    const previousPrimary = form.assigned_to_user_id;
    const previousPrimaryIsActive = members.some((member) => String(member.id) === String(previousPrimary));
    setForm((current) => ({ ...current, assigned_to_user_id: value }));
    setSupportingIds((current) => {
      const withoutNewPrimary = current.filter((id) => id !== String(value));
      return previousPrimary && previousPrimaryIsActive && previousPrimary !== String(value)
        ? [...new Set([...withoutNewPrimary, previousPrimary])]
        : withoutNewPrimary;
    });
    clearFieldError("assigned_to_user_id");
  };
  const backUrl = workspaceUrl(organizationId, editing ? `/${caseId}` : "");
  return <section className="mx-auto max-w-5xl">
    <Link to={backUrl} className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-indigo-700"><span aria-hidden="true">←</span> {editing ? "Back to case" : "Back to cases"}</Link>
    <div className="mt-4"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">{organization?.name}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">{editing ? "Edit case" : "Create a case"}</h1><p className="mt-2 text-sm text-slate-500">Keep ownership, authority details and matter status current.</p></div>
    {error && <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}
    <form onSubmit={submit} className="mt-6 space-y-5">
      {!editing && <section className={sections}><div className="mb-5 border-b border-slate-100 pb-4"><h2 className="text-sm font-bold uppercase tracking-[0.12em]">Basic information</h2><p className="mt-1 text-xs text-slate-400">Link this matter to an existing organization client.</p></div><div className="grid gap-5 sm:grid-cols-2">
        {label("Client", "client_id", searchable("client_id", clients.map((client) => ({ value: String(client.id), label: client.client_name })), "Select a client"), true)}
        {label("Case number", "case_number", input("case_number", { required: true, placeholder: "e.g. IT-2026-001" }), true)}
      </div><div className="mt-5 grid gap-5 sm:grid-cols-2">{label("Case title", "case_title", input("case_title", { required: true, placeholder: "Brief description of the matter" }), true)}{label("Case type", "case_type", searchable("case_type", caseTypeOptions, "Select or enter a case type", true), true)}</div><div className="mt-5">{label("Assessment year", "assessment_year", input("assessment_year", { required: true, placeholder: "2025-26" }), true)}<p className="mt-1 text-xs text-slate-400">Use the format YYYY-YY.</p></div><div className="mt-5">{label("Description", "description", <textarea id="description" name="description" rows="4" value={form.description} onChange={update} placeholder="Matter background and key details" className={fieldClass}/>)}</div></section>}
      {editing && <section className={sections}><div className="mb-5 border-b border-slate-100 pb-4"><h2 className="text-sm font-bold uppercase tracking-[0.12em]">Case details</h2><p className="mt-1 text-xs text-slate-400">{form.case_title}</p></div><div className="grid gap-5 sm:grid-cols-2">{label("Case title", "case_title", input("case_title", { required: true }), true)}<div><span className="block text-sm font-medium text-slate-700">Case type</span><p className="mt-3 text-sm text-slate-700">{form.case_type}</p><p className="mt-1 text-xs text-slate-400">Case type is kept with its configured stage workflow.</p></div>{label("Assessment year", "assessment_year", input("assessment_year", { required: true, placeholder: "2025-26" }), true)}{label("Description", "description", <textarea id="description" name="description" rows="3" value={form.description} onChange={update} className={fieldClass}/>)}</div></section>}
      <section className={sections}><div className="mb-5 border-b border-slate-100 pb-4"><h2 className="text-sm font-bold uppercase tracking-[0.12em]">Authority information</h2><p className="mt-1 text-xs text-slate-400">Record the forum and current procedural stage.</p></div><div className="grid gap-5 sm:grid-cols-2">
        {label("Authority / forum", "authority", searchable("authority", authorityOptions, "Select or enter an authority", true), true)}
        {label("Reference number", "authority_reference", input("authority_reference", { placeholder: "Authority reference (optional)" }))}
        {!editing ? <div><label htmlFor="current-stage-select" className="block text-sm font-medium text-slate-700">Initial stage <span className="text-rose-500">*</span></label><SearchableSelect id="current-stage-select" label="initial stage" value={currentStageId} options={stages.filter((stage) => stage.is_active).map((stage) => ({ value: String(stage.id), label: stage.stage_name }))} placeholder={stageLoading ? "Loading stages…" : "Select a configured stage"} onChange={(value) => { setCurrentStageId(String(value)); clearFieldError("current_stage"); setForm((current) => ({ ...current, current_stage: stages.find((stage) => String(stage.id) === String(value))?.stage_name || "" })); }} disabled={!stages.some((stage) => stage.is_active)} />{fieldErrors.current_stage && <p className="mt-1 text-xs text-rose-700">{fieldErrors.current_stage}</p>}{stageLoadError && <p role="alert" className="mt-2 text-xs text-rose-700">{stageLoadError}</p>}{!stageLoading && !stageLoadError && !stages.some((stage) => stage.is_active) && <p className="mt-2 text-xs text-amber-700">No active stages for this case type. <Link to={workspaceUrl(organizationId, "/stages")} className="font-semibold underline">Configure stages</Link> first.</p>}</div> : <div><span className="block text-sm font-medium text-slate-700">Current stage</span><p className="mt-3 text-sm text-slate-700">{form.current_stage || "—"} · <Link to={workspaceUrl(organizationId, `/${caseId}`)} className="font-semibold text-indigo-700">Update stage from case history</Link></p></div>}
      </div></section>
      <section className={sections}><div className="mb-5 border-b border-slate-100 pb-4"><h2 className="text-sm font-bold uppercase tracking-[0.12em]">Assignment and status</h2><p className="mt-1 text-xs text-slate-400">Choose an active organization member responsible for the matter.</p></div><div className="grid gap-5 sm:grid-cols-2">
        {label("Priority", "priority", searchable("priority", priorityOptions, "Select priority"))}
        {!editing && label("Status", "status", searchable("status", statusOptions, "Select status"))}
      </div></section>
      {organization.role !== "member" && <CaseTeamPicker members={members} primaryId={form.assigned_to_user_id} supportingIds={supportingIds} onPrimaryChange={changePrimary} onSupportingChange={setSupportingIds} />}{fieldErrors.assigned_to_user_id && <p className="text-xs text-rose-700">{fieldErrors.assigned_to_user_id}</p>}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Link to={backUrl} className="rounded-xl border border-slate-200 px-5 py-3 text-center text-sm font-semibold text-slate-600 hover:bg-slate-50">Cancel</Link><button type="submit" disabled={saving} className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-700 disabled:opacity-60">{saving ? "Saving…" : editing ? "Save changes" : "Create case"}</button></div>
    </form>
  </section>;
}
