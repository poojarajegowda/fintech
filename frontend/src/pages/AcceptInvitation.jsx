import { tagline } from "../brand.js";
import FirmoraLogo from "../components/FirmoraLogo.jsx";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import axiosInstance from "../api/axiosInstance.js";
import FeedbackToast from "../components/FeedbackToast.jsx";

const Icon = ({ children, className = "h-5 w-5" }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    {children}
  </svg>
);

const formatExpiry = (value) => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

const AcceptInvitation = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const navigate = useNavigate();
  const [loadedInvitation, setLoadedInvitation] = useState({ token: "", invitation: null, currentUser: null, error: "" });
  const [isAccepting, setIsAccepting] = useState(false);
  const [error, setError] = useState("");
  const invitation = loadedInvitation.token === token ? loadedInvitation.invitation : null;
  const currentUser = loadedInvitation.token === token ? loadedInvitation.currentUser : null;
  const loadError = loadedInvitation.token === token ? loadedInvitation.error : "";
  const isLoading = Boolean(token) && loadedInvitation.token !== token;
  const returnTo = `/accept-invitation?token=${encodeURIComponent(token)}`;

  useEffect(() => {
    if (!token) return undefined;
    let active = true;

    const loadInvitation = async () => {
      const invitationRequest = axiosInstance.get(`/organizations/invitations/${encodeURIComponent(token)}`);
      const userRequest = axiosInstance.get("/auth/me").catch(() => null);
      const [invitationResult, userRequestResult] = await Promise.allSettled([invitationRequest, userRequest]);

      if (!active) return;
      setLoadedInvitation({
        token,
        invitation: invitationResult.status === "fulfilled" ? invitationResult.value.data.data : null,
        currentUser: userRequestResult.status === "fulfilled" && userRequestResult.value ? userRequestResult.value.data.data : null,
        error: invitationResult.status === "rejected"
          ? invitationResult.reason.response?.data?.message || "This invitation is invalid or has expired."
          : "",
      });
    };

    loadInvitation();
    return () => { active = false; };
  }, [token]);

  const emailMatches = Boolean(currentUser && invitation &&
    currentUser.email?.toLowerCase() === invitation.email.toLowerCase());
  const loginUrl = invitation
    ? `/login?${new URLSearchParams({ email: invitation.email, returnTo })}`
    : `/login?returnTo=${encodeURIComponent(returnTo)}`;
  const signupUrl = invitation
    ? `/signup?${new URLSearchParams({ email: invitation.email, invitationToken: token })}`
    : "/signup";

  const handleAccept = async () => {
    setError("");
    setIsAccepting(true);
    try {
      const { data } = await axiosInstance.post(
        `/organizations/invitations/${encodeURIComponent(token)}/accept`,
      );
      navigate(`/organizations?organization=${encodeURIComponent(data.data.organizationId)}`, {
        replace: true,
        state: { notice: data.message },
      });
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not accept this invitation.");
      setIsAccepting(false);
    }
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f4f6fb] px-4 py-8 sm:px-6 lg:px-8">
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 top-8 h-80 w-80 rounded-full bg-indigo-200/50 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 right-0 h-96 w-96 rounded-full bg-cyan-100/70 blur-3xl" />

      <section className="relative grid w-full max-w-5xl overflow-hidden rounded-[28px] border border-slate-200/80 bg-white shadow-2xl shadow-slate-900/10 lg:min-h-[610px] lg:grid-cols-[0.88fr_1.12fr]">
        <aside className="relative flex min-h-56 flex-col justify-between overflow-hidden bg-[#101a3a] p-7 text-white sm:p-10 lg:min-h-full lg:p-12">
          <div aria-hidden="true" className="absolute -bottom-32 -right-28 h-80 w-80 rounded-full bg-indigo-500/25 blur-3xl" />
          <Link to="/" className="relative inline-flex w-fit items-center gap-3 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300">
            <FirmoraLogo dark />
          </Link>

          <div className="relative my-8 max-w-md lg:my-0">
            <span className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/10 text-cyan-200">
              <Icon className="h-6 w-6"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="m19 8 2 2-4 4-2-2" /></Icon>
            </span>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-200">Firmora invitation</p>
            <h1 className="mt-3 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{tagline}</h1>
            <p className="mt-4 max-w-sm text-sm leading-6 text-slate-300">Join your firm on Firmora to work on cases and track deadlines with your team.</p>
          </div>

          <p className="relative hidden text-xs text-slate-400 lg:block">You’re in control. Membership begins only after you accept.</p>
        </aside>

        <div className="flex items-center px-6 py-9 sm:px-10 lg:px-14 lg:py-12">
          <div className="mx-auto w-full max-w-lg">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">Organization invitation</p>

            {!token ? (
              <div className="mt-3">
                <h2 className="text-3xl font-semibold tracking-tight text-slate-950">Invitation link is missing</h2>
                <p className="mt-3 text-sm leading-6 text-slate-500">Open the complete invitation link from your email.</p>
              </div>
            ) : isLoading ? (
              <div role="status" className="mt-8 flex items-center gap-3 text-sm text-slate-500">
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" />
                Checking your invitation…
              </div>
            ) : invitation ? (
              <>
                <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">You’re invited to join</h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">Review the invitation details below. You’ll join only after signing in with the invited email and accepting.</p>

                <div className="mt-7 rounded-2xl border border-slate-200 bg-slate-50/80 p-5 sm:p-6">
                  <div className="flex items-center gap-4">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-100 text-lg font-bold text-indigo-700">
                      {invitation.organizationName?.trim()?.slice(0, 1)?.toUpperCase() || "O"}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-500">Organization</p>
                      <h3 className="truncate text-lg font-semibold text-slate-950">{invitation.organizationName}</h3>
                    </div>
                  </div>

                  <dl className="mt-5 divide-y divide-slate-200/80 border-t border-slate-200/80">
                    <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                      <dt className="text-sm text-slate-500">Invited by</dt>
                      <dd className="text-sm font-semibold text-slate-800">{invitation.inviterName || "A team member"}</dd>
                    </div>
                    <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                      <dt className="text-sm text-slate-500">Invited email</dt>
                      <dd className="break-all text-sm font-semibold text-slate-800">{invitation.email}</dd>
                    </div>
                    <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                      <dt className="text-sm text-slate-500">Assigned role</dt>
                      <dd><span className="inline-flex rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold capitalize text-indigo-700">{invitation.role}</span></dd>
                    </div>
                  </dl>
                  {formatExpiry(invitation.expiresAt) && <p className="mt-1 text-xs text-slate-400">Invitation expires {formatExpiry(invitation.expiresAt)}</p>}
                </div>

                {currentUser && !emailMatches && (
                  <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
                    Sign in with the invited email to continue.
                  </p>
                )}
                <FeedbackToast message={error} type="error" onDismiss={() => setError("")} />

                {emailMatches ? (
                  <button type="button" onClick={handleAccept} disabled={isAccepting} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:opacity-60">
                    {isAccepting ? "Accepting invitation…" : "Accept Invitation"}
                    {!isAccepting && <span aria-hidden="true">→</span>}
                  </button>
                ) : (
                  <div className="mt-6 space-y-3">
                    <Link to={signupUrl} className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">
                      Sign Up to Join <span aria-hidden="true">→</span>
                    </Link>
                    <Link to={loginUrl} className="flex w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">Log In</Link>
                  </div>
                )}

                {emailMatches && <Link to="/home" state={{ deferInvitation: true }} className="mt-4 block text-center text-sm font-semibold text-indigo-600">Decide later</Link>}
                <p className="mt-5 text-center text-xs leading-5 text-slate-400">This invitation is private to {invitation.email}. Your organization membership stays pending until you accept.</p>
              </>
            ) : (
              <div className="mt-3">
                <h2 className="text-3xl font-semibold tracking-tight text-slate-950">Invitation unavailable</h2>
                {(error || loadError) && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-6 text-rose-700">{error || loadError}</p>}
                <p className="mt-3 text-sm leading-6 text-slate-500">Ask the organization admin to send you a new invitation.</p>
                <Link className="mt-5 block font-semibold text-indigo-600" to="/home">Continue to Firmora →</Link>
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
};

export default AcceptInvitation;
