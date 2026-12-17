import caseIllustration from "../assets/firmora-case.svg";
import { tagline } from "../brand.js";
import FirmoraLogo from "../components/FirmoraLogo.jsx";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axiosInstance from "../api/axiosInstance.js";
import FeedbackToast from "../components/FeedbackToast.jsx";


const inputClassName =
  "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";

const Signup = () => {
  const [searchParams] = useSearchParams();
  const invitationToken = searchParams.get("invitationToken") || "";
  const invitedEmail = searchParams.get("email") || "";
  const [formData, setFormData] = useState({
    first_name: "",
    last_name: "",
    email: invitedEmail,
    password: "",
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);


  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSignup = async (event) => {
    event.preventDefault();
    setMessage("");
    setError("");
    setIsSubmitting(true);

    try {
      await axiosInstance.post("/auth/signup", {
        ...formData,
        ...(invitationToken ? { invitation_token: invitationToken } : {}),
      });
      setMessage(invitationToken
        ? "Account created. Verify your email, then sign in to accept your invitation."
        : "Verify your email, then sign in to choose a workspace or join your team.");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          err.response?.data?.errors?.[0]?.message ||
          "Signup failed. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (message) {
    const params = new URLSearchParams({ email: formData.email });
    if (invitationToken) params.set("returnTo", `/accept-invitation?token=${invitationToken}`);
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 p-5">
        <section className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-lg">
          <FirmoraLogo />
          <h1 className="mt-8 text-3xl font-bold text-slate-950">Check your inbox</h1>
          <p className="mt-4 break-words text-slate-700">We sent a verification link to <strong>{formData.email}</strong>.</p>
          <p className="mt-3 text-sm leading-6 text-slate-600">{message}</p>
          <Link className="mt-7 inline-block font-semibold text-indigo-600" to={`/login?${params}`}>Already verified? Sign in →</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-5xl items-center justify-center">
        <div className="grid w-full overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5 lg:min-h-[640px] lg:grid-cols-[0.9fr_1.1fr]">
          <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#101a3a] p-10 text-white lg:flex xl:p-12">
            <div aria-hidden="true" className="absolute -bottom-32 -right-28 h-80 w-80 rounded-full bg-indigo-500/20 blur-3xl" />

            <Link to="/signup" className="relative inline-flex w-fit items-center gap-3 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300">
              <FirmoraLogo dark />
            </Link>

            <img
              src={caseIllustration}
              alt=""
              width="360"
              height="250"
              className="relative my-5 w-full max-w-[340px] self-center"
            />

            <div className="relative max-w-md">
              <p className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-cyan-200">Practice management for CA firms</p>
              <h2 className="text-4xl font-semibold leading-[1.12] tracking-tight xl:text-[2.75rem]">
                {tagline}
              </h2>
              <p className="mt-5 max-w-sm text-base leading-7 text-slate-300">
                Create or join a firm on Firmora to manage clients, assign cases and track deadlines with your team.
              </p>
            </div>
          </aside>

          <section className="flex items-center justify-center px-6 py-10 sm:px-12 lg:px-12 xl:px-16">
            <div className="w-full max-w-md">
              <Link to="/signup" className="mb-10 inline-flex flex-col items-start gap-2 rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600 lg:hidden">
                <FirmoraLogo />
              </Link>

              <div className="mb-7">
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">Get started</p>
                <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Create your account</h1>
                <p className="mt-2 text-sm leading-6 text-slate-500">Enter your details to get started.</p>
              </div>

              <form className="space-y-4" onSubmit={handleSignup}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="first_name" className="text-sm font-medium text-slate-700">First name</label>
                    <input id="first_name" type="text" name="first_name" autoComplete="given-name" required placeholder="e.g. Alex" value={formData.first_name} onChange={handleChange} className={inputClassName} />
                  </div>
                  <div>
                    <label htmlFor="last_name" className="text-sm font-medium text-slate-700">Last name</label>
                    <input id="last_name" type="text" name="last_name" autoComplete="family-name" required placeholder="e.g. Morgan" value={formData.last_name} onChange={handleChange} className={inputClassName} />
                  </div>
                </div>

                <div>
                  <label htmlFor="email" className="text-sm font-medium text-slate-700">Email address</label>
                  <input id="email" type="email" name="email" autoComplete="email" required readOnly={Boolean(invitationToken)} placeholder="you@gmail.com" value={formData.email} onChange={handleChange} aria-describedby="email-hint" className={`${inputClassName} ${invitationToken ? "cursor-not-allowed bg-slate-50 text-slate-500" : ""}`} />
                  <p id="email-hint" className="mt-2 text-xs text-slate-500">{invitationToken ? "This invitation is addressed to this email and cannot be changed." : "Use a Gmail address to create your account."}</p>
                </div>

                <div>
                  <label htmlFor="password" className="text-sm font-medium text-slate-700">Password</label>
                  <input id="password" type="password" name="password" autoComplete="new-password" required minLength={8} placeholder="Create a strong password" value={formData.password} onChange={handleChange} aria-describedby="password-hint" className={inputClassName} />
                  <p id="password-hint" className="mt-2 text-xs leading-5 text-slate-500">At least 8 characters, with uppercase and lowercase letters, a number, and a symbol.</p>
                </div>

                <button type="submit" disabled={isSubmitting} className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:opacity-70">
                  {isSubmitting ? "Creating your account…" : "Create account"}
                  {!isSubmitting && <span aria-hidden="true">→</span>}
                </button>
              </form>

              <p className="mt-7 text-center text-sm text-slate-500">
                Already have an account?{" "}
                <Link to={invitationToken ? `/login?email=${encodeURIComponent(invitedEmail)}&returnTo=${encodeURIComponent(`/accept-invitation?token=${invitationToken}`)}` : "/login"} className="font-semibold text-indigo-600 underline-offset-4 hover:underline focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">Sign in</Link>
              </p>
              <p className="mt-8 text-center text-xs leading-5 text-slate-400">By creating an account, you’ll receive an email with a link to verify your address.</p>
            </div>
          </section>
        </div>
      </div>
      <FeedbackToast message={error} type="error" onDismiss={() => setError("")} />
    </main>
  );
};

export default Signup;
