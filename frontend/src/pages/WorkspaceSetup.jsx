import { useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import api from "../api/axiosInstance.js";
import FirmoraLogo from "../components/FirmoraLogo.jsx";

const primary = "rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50";
const secondary = "text-sm font-semibold text-indigo-700 hover:underline disabled:opacity-50";

export function PendingInvitations({ invitations, onJoined }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const accept = async ({ id, revision }) => {
    setBusy(id);
    setError("");
    try {
      const { data } = await api.post(`/organizations/pending/${id}/accept`, { revision });
      onJoined(data.data.organizationId, id);
    } catch (err) {
      setError(err.response?.data?.message || "Could not accept this invitation. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  if (!invitations.length) return null;
  return (
    <section className="mx-auto mt-6 max-w-xl space-y-3 text-left">
      <h2 className="text-sm font-semibold text-slate-700">Pending invitations</h2>
      {invitations.map(invite => (
        <div key={invite.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-200 bg-indigo-50 p-5">
          <div className="min-w-0 break-words">
            <h3 className="font-bold text-slate-950">{invite.name}</h3>
            <p className="mt-1 text-sm text-slate-600">Invited by {invite.inviter} · <span className="capitalize">{invite.role}</span></p>
          </div>
          <button className={primary} disabled={busy !== null} onClick={() => accept(invite)}>
            {busy === invite.id ? "Joining…" : "Accept invitation"}
          </button>
        </div>
      ))}
      {error && <p role="alert" className="text-sm text-rose-700">{error} <button className={secondary} onClick={() => window.location.reload()}>Refresh invitations</button></p>}
    </section>
  );
}

function Setup({ account, finish }) {
  const { state } = useLocation();
  const [step, setStep] = useState(account.invitations.length && !state?.deferInvitation ? "invited" : "choose");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const submit = async (mode) => {
    setBusy(true);
    setError("");
    try {
      if (mode === "logout") {
        await api.post("/auth/logout");
        navigate("/login", { replace: true });
        return;
      }
      const { data } = await api.post("/organizations/onboarding", { mode, name: name.trim() });
      finish(data.data.id, mode);
    } catch (err) {
      setError(err.response?.data?.message || "Could not continue. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f5fc] p-4 sm:p-8">
      <section className="w-full max-w-3xl rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-xl shadow-indigo-950/5 sm:p-12">
        <FirmoraLogo />
        <p className="mt-8 text-xs font-semibold uppercase tracking-widest text-indigo-600">Welcome, {account.firstName}</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-950">
          {step === "invited" ? "Join your team" : step === "choose" ? "How will you use Firmora?" : "Create your organization"}
        </h1>
        <p className="mt-3 break-words text-sm text-slate-500">Signed in as {account.email}</p>
        {step === "invited" ? (
          <>
            <PendingInvitations invitations={account.invitations} onJoined={(id, inviteId) => finish(id, "joined", inviteId)} />
            <button className={secondary + " mt-6"} onClick={() => setStep("choose")}>Set up my own workspace instead</button>
            <p className="mt-2 text-xs text-slate-500">You can accept these invitations later from Home.</p>
          </>
        ) : step === "choose" ? (
          <div className="mt-8 grid gap-4 text-left sm:grid-cols-2">
            {[
              ["personal", "For personal use", "Manage your own clients, cases and deadlines in a private workspace.", "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0"],
              ["organization", "Create an organization", "Set up your firm, invite colleagues and assign work to your team.", "M3 21h18M5 21V4h10v17m0-12h5v12M9 8h2m-2 4h2m-2 4h2"],
            ].map(([mode, title, description, path]) => (
              <button key={mode} disabled={busy} onClick={() => mode === "personal" ? submit(mode) : setStep(mode)}
                className="group rounded-2xl border border-slate-200 p-6 text-left transition hover:border-indigo-400 hover:bg-indigo-50/50 focus-visible:outline-indigo-600 disabled:opacity-50">
                <span className="mb-5 flex items-center justify-between text-indigo-600" aria-hidden="true">
                  <svg className="h-12 w-12 rounded-xl bg-indigo-50 p-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d={path}/></svg>
                  <span className="text-xl transition group-hover:translate-x-1">→</span>
                </span>
                <span className="block font-bold text-slate-950">{title}</span>
                <span className="mt-2 block text-sm leading-6 text-slate-600">{description}</span>
              </button>
            ))}
          </div>
        ) : (
          <form className="mx-auto mt-8 max-w-sm text-left" onSubmit={event => { event.preventDefault(); submit("organization"); }}>
            <label className="text-sm font-semibold text-slate-800">Organization name
              <input required maxLength={150} value={name} onChange={event => setName(event.target.value)} placeholder="e.g. PCRC & Associates" className="mt-2 w-full rounded-xl border border-slate-300 p-3 font-normal focus:outline-indigo-600"/>
            </label>
            <button disabled={busy || !name.trim()} className={primary + " mt-5 w-full"}>{busy ? "Creating…" : "Create organization"}</button>
          </form>
        )}
        {error && <p role="alert" className="mt-4 text-sm text-rose-700">{error}</p>}
        <div className="mt-8 flex justify-center gap-6 border-t border-slate-100 pt-5">
          {(step === "organization" || (step === "choose" && account.invitations.length > 0)) &&
            <button disabled={busy} className={secondary} onClick={() => { setError(""); setStep(step === "organization" ? "choose" : "invited"); }}>Back</button>}
          <button disabled={busy} className="text-sm text-slate-500 hover:underline" onClick={() => submit("logout")}>Sign out</button>
        </div>
      </section>
    </main>
  );
}

export default function WorkspaceSetup() {
  const [account, setAccount] = useState(null);
  const [error, setError] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    const controller = new AbortController();
    api.get("/organizations/onboarding", { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) setAccount(data.data);
    }).catch(err => {
      if (controller.signal.aborted) return;
      if ([401, 403].includes(err.response?.status)) navigate("/login", { replace: true });
      else setError(true);
    });
    return () => controller.abort();
  }, [navigate]);

  if (error) return <p role="alert" className="p-10 text-center">Could not load your workspace. <button className={secondary} onClick={() => window.location.reload()}>Retry</button></p>;
  if (!account) return <p role="status" className="p-10 text-center text-slate-500">Loading your workspace…</p>;
  const finish = (id, mode, inviteId) => {
    setAccount({ ...account, required: false, invitations: account.invitations.filter(i => i.id !== inviteId) });
    navigate(mode === "personal" ? "/home" : `/organizations?organization=${id}`, { replace: true });
  };
  if (account.required) return <Setup account={account} finish={finish} />;
  return <Outlet context={{ invitations: account.invitations, onJoined: (id, inviteId) => finish(id, "joined", inviteId) }} />;
}
