import axios from "axios";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

const inputClassName =
  "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";

const Signup = () => {
  const [formData, setFormData] = useState({
    first_name: "",
    last_name: "",
    email: "",
    password: "",
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isVerified = searchParams.get("verified") === "true";

  useEffect(() => {
    if (isVerified) {
      const timer = setTimeout(() => navigate("/login"), 2000);
      return () => clearTimeout(timer);
    }
  }, [isVerified, navigate]);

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
      const result = await axios.post(
        "http://localhost:3000/auth/signup",
        formData,
      );
      setMessage(result.data?.message || "Please check your email to continue.");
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

  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-[#f5f7fb] px-4 py-8 sm:px-6 lg:px-8">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-32 top-12 h-72 w-72 rounded-full bg-indigo-200/40 blur-3xl" />
        <div className="absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-cyan-100/60 blur-3xl" />
      </div>

      <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-6xl items-center justify-center">
        <div className="grid w-full overflow-hidden rounded-[2rem] border border-white/80 bg-white shadow-[0_30px_100px_-40px_rgba(30,41,90,0.3)] lg:min-h-[690px] lg:grid-cols-[0.92fr_1.08fr]">
          <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#101a3a] p-10 text-white lg:flex xl:p-14">
            <div aria-hidden="true" className="absolute -right-28 top-20 h-80 w-80 rounded-full border border-white/10" />
            <div aria-hidden="true" className="absolute -right-12 top-36 h-64 w-64 rounded-full border border-white/10" />
            <div aria-hidden="true" className="absolute -bottom-36 -left-24 h-96 w-96 rounded-full bg-indigo-500/20 blur-3xl" />

            <Link to="/signup" className="relative inline-flex w-fit items-center gap-3 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-300 text-sm font-black text-[#101a3a]">F</span>
              <span className="text-lg font-semibold tracking-tight">Fintech</span>
            </Link>

            <div className="relative max-w-md py-12">
              <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-cyan-100">
                <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" />
                Your money, moving forward
              </p>
              <h2 className="text-4xl font-semibold leading-[1.12] tracking-tight xl:text-5xl">
                A clearer start to your financial journey.
              </h2>
              <p className="mt-5 max-w-sm text-base leading-7 text-slate-300">
                Create your account in a few steps. We’ll send you an email to verify it before you sign in.
              </p>

              <div className="mt-10 rounded-2xl border border-white/10 bg-white/[0.06] p-5 backdrop-blur-sm">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-300/15 text-cyan-200" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" stroke="currentColor" strokeWidth="1.8">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 3 5 6v5c0 4.3 2.9 8.1 7 9.5 4.1-1.4 7-5.2 7-9.5V6l-7-3Z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="m9 12 2 2 4-4" />
                    </svg>
                  </span>
                  <div>
                    <p className="text-sm font-semibold">A secure first step</p>
                    <p className="mt-1 text-xs text-slate-300">Your password is protected, and email verification helps confirm your account.</p>
                  </div>
                </div>
              </div>
            </div>

            <p className="relative text-xs text-slate-400">A better way to begin.</p>
          </aside>

          <section className="flex items-center justify-center px-6 py-10 sm:px-12 lg:px-12 xl:px-20">
            <div className="w-full max-w-md">
              <Link to="/signup" className="mb-10 inline-flex items-center gap-2 rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600 lg:hidden">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#101a3a] text-sm font-black text-cyan-300">F</span>
                <span className="font-semibold tracking-tight text-slate-900">Fintech</span>
              </Link>

              <div className="mb-8">
                <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">Create an account</p>
                <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Your next chapter starts here.</h1>
                <p className="mt-3 text-sm leading-6 text-slate-500">Add your details below to get started. It only takes a minute.</p>
              </div>

              {isVerified && (
                <div role="status" className="mb-6 flex gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                  <span aria-hidden="true">✓</span>
                  <p>Email verified successfully. Taking you to login…</p>
                </div>
              )}

              <form className="space-y-5" onSubmit={handleSignup}>
                <div className="grid gap-5 sm:grid-cols-2">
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
                  <input id="email" type="email" name="email" autoComplete="email" required placeholder="you@gmail.com" value={formData.email} onChange={handleChange} aria-describedby="email-hint" className={inputClassName} />
                  <p id="email-hint" className="mt-2 text-xs text-slate-500">Use a Gmail address to create your account.</p>
                </div>

                <div>
                  <label htmlFor="password" className="text-sm font-medium text-slate-700">Password</label>
                  <input id="password" type="password" name="password" autoComplete="new-password" required minLength={8} placeholder="Create a strong password" value={formData.password} onChange={handleChange} aria-describedby="password-hint" className={inputClassName} />
                  <p id="password-hint" className="mt-2 text-xs leading-5 text-slate-500">At least 8 characters, with uppercase and lowercase letters, a number, and a symbol.</p>
                </div>

                {message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p>}
                {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

                <button type="submit" disabled={isSubmitting} className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:opacity-70">
                  {isSubmitting ? "Creating your account…" : "Create account"}
                  {!isSubmitting && <span aria-hidden="true">→</span>}
                </button>
              </form>

              <p className="mt-7 text-center text-sm text-slate-500">
                Already have an account?{" "}
                <Link to="/login" className="font-semibold text-indigo-600 underline-offset-4 hover:underline focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">Sign in</Link>
              </p>
              <p className="mt-8 text-center text-xs leading-5 text-slate-400">By creating an account, you’ll receive an email with a link to verify your address.</p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
};

export default Signup;
