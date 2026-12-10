import { useEffect, useState } from "react";
import { Link, useNavigate, useOutletContext, useParams } from "react-router-dom";
import axiosInstance from "../api/axiosInstance.js";
import { caseRequestConfig } from "../utils/caseManagement.js";

const fieldClass = "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";
const freshForm = { client_id: "", case_number: "", case_title: "", case_type: "Income Tax", assessment_year: "", authority: "", authority_reference: "", current_stage: "Assessment", assigned_to_user_id: "", priority: "MEDIUM", description: "", status: "ACTIVE" };
const sections = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7";

export default function CaseForm() {
  const { organization, organizationId, workspaceUrl } = useOutletContext();
  const { caseId } = useParams();
  const navigate = useNavigate();
  const editing = Boolean(caseId);
  const [form, setForm] = useState(freshForm);
  const [clients, setClients] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(editing);
  const [canManage, setCanManage] = useState(!editing);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      axiosInstance.get("/clients", { ...caseRequestConfig(organizationId), params: { status: "ACTIVE", limit: 100 } }),
      axiosInstance.get(`/organizations/${encodeURIComponent(organizationId)}/members`),
      ...(editing ? [axiosInstance.get(`/cases/${encodeURIComponent(caseId)}`, caseRequestConfig(organizationId))] : []),
    ]).then(([clientResponse, memberResponse, caseResponse]) => {
      if (!active) return;
      setClients(clientResponse.data.data || []);
      setMembers((memberResponse.data.data || []).filter((member) => member.status === "active"));
      if (caseResponse) {
        const item = caseResponse.data.data;
        setCanManage(Boolean(item.can_manage) && item.status !== "ARCHIVED");
        setForm({
          case_title: item.case_title || "", case_type: item.case_type || "", assessment_year: item.assessment_year || "",
          authority: item.authority || "", authority_reference: item.authority_reference || "", current_stage: item.current_stage || "",
          assigned_to_user_id: String(item.assigned_to_user_id || ""), priority: item.priority || "MEDIUM", description: item.description || "",
        });
      }
    }).catch((requestError) => { if (active) setError(requestError.response?.data?.message || "Could not load the case form."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [organizationId, editing, caseId]);

  const update = (event) => { setForm((current) => ({ ...current, [event.target.name]: event.target.value })); setError(""); };
  const submit = async (event) => {
    event.preventDefault(); setError(""); setSaving(true);
    const payload = editing ? {
      case_title: form.case_title, case_type: form.case_type, assessment_year: form.assessment_year, authority: form.authority,
      authority_reference: form.authority_reference, current_stage: form.current_stage,
      assigned_to_user_id: Number(form.assigned_to_user_id), priority: form.priority, description: form.description,
    } : {
      ...form, client_id: Number(form.client_id), assigned_to_user_id: Number(form.assigned_to_user_id),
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

  const selectClass = fieldClass;
  const label = (text, name, control, required = false) => <label className="block text-sm font-medium text-slate-700">{text}{required && <span className="text-rose-500"> *</span>}{control}</label>;
  const input = (name, props = {}) => <input id={name} name={name} value={form[name] ?? ""} onChange={update} required={props.required} placeholder={props.placeholder} className={fieldClass} />;
  const backUrl = workspaceUrl(organizationId, editing ? `/${caseId}` : "");
  return <section className="mx-auto max-w-5xl">
    <Link to={backUrl} className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-indigo-700"><span aria-hidden="true">←</span> {editing ? "Back to case" : "Back to cases"}</Link>
    <div className="mt-4"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">{organization?.name}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">{editing ? "Edit case" : "Create a case"}</h1><p className="mt-2 text-sm text-slate-500">Keep ownership, authority details and matter status current.</p></div>
    {error && <p role="alert" className="mt-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}
    <form onSubmit={submit} className="mt-6 space-y-5">
      {!editing && <section className={sections}><div className="mb-5 border-b border-slate-100 pb-4"><h2 className="text-sm font-bold uppercase tracking-[0.12em]">Basic information</h2><p className="mt-1 text-xs text-slate-400">Link this matter to an existing organization client.</p></div><div className="grid gap-5 sm:grid-cols-2">
        {label("Client", "client_id", <select id="client_id" name="client_id" value={form.client_id} onChange={update} required className={selectClass}><option value="">Select a client</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.client_name}</option>)}</select>, true)}
        {label("Case number", "case_number", input("case_number", { required: true, placeholder: "e.g. IT-2026-001" }), true)}
      </div><div className="mt-5 grid gap-5 sm:grid-cols-2">{label("Case title", "case_title", input("case_title", { required: true, placeholder: "Brief description of the matter" }), true)}{label("Case type", "case_type", <><input id="case_type" name="case_type" list="case-type-options" value={form.case_type} onChange={update} required placeholder="Income Tax, GST…" className={fieldClass}/><datalist id="case-type-options"><option value="Income Tax"/><option value="GST"/><option value="Corporate Tax"/><option value="TDS"/></datalist></>, true)}</div><div className="mt-5">{label("Assessment year", "assessment_year", input("assessment_year", { required: true, placeholder: "2025-26" }), true)}<p className="mt-1 text-xs text-slate-400">Use the format YYYY-YY.</p></div><div className="mt-5">{label("Description", "description", <textarea id="description" name="description" rows="4" value={form.description} onChange={update} placeholder="Matter background and key details" className={fieldClass}/>)}</div></section>}
      {editing && <section className={sections}><div className="mb-5 border-b border-slate-100 pb-4"><h2 className="text-sm font-bold uppercase tracking-[0.12em]">Case details</h2><p className="mt-1 text-xs text-slate-400">{form.case_title}</p></div><div className="grid gap-5 sm:grid-cols-2">{label("Case title", "case_title", input("case_title", { required: true }), true)}{label("Case type", "case_type", input("case_type", { required: true }), true)}{label("Assessment year", "assessment_year", input("assessment_year", { required: true, placeholder: "2025-26" }), true)}{label("Description", "description", <textarea id="description" name="description" rows="3" value={form.description} onChange={update} className={fieldClass}/>)}</div></section>}
      <section className={sections}><div className="mb-5 border-b border-slate-100 pb-4"><h2 className="text-sm font-bold uppercase tracking-[0.12em]">Authority information</h2><p className="mt-1 text-xs text-slate-400">Record the forum and current procedural stage.</p></div><div className="grid gap-5 sm:grid-cols-2">
        {label("Authority / forum", "authority", <><input id="authority" name="authority" list="authority-options" value={form.authority} onChange={update} required placeholder="e.g. Commissioner of Income Tax (Appeals)" className={fieldClass}/><datalist id="authority-options"><option value="Assessing Officer"/><option value="Commissioner of Income Tax (Appeals)"/><option value="Income Tax Appellate Tribunal"/><option value="High Court"/><option value="GST Appellate Tribunal"/></datalist></>, true)}
        {label("Reference number", "authority_reference", input("authority_reference", { placeholder: "Authority reference (optional)" }))}
        {label("Current stage", "current_stage", <><input id="current_stage" name="current_stage" list="stage-options" value={form.current_stage} onChange={update} required placeholder="Assessment, Appeal…" className={fieldClass}/><datalist id="stage-options"><option value="Assessment"/><option value="Appeal"/><option value="Tribunal"/><option value="High Court"/><option value="Supreme Court"/></datalist></>, true)}
      </div></section>
      <section className={sections}><div className="mb-5 border-b border-slate-100 pb-4"><h2 className="text-sm font-bold uppercase tracking-[0.12em]">Assignment and status</h2><p className="mt-1 text-xs text-slate-400">Choose an active organization member responsible for the matter.</p></div><div className="grid gap-5 sm:grid-cols-2">
        {label("Assigned employee", "assigned_to_user_id", <select id="assigned_to_user_id" name="assigned_to_user_id" value={form.assigned_to_user_id} onChange={update} required className={selectClass}><option value="">Select an employee</option>{members.map((member) => <option key={member.id} value={member.id}>{[member.first_name, member.last_name].filter(Boolean).join(" ") || member.email}</option>)}</select>, true)}
        {label("Priority", "priority", <select id="priority" name="priority" value={form.priority} onChange={update} className={selectClass}><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option></select>)}
        {!editing && label("Status", "status", <select id="status" name="status" value={form.status} onChange={update} className={selectClass}><option value="ACTIVE">Active</option><option value="ON_HOLD">On hold</option><option value="CLOSED">Closed</option></select>)}
      </div></section>
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Link to={backUrl} className="rounded-xl border border-slate-200 px-5 py-3 text-center text-sm font-semibold text-slate-600 hover:bg-slate-50">Cancel</Link><button type="submit" disabled={saving} className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-700 disabled:opacity-60">{saving ? "Saving…" : editing ? "Save changes" : "Create case"}</button></div>
    </form>
  </section>;
}
