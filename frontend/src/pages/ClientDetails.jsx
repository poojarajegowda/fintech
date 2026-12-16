import { useEffect, useState } from "react";
import { Link, useLocation, useOutletContext, useParams } from "react-router-dom";
import axiosInstance from "../api/axiosInstance.js";
import { BillingPanel } from "./InvoiceWorkspace.jsx";
import FeedbackToast from "../components/FeedbackToast.jsx";
import { clientRequestConfig, formatClientDate } from "../utils/clientManagement.js";

const Icon = ({ children, className = "h-5 w-5" }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">{children}</svg>
);

const EmptyTab = ({ title, text }) => (
  <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 text-center">
    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-slate-400 shadow-sm"><Icon><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8m-8 4h5" /></Icon></span>
    <h3 className="mt-4 text-sm font-semibold text-slate-800">{title}</h3>
    <p className="mt-1 max-w-md text-sm leading-6 text-slate-500">{text}</p>
  </div>
);

const InfoField = ({ label, value }) => (
  <div className="min-w-0">
    <dt className="text-xs font-medium text-slate-400">{label}</dt>
    <dd className="mt-1 break-words text-sm font-medium text-slate-800">{value || "—"}</dd>
  </div>
);

const ClientDetails = () => {
  const { organization, organizationId, workspaceUrl } = useOutletContext();
  const { clientId } = useParams();
  const location = useLocation();
  const [loadedClient, setLoadedClient] = useState({ key: "", client: null, error: "" });
  const [activeTab, setActiveTab] = useState("Overview");
  const [showTaxIds, setShowTaxIds] = useState(false);
  const [notice, setNotice] = useState(location.state?.notice || "");
  const [actionError, setActionError] = useState("");
  const [isChangingStatus, setIsChangingStatus] = useState(false);
  const requestKey = `${organizationId}:${clientId}`;
  const isLoading = loadedClient.key !== requestKey;
  const client = loadedClient.key === requestKey ? loadedClient.client : null;
  const loadError = loadedClient.key === requestKey ? loadedClient.error : "";

  useEffect(() => {
    let active = true;
    axiosInstance.get(`/clients/${encodeURIComponent(clientId)}`, clientRequestConfig(organizationId))
      .then(({ data }) => {
        if (active) setLoadedClient({ key: requestKey, client: data.data, error: "" });
      })
      .catch((error) => {
        if (active) setLoadedClient({
          key: requestKey,
          client: null,
          error: error.response?.data?.message || "Could not load this client profile.",
        });
      });
    return () => { active = false; };
  }, [clientId, organizationId, requestKey]);

  const handleStatusChange = async () => {
    if (!client) return;
    const archive = client.status === "ACTIVE";
    if (archive && !window.confirm(`Archive ${client.client_name}? Their cases and documents will remain available.`)) return;
    setIsChangingStatus(true);
    setActionError("");
    try {
      const action = archive ? "archive" : "restore";
      const { data } = await axiosInstance.patch(`/clients/${encodeURIComponent(clientId)}/${action}`, {}, clientRequestConfig(organizationId));
      setNotice(data.message);
      const refreshed = await axiosInstance.get(`/clients/${encodeURIComponent(clientId)}`, clientRequestConfig(organizationId));
      setLoadedClient({ key: requestKey, client: refreshed.data.data, error: "" });
    } catch (error) {
      setActionError(error.response?.data?.message || "Could not update this client status.");
    } finally {
      setIsChangingStatus(false);
    }
  };

  const tabs = ["Overview", "Cases", "Documents", "Quotations", "Invoices", "Activity"];
  const editUrl = workspaceUrl(organizationId, `/${clientId}/edit`);

  if (isLoading) return <div role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Loading client profile…</div>;
  if (!client) {
    return <section className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm"><h1 className="text-xl font-semibold text-slate-950">Client profile unavailable</h1><p className="mt-2 text-sm text-slate-500">{loadError || "This client may have been removed or belongs to another organization."}</p><Link to={workspaceUrl(organizationId)} className="mt-5 inline-flex rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white">Back to clients</Link></section>;
  }

  const fieldValue = (value) => value || "—";

  return (
    <section>
      <Link to={workspaceUrl(organizationId)} className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-indigo-700"><span aria-hidden="true">←</span> Back to clients</Link>
      {notice && <FeedbackToast message={notice} type="success" onDismiss={() => setNotice("")} />}
      {actionError && <FeedbackToast message={actionError} type="error" onDismiss={() => setActionError("")} />}

      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-indigo-100 text-lg font-bold text-indigo-700">{client.client_name?.trim()?.slice(0, 1)?.toUpperCase() || "C"}</span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="break-words text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">{client.client_name}</h1>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${client.status === "ACTIVE" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{client.status === "ACTIVE" ? "Active" : "Archived"}</span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-500">
                <span>{client.client_type === "BUSINESS" ? "Business" : "Individual"}</span><span aria-hidden="true">·</span>
                <span>{organization?.name}</span><span aria-hidden="true">·</span>
                <span>Client since {formatClientDate(client.created_at)}</span>
              </div>
            </div>
          </div>
          {client.can_manage && (
            <div className="flex shrink-0 flex-wrap gap-2">
              {client.status === "ACTIVE" && <Link to={editUrl} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"><Icon><path d="m14 4 6 6M4 20l4.5-1 11-11a2.1 2.1 0 0 0-3-3l-11 11L4 20Z" /></Icon>Edit client</Link>}
              <button type="button" onClick={handleStatusChange} disabled={isChangingStatus} className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${client.status === "ACTIVE" ? "border border-rose-200 bg-white text-rose-700 hover:bg-rose-50" : "bg-indigo-600 text-white hover:bg-indigo-700"}`}>
                {isChangingStatus ? "Saving…" : client.status === "ACTIVE" ? "Archive client" : "Restore client"}
              </button>
            </div>
          )}
        </div>

        <div className="mt-7 flex gap-1 overflow-x-auto border-b border-slate-100" role="tablist" aria-label="Client profile sections">
          {tabs.filter(name => organization.role === "owner" || !["Invoices", "Quotations"].includes(name)).map((tab) => <button key={tab} type="button" role="tab" aria-selected={activeTab === tab} onClick={() => setActiveTab(tab)} className={`shrink-0 border-b-2 px-3 py-3 text-sm font-semibold transition ${activeTab === tab ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}>{tab}</button>)}
        </div>

        <div className="pt-6">
          {activeTab === "Overview" && (
            <div className="space-y-5">
              <section className="rounded-2xl border border-slate-100 p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3"><div><h2 className="text-base font-semibold text-slate-900">Basic information</h2><p className="mt-1 text-xs text-slate-400">Client identity and record ownership</p></div><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">{client.client_type === "BUSINESS" ? "Business" : "Individual"}</span></div>
                <dl className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3"><InfoField label="Client name" value={client.client_name} /><InfoField label="Created by" value={client.created_by} /><InfoField label="Created on" value={formatClientDate(client.created_at, true)} /><InfoField label="Last updated" value={formatClientDate(client.updated_at, true)} /></dl>
              </section>

              <div className="grid gap-5 lg:grid-cols-2">
                <section className="rounded-2xl border border-slate-100 p-5 sm:p-6">
                  <h2 className="text-base font-semibold text-slate-900">Contact information</h2>
                  <dl className="mt-5 grid gap-5"><InfoField label="Email address" value={fieldValue(client.email)} /><InfoField label="Mobile number" value={fieldValue(client.phone)} /><InfoField label="Address" value={fieldValue(client.address)} /><div className="grid grid-cols-2 gap-4"><InfoField label="City" value={fieldValue(client.city)} /><InfoField label="State" value={fieldValue(client.state)} /></div><InfoField label="PIN code" value={fieldValue(client.pincode)} /></dl>
                </section>

                <section className="rounded-2xl border border-slate-100 p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-3"><div><h2 className="text-base font-semibold text-slate-900">Tax information</h2><p className="mt-1 text-xs text-slate-400">Encrypted at rest</p></div>{client.can_view_tax && <button type="button" onClick={() => setShowTaxIds((value) => !value)} className="rounded-lg px-2 py-1 text-xs font-semibold text-indigo-600 hover:bg-indigo-50">{showTaxIds ? "Hide details" : "Show details"}</button>}</div>
                  <dl className="mt-5 grid gap-5"><InfoField label="PAN number" value={showTaxIds && client.can_view_tax ? fieldValue(client.pan_number) : client.pan_masked || "—"} />{client.client_type === "BUSINESS" && <InfoField label="GSTIN" value={showTaxIds && client.can_view_tax ? fieldValue(client.gstin) : client.gstin_masked || "—"} />}</dl>
                  <div className="mt-6 rounded-xl bg-indigo-50/70 p-4"><div className="flex items-center gap-2 text-indigo-700"><Icon className="h-4 w-4"><path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></Icon><span className="text-xs font-semibold">Tax data protected</span></div><p className="mt-1 text-xs leading-5 text-indigo-700/80">Only organization members with access to this profile can view these identifiers.</p></div>
                </section>
              </div>

              <section className="rounded-2xl border border-slate-100 p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3"><div><h2 className="text-base font-semibold text-slate-900">Cases</h2><p className="mt-1 text-xs text-slate-400">Associated tax and compliance work</p></div><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{client.case_count || 0}</span></div>
                <p className="mt-5 text-sm text-slate-500">No cases have been linked to this client yet.</p>
              </section>

              {client.notes && <section className="rounded-2xl border border-slate-100 p-5 sm:p-6"><h2 className="text-base font-semibold text-slate-900">Internal notes</h2><p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-600">{client.notes}</p></section>}
            </div>
          )}

          {activeTab === "Cases" && <EmptyTab title="No cases linked" text="Tax cases and compliance matters will appear here when the cases workspace is available." />}
          {activeTab === "Documents" && <EmptyTab title="No documents yet" text="Documents uploaded for this client will be organized here when document management is connected." />}
          {organization.role === "owner" && activeTab === "Quotations" && <EmptyTab title="No quotations yet" text="Client quotations will be available here when the fees workspace is connected." />}
          {organization.role === "owner" && activeTab === "Invoices" && <BillingPanel organizationId={organizationId} clientId={clientId} />}
          {activeTab === "Activity" && (
            client.activity?.length ? (
              <ol className="space-y-0">
                {client.activity.map((event, index) => <li key={event.id} className="relative flex gap-4 pb-6 last:pb-0"><span className="relative flex w-8 shrink-0 justify-center"><span className="z-10 mt-1.5 h-2.5 w-2.5 rounded-full bg-indigo-500 ring-4 ring-indigo-50" />{index !== client.activity.length - 1 && <span className="absolute top-4 h-full w-px bg-slate-200" />}</span><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-800">{event.action === "CREATED" ? "Client profile created" : event.action === "UPDATED" ? "Client details updated" : event.action === "ARCHIVED" ? "Client archived" : "Client restored"}</p><p className="mt-1 text-xs text-slate-500">{event.actor_name} · {formatClientDate(event.created_at, true)}</p>{event.details?.fields?.length > 0 && <p className="mt-1 text-xs text-slate-400">Updated: {event.details.fields.join(", ").replaceAll("_", " ")}</p>}</div></li>)}
              </ol>
            ) : <EmptyTab title="No activity yet" text="Changes to this client profile will be recorded here." />
          )}
        </div>
      </div>
    </section>
  );
};

export default ClientDetails;
