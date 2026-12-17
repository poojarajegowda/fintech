import { useEffect, useState } from "react";
import { Link, useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import axiosInstance from "../api/axiosInstance.js";
import SearchableSelect from "../components/SearchableSelect.jsx";
import { caseRequestConfig } from "../utils/caseManagement.js";
import { dateKeyInTimezone, fromOrgDateTimeInput } from "../utils/hearingManagement.js";

const fieldClass = "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";
const labelClass = "block text-sm font-medium text-slate-700";
const today = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; };
const name = (person) => [person?.first_name, person?.last_name].filter(Boolean).join(" ") || person?.email || "Team member";

export default function HearingForm() {
  const { organization, organizationId, workspaceUrl } = useOutletContext();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const caseIdFromQuery = searchParams.get("case_id") || "";
  const [cases, setCases] = useState([]);
  const [members, setMembers] = useState([]);
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [form, setForm] = useState({ case_id: caseIdFromQuery, title: "", date: today(), time: "", authority: "", hearing_mode: "OFFLINE", location: "", meeting_link: "", assigned_to: "", reminder_minutes: "1440", instructions: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const config = { ...caseRequestConfig(organizationId), params: { organization: String(organizationId), status: "ACTIVE", limit: 500 } };
    Promise.all([
      axiosInstance.get("/cases", config),
      axiosInstance.get(`/organizations/${encodeURIComponent(organizationId)}/members`),
      axiosInstance.get("/hearings", { ...caseRequestConfig(organizationId), params: { organization: String(organizationId), limit: 1 } }),
    ]).then(([caseResponse, memberResponse, hearingResponse]) => {
      if (!active) return;
      setCases(caseResponse.data.data || []);
      const self = organization.role === "member";
      const currentUserId = memberResponse.data.currentUserId;
      setMembers((memberResponse.data.data || []).filter(member => member.status === "active" && (!self || member.id === currentUserId)));
      if (self) setForm(current => ({ ...current, assigned_to: String(currentUserId) }));
      const organizationTimezone = hearingResponse.data.timezone || "Asia/Kolkata";
      setTimezone(organizationTimezone);
      setForm((current) => ({ ...current, date: dateKeyInTimezone(new Date(), organizationTimezone) }));
      const initialCase = (caseResponse.data.data || []).find((item) => String(item.id) === String(caseIdFromQuery));
      if (initialCase) setForm((current) => ({ ...current, authority: initialCase.authority || "" }));
    }).catch((requestError) => { if (active) setError(requestError.response?.data?.message || "Could not load cases and employees."); });
    return () => { active = false; };
  }, [organizationId, caseIdFromQuery, organization.role]);

  const setField = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError("");
    if (!form.case_id) { setError("Select a case for this hearing."); setBusy(false); return; }
    if (!form.date || !form.time) { setError("Select the hearing date and time."); setBusy(false); return; }
    try {
      const payload = {
        title: form.title,
        hearing_datetime: fromOrgDateTimeInput(`${form.date}T${form.time}`, timezone),
        authority: form.authority,
        hearing_mode: form.hearing_mode,
        location: form.hearing_mode === "OFFLINE" ? form.location : "",
        meeting_link: form.hearing_mode === "ONLINE" ? form.meeting_link : "",
        assigned_to: Number(form.assigned_to),
        reminder_minutes: form.reminder_minutes,
        instructions: form.instructions,
      };
      const { data } = await axiosInstance.post(`/cases/${encodeURIComponent(form.case_id)}/hearings`, payload, caseRequestConfig(organizationId));
      navigate(workspaceUrl(organizationId, `/hearings/${data.data.id}`), { replace: true, state: { notice: "Hearing scheduled." } });
    } catch (requestError) { setError(requestError.response?.data?.message || "Could not schedule this hearing."); }
    finally { setBusy(false); }
  };

  const cancelUrl = caseIdFromQuery ? workspaceUrl(organizationId, `/${caseIdFromQuery}`) : workspaceUrl(organizationId, "/hearings");
  return <section className="mx-auto max-w-4xl">
    <Link to={workspaceUrl(organizationId, "/hearings")} className="text-sm font-medium text-slate-500 hover:text-indigo-700">← Back to hearings</Link>
    <div className="mt-4"><p className="text-xs font-semibold uppercase tracking-[0.15em] text-indigo-600">{organization?.name}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">Schedule new hearing</h1><p className="mt-2 text-sm text-slate-500">Add a hearing to an existing case.</p></div>
    <form onSubmit={submit} className="mt-6 space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
      {error && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}
      <fieldset><legend className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">Hearing information</legend><div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>Select case <span className="text-rose-500">*</span><select required value={form.case_id} onChange={(event) => { const selected = cases.find((item) => String(item.id) === event.target.value); setForm((current) => ({ ...current, case_id: event.target.value, authority: selected?.authority || "" })); }} className={fieldClass}><option value="">Select a case</option>{cases.filter((item) => !["CLOSED", "ARCHIVED"].includes(item.status)).map((item) => <option key={item.id} value={item.id}>{item.case_number} · {item.client_name} · {item.case_title}</option>)}</select></label>
        <label className={labelClass}>Hearing title <span className="text-rose-500">*</span><input required maxLength="200" value={form.title} onChange={(event) => setField("title", event.target.value)} className={fieldClass} placeholder="e.g. Initial hearing" /></label>
        <label className={labelClass}>Hearing date <span className="text-rose-500">*</span><input required type="date" value={form.date} onChange={(event) => setField("date", event.target.value)} className={fieldClass} /></label>
        <label className={labelClass}>Hearing time <span className="text-rose-500">*</span><input required type="time" value={form.time} onChange={(event) => setField("time", event.target.value)} className={fieldClass} /><span className="mt-1 block text-xs text-slate-400">Times are entered in {timezone}.</span></label>
        <label className={labelClass}>Authority / Forum<input maxLength="200" value={form.authority} onChange={(event) => setField("authority", event.target.value)} className={fieldClass} placeholder="e.g. Income Tax Appellate Tribunal" /></label>
        <label className={labelClass}>Hearing mode<select value={form.hearing_mode} onChange={(event) => setField("hearing_mode", event.target.value)} className={fieldClass}><option value="OFFLINE">Offline</option><option value="ONLINE">Online</option></select></label>
        {form.hearing_mode === "OFFLINE" ? <label className={labelClass}>Hearing location<input maxLength="500" value={form.location} onChange={(event) => setField("location", event.target.value)} className={fieldClass} placeholder="Court / office / venue" /></label> : <label className={labelClass}>Meeting link<input type="url" maxLength="1000" value={form.meeting_link} onChange={(event) => setField("meeting_link", event.target.value)} className={fieldClass} placeholder="https://…" /></label>}
        <div className={labelClass}><span>Assigned employee <span className="text-rose-500">*</span></span><SearchableSelect label="assigned employee" value={form.assigned_to} options={members.map((member) => ({ value: String(member.id), label: `${name(member)} · ${member.email}` }))} onChange={(value) => setField("assigned_to", value)} placeholder="Select employee" /></div>
        <label className={labelClass}>Reminder<select value={form.reminder_minutes} onChange={(event) => setField("reminder_minutes", event.target.value)} className={fieldClass}><option value="">No reminder</option><option value="10080">7 days before</option><option value="1440">1 day before</option><option value="60">1 hour before</option></select><span className="mt-1 block text-xs text-slate-400">Email reminder goes to the assigned employee.</span></label>
      </div></fieldset>
      <label className={labelClass}>Preparation instructions<textarea maxLength="2000" rows="4" value={form.instructions} onChange={(event) => setField("instructions", event.target.value)} className={`${fieldClass} resize-y`} placeholder="Documents to prepare, points to discuss, or other instructions…" /></label>
      <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end"><Link to={cancelUrl} className="rounded-xl border border-slate-200 px-5 py-3 text-center text-sm font-semibold text-slate-600 hover:bg-slate-50">Cancel</Link><button disabled={busy || !cases.length || !members.length} className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">{busy ? "Scheduling…" : "Schedule hearing"}</button></div>
    </form>
  </section>;
}
