import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axiosInstance from "../api/axiosInstance";

const AcceptInvitation = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const [invitation, setInvitation] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [isLoading, setIsLoading] = useState(Boolean(token));
  const [isAccepting, setIsAccepting] = useState(false);
  const [hasAccepted, setHasAccepted] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const loginUrl = `/login?returnTo=${encodeURIComponent(`/accept-invitation?token=${token}`)}`;

  useEffect(() => {
    if (!token) return undefined;
    let active = true;

    const loadInvitation = async () => {
      const invitationRequest = axiosInstance.get(`/organizations/invitations/${encodeURIComponent(token)}`);
      const userRequest = axiosInstance.get("/auth/me").catch(() => null);
      const [invitationResult, userResult] = await Promise.allSettled([invitationRequest, userRequest]);

      if (!active) return;
      if (invitationResult.status === "fulfilled") {
        setInvitation(invitationResult.value.data.data);
      } else {
        setError(invitationResult.reason.response?.data?.message || "This invitation is invalid or has expired.");
      }
      if (userResult.status === "fulfilled" && userResult.value) {
        setCurrentUser(userResult.value.data.data);
      }
      setIsLoading(false);
    };

    loadInvitation();
    return () => { active = false; };
  }, [token]);

  const handleAccept = async () => {
    setError("");
    setIsAccepting(true);
    try {
      const { data } = await axiosInstance.post(
        `/organizations/invitations/${encodeURIComponent(token)}/accept`,
      );
      setNotice(data.message);
      setHasAccepted(true);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Could not accept this invitation.");
    } finally {
      setIsAccepting(false);
    }
  };

  const emailMatches = currentUser && invitation &&
    currentUser.email?.toLowerCase() === invitation.email.toLowerCase();

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <section className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-900/5 sm:p-10">
        <Link to="/login" className="inline-flex items-center gap-3 rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#101a3a] text-sm font-black text-cyan-300">F</span>
          <span className="font-semibold tracking-tight text-slate-900">Fintech</span>
        </Link>

        {!token ? (
          <div className="mt-8"><h1 className="text-2xl font-semibold tracking-tight">Invitation link is missing</h1><p className="mt-2 text-sm leading-6 text-slate-500">Open the complete invitation link from your email.</p></div>
        ) : isLoading ? (
          <p className="mt-8 text-sm text-slate-500">Loading invitation…</p>
        ) : (
          <div className="mt-8">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">Organization invitation</p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight">{hasAccepted ? "You’re in" : invitation ? `Join ${invitation.organizationName}` : "Invitation unavailable"}</h1>
            {invitation && !hasAccepted && <p className="mt-3 text-sm leading-6 text-slate-500">You were invited as <span className="font-semibold capitalize text-slate-700">{invitation.role}</span> using <span className="font-semibold text-slate-700">{invitation.email}</span>. Accepting adds your account to this organization.</p>}
            {error && <p role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
            {notice && <p role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

            {hasAccepted ? (
              <Link to="/organizations" className="mt-6 inline-flex w-full justify-center rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700">Open organizations</Link>
            ) : invitation && emailMatches ? (
              <button type="button" onClick={handleAccept} disabled={isAccepting} className="mt-6 w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-wait disabled:opacity-60">
                {isAccepting ? "Accepting…" : "Accept invitation"}
              </button>
            ) : invitation && currentUser ? (
              <div className="mt-6 rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">
                You’re signed in as {currentUser.email}. Sign in with the invited email to accept.
                <Link to={loginUrl} className="mt-3 block font-semibold underline underline-offset-4">Use another account</Link>
              </div>
            ) : invitation ? (
              <div className="mt-6 space-y-3">
                <Link to={loginUrl} className="flex w-full justify-center rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700">Sign in to accept</Link>
                <p className="text-center text-sm leading-6 text-slate-500">New to Fintech? <Link to="/signup" className="font-semibold text-indigo-600 underline-offset-4 hover:underline">Create an account</Link>, verify your email, then reopen this invitation link.</p>
              </div>
            ) : null}
          </div>
        )}
      </section>
    </main>
  );
};

export default AcceptInvitation;
