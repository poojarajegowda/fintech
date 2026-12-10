import { useEffect, useState } from "react";
import { Link, useNavigate, useOutletContext, useParams } from "react-router-dom";
import axiosInstance from "../api/axiosInstance.js";
import FeedbackToast from "../components/FeedbackToast.jsx";
import { clientRequestConfig } from "../utils/clientManagement.js";

const inputClass = "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";

const emptyClient = {
  client_type: "INDIVIDUAL",
  client_name: "",
  email: "",
  phone: "",
  pan_number: "",
  gstin: "",
  address: "",
  city: "",
  state: "",
  pincode: "",
  notes: "",
};

const ClientForm = () => {
  const { organization, organizationId, workspaceUrl } = useOutletContext();
  const { clientId } = useParams();
  const navigate = useNavigate();
  const isEditing = Boolean(clientId);
  const [form, setForm] = useState(emptyClient);
  const [recordState, setRecordState] = useState({ key: "", canManage: false, status: "", error: "" });
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const requestKey = `${organizationId}:${clientId || "new"}`;
  const isLoading = isEditing && recordState.key !== requestKey;

  useEffect(() => {
    if (!isEditing) return undefined;
    let active = true;
    axiosInstance.get(`/clients/${encodeURIComponent(clientId)}`, clientRequestConfig(organizationId))
      .then(({ data }) => {
        if (!active) return;
        setForm({
          client_type: data.data.client_type,
          client_name: data.data.client_name || "",
          email: data.data.email || "",
          phone: data.data.phone || "",
          pan_number: data.data.pan_number || "",
          gstin: data.data.gstin || "",
          address: data.data.address || "",
          city: data.data.city || "",
          state: data.data.state || "",
          pincode: data.data.pincode || "",
          notes: data.data.notes || "",
        });
        setRecordState({ key: requestKey, canManage: Boolean(data.data.can_manage), status: data.data.status, error: "" });
      })
      .catch((requestError) => {
        if (!active) return;
        setRecordState({
          key: requestKey,
          canManage: false,
          status: "",
          error: requestError.response?.data?.message || "Could not load this client.",
        });
      });
    return () => { active = false; };
  }, [clientId, isEditing, organizationId, requestKey]);

  const changeField = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setError("");
  };

  const handleTypeChange = (clientType) => {
    setForm((current) => ({ ...current, client_type: clientType, gstin: clientType === "INDIVIDUAL" ? "" : current.gstin }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setIsSaving(true);
    try {
      const result = isEditing
        ? await axiosInstance.put(`/clients/${encodeURIComponent(clientId)}`, form, clientRequestConfig(organizationId))
        : await axiosInstance.post("/clients", form, clientRequestConfig(organizationId));
      const savedClientId = isEditing ? clientId : result.data.data.id;
      navigate(workspaceUrl(organizationId, `/${savedClientId}`), {
        replace: true,
        state: { notice: isEditing ? "Client details updated." : "Client profile created." },
      });
    } catch (requestError) {
      const fieldError = requestError.response?.data?.errors?.[0]?.message;
      setError(fieldError || requestError.response?.data?.message || "Could not save this client.");
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return <div role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Loading client details…</div>;
  }

  if (isEditing && (!recordState.canManage || recordState.status !== "ACTIVE")) {
    return (
      <section className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
        {recordState.error && <FeedbackToast message={recordState.error} type="error" onDismiss={() => setRecordState((current) => ({ ...current, error: "" }))} />}
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">Client profile</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950">Client details can’t be edited</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">You need access to manage this client, and archived profiles must be restored before editing.</p>
        <Link to={workspaceUrl(organizationId, `/${clientId}`)} className="mt-5 inline-flex rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700">Return to client</Link>
      </section>
    );
  }

  const listUrl = workspaceUrl(organizationId);

  return (
    <section className="mx-auto max-w-4xl">
      <Link to={listUrl} className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-indigo-700"><span aria-hidden="true">←</span> Back to clients</Link>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">{organization?.name || "Organization"}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">{isEditing ? "Edit client" : "Add new client"}</h1>
          <p className="mt-2 text-sm leading-6 text-slate-500">Keep client information in one secure organization-owned profile.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="space-y-8 p-5 sm:p-8">
          <section aria-labelledby="basic-information-heading">
            <div className="mb-5 border-b border-slate-100 pb-4">
              <h2 id="basic-information-heading" className="text-sm font-bold uppercase tracking-[0.12em] text-slate-800">Basic information</h2>
              <p className="mt-1 text-xs text-slate-400">Start with the client type and name.</p>
            </div>
            <fieldset>
              <legend className="text-sm font-medium text-slate-700">Client type</legend>
              <div role="radiogroup" aria-label="Client type" className="mt-2 grid max-w-md grid-cols-2 gap-3">
                {[{ value: "INDIVIDUAL", label: "Individual" }, { value: "BUSINESS", label: "Business" }].map((item) => (
                  <button key={item.value} type="button" aria-pressed={form.client_type === item.value} onClick={() => handleTypeChange(item.value)} className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${form.client_type === item.value ? "border-indigo-500 bg-indigo-50 text-indigo-700 ring-2 ring-indigo-500/10" : "border-slate-200 text-slate-600 hover:border-slate-300"}`}>
                    {item.label}
                  </button>
                ))}
              </div>
            </fieldset>
            <label htmlFor="client_name" className="mt-5 block text-sm font-medium text-slate-700">{form.client_type === "BUSINESS" ? "Business name" : "Client name"}<span className="ml-1 text-rose-500">*</span>
              <input id="client_name" name="client_name" required maxLength={200} autoComplete="organization" placeholder={form.client_type === "BUSINESS" ? "Enter business name" : "Enter client name"} value={form.client_name} onChange={changeField} className={inputClass} />
            </label>
          </section>

          <section aria-labelledby="contact-information-heading">
            <div className="mb-5 border-b border-slate-100 pb-4">
              <h2 id="contact-information-heading" className="text-sm font-bold uppercase tracking-[0.12em] text-slate-800">Contact information</h2>
              <p className="mt-1 text-xs text-slate-400">Use the client’s preferred contact details.</p>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <label htmlFor="email" className="text-sm font-medium text-slate-700">Email address
                <input id="email" name="email" type="email" autoComplete="email" maxLength={254} placeholder="name@example.com" value={form.email} onChange={changeField} className={inputClass} />
              </label>
              <label htmlFor="phone" className="text-sm font-medium text-slate-700">Mobile number
                <input id="phone" name="phone" type="tel" autoComplete="tel" maxLength={25} placeholder="+91 98765 43210" value={form.phone} onChange={changeField} className={inputClass} />
              </label>
            </div>
          </section>

          <section aria-labelledby="tax-information-heading">
            <div className="mb-5 border-b border-slate-100 pb-4">
              <h2 id="tax-information-heading" className="text-sm font-bold uppercase tracking-[0.12em] text-slate-800">Tax information</h2>
              <p className="mt-1 text-xs text-slate-400">Tax identifiers are encrypted before they are stored.</p>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <label htmlFor="pan_number" className="text-sm font-medium text-slate-700">PAN number <span className="font-normal text-slate-400">(optional)</span>
                <input id="pan_number" name="pan_number" autoCapitalize="characters" maxLength={10} placeholder="ABCDE1234F" value={form.pan_number} onChange={changeField} className={inputClass} />
              </label>
              {form.client_type === "BUSINESS" && <label htmlFor="gstin" className="text-sm font-medium text-slate-700">GSTIN <span className="font-normal text-slate-400">(optional)</span>
                <input id="gstin" name="gstin" autoCapitalize="characters" maxLength={15} placeholder="22AAAAA0000A1Z5" value={form.gstin} onChange={changeField} className={inputClass} />
              </label>}
            </div>
          </section>

          <section aria-labelledby="address-heading">
            <div className="mb-5 border-b border-slate-100 pb-4">
              <h2 id="address-heading" className="text-sm font-bold uppercase tracking-[0.12em] text-slate-800">Address</h2>
              <p className="mt-1 text-xs text-slate-400">Add the client’s registered or preferred address.</p>
            </div>
            <div className="space-y-5">
              <label htmlFor="address" className="block text-sm font-medium text-slate-700">Address
                <textarea id="address" name="address" rows={2} maxLength={500} placeholder="Street, building, area" value={form.address} onChange={changeField} className={`${inputClass} resize-y`} />
              </label>
              <div className="grid gap-5 sm:grid-cols-3">
                <label htmlFor="city" className="text-sm font-medium text-slate-700">City
                  <input id="city" name="city" maxLength={120} placeholder="City" value={form.city} onChange={changeField} className={inputClass} />
                </label>
                <label htmlFor="state" className="text-sm font-medium text-slate-700">State
                  <input id="state" name="state" maxLength={120} placeholder="State" value={form.state} onChange={changeField} className={inputClass} />
                </label>
                <label htmlFor="pincode" className="text-sm font-medium text-slate-700">PIN code
                  <input id="pincode" name="pincode" inputMode="numeric" maxLength={6} placeholder="6-digit PIN" value={form.pincode} onChange={changeField} className={inputClass} />
                </label>
              </div>
            </div>
          </section>

          <section aria-labelledby="notes-heading">
            <div className="mb-5 border-b border-slate-100 pb-4">
              <h2 id="notes-heading" className="text-sm font-bold uppercase tracking-[0.12em] text-slate-800">Notes</h2>
              <p className="mt-1 text-xs text-slate-400">Keep internal context for your organization’s team.</p>
            </div>
            <label htmlFor="notes" className="block text-sm font-medium text-slate-700">Internal notes
              <textarea id="notes" name="notes" rows={4} maxLength={5000} placeholder="Add useful context about this client…" value={form.notes} onChange={changeField} className={`${inputClass} resize-y`} />
            </label>
          </section>
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-4 sm:flex-row sm:justify-end sm:px-8">
          <Link to={isEditing ? workspaceUrl(organizationId, `/${clientId}`) : workspaceUrl(organizationId)} className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-center text-sm font-semibold text-slate-600 transition hover:bg-slate-50">Cancel</Link>
          <button type="submit" disabled={isSaving || (isEditing && !recordState.canManage)} className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/15 transition hover:bg-indigo-700 disabled:cursor-wait disabled:opacity-60">
            {isSaving ? "Saving client…" : isEditing ? "Save changes" : "Save client"}
          </button>
        </div>
      </form>

      {error && <FeedbackToast message={error} type="error" onDismiss={() => setError("")} />}
    </section>
  );
};

export default ClientForm;
