import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import axiosInstance from "../api/axiosInstance.js";


const inputClassName =
  "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";

const Login = () => {
  const location = useLocation();
  const [formData, setFormData] = useState(() => ({
    email: new URLSearchParams(location.search).get("email") || "",
    password: "",
  }));
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((previous) => ({ ...previous, [name]: value }));
    setError("");
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      await axiosInstance.post("/auth/login", formData);
      const returnTo = new URLSearchParams(location.search).get("returnTo");
      const safeReturnTo =
        returnTo?.startsWith("/") && !returnTo.startsWith("//")
          ? returnTo
          : "/home";
      navigate(safeReturnTo, { replace: true });
    } catch (err) {
      setError(
        err.response?.data?.message || "Login failed. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-5xl items-center justify-center">
        <div className="grid w-full overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5 lg:min-h-[640px] lg:grid-cols-[0.9fr_1.1fr]">
          <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#101a3a] p-10 text-white lg:flex xl:p-12">
            <div
              aria-hidden="true"
              className="absolute -bottom-32 -right-28 h-80 w-80 rounded-full bg-indigo-500/20 blur-3xl"
            />

            <Link
              to="/signup"
              className="relative inline-flex w-fit items-center gap-3 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-300 text-sm font-black text-[#101a3a]">
                F
              </span>
              <span className="text-lg font-semibold tracking-tight">
                Fintech
              </span>
            </Link>

            <div className="relative max-w-md py-12">
              <p className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-cyan-200">
                Your money, moving forward
              </p>
              <h2 className="text-4xl font-semibold leading-[1.12] tracking-tight xl:text-[2.75rem]">
                Good to have you back.
              </h2>
              <p className="mt-5 max-w-sm text-base leading-7 text-slate-300">
                Sign in to see your accounts and pick up where you left off.
              </p>
            </div>

            <p className="relative text-xs text-slate-400">
              Your finances, all in one place.
            </p>
          </aside>

          <section className="flex items-center justify-center px-6 py-10 sm:px-12 lg:px-12 xl:px-16">
            <div className="w-full max-w-md">
              <Link
                to="/signup"
                className="mb-10 inline-flex items-center gap-2 rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600 lg:hidden"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#101a3a] text-sm font-black text-cyan-300">
                  F
                </span>
                <span className="font-semibold tracking-tight text-slate-900">
                  Fintech
                </span>
              </Link>

              <div className="mb-7">
                <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">
                  Welcome back
                </p>
                <h1 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
                  Sign in to your account
                </h1>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  Enter your email and password to continue.
                </p>
              </div>

              <form className="space-y-5" onSubmit={handleLogin}>
                <div>
                  <label
                    htmlFor="email"
                    className="text-sm font-medium text-slate-700"
                  >
                    Email address
                  </label>
                  <input
                    id="email"
                    type="email"
                    name="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck="false"
                    required
                    placeholder="you@example.com"
                    value={formData.email}
                    onChange={handleChange}
                    aria-invalid={Boolean(error)}
                    className={`mt-2 ${inputClassName}`}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor="password"
                      className="text-sm font-medium text-slate-700"
                    >
                      Password
                    </label>
                    <Link
                      to="/forgot-password"
                      className="text-xs font-semibold text-indigo-600 underline-offset-4 hover:underline focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <div
                    className={`mt-2 flex w-full items-center overflow-hidden rounded-xl border bg-white shadow-sm transition focus-within:ring-4 ${
                      error
                        ? "border-rose-300 focus-within:border-rose-500 focus-within:ring-rose-500/10"
                        : "border-slate-200 hover:border-slate-300 focus-within:border-indigo-500 focus-within:ring-indigo-500/10"
                    }`}
                  >
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      name="password"
                      autoComplete="current-password"
                      required
                      placeholder="Enter your password"
                      value={formData.password}
                      onChange={handleChange}
                      aria-invalid={Boolean(error)}
                      aria-describedby={error ? "login-error" : undefined}
                      className="min-w-0 flex-1 bg-transparent px-4 py-3 text-sm text-slate-900 outline-none placeholder:text-slate-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((visible) => !visible)}
                      aria-pressed={showPassword}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="inline-flex w-12 shrink-0 items-center justify-center self-stretch text-slate-500 transition hover:text-indigo-600 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-indigo-600"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="h-5 w-5"
                        aria-hidden="true"
                      >
                        {showPassword ? (
                          <>
                            <path d="m3 3 18 18" />
                            <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                            <path d="M9.9 5.1A11.4 11.4 0 0 1 12 4.9c6.3 0 9.8 7.1 9.8 7.1a17.4 17.4 0 0 1-3.2 3.9M6.6 6.6C3.7 8.2 2.3 12 2.3 12s3.5 7.1 9.7 7.1c1.1 0 2.1-.2 3-.6" />
                          </>
                        ) : (
                          <>
                            <path d="M2.3 12s3.5-7.1 9.7-7.1 9.8 7.1 9.8 7.1-3.5 7.1-9.8 7.1S2.3 12 2.3 12Z" />
                            <circle cx="12" cy="12" r="3" />
                          </>
                        )}
                      </svg>
                    </button>
                  </div>
                </div>

                {error && (
                  <p
                    id="login-error"
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-wait disabled:opacity-70"
                >
                  {isSubmitting ? "Signing you in…" : "Sign in"}
                  {!isSubmitting && <span aria-hidden="true">→</span>}
                </button>
              </form>

              <p className="mt-7 text-center text-sm text-slate-500">
                Don&apos;t have an account?{" "}
                <Link
                  to="/signup"
                  className="font-semibold text-indigo-600 underline-offset-4 hover:underline focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                >
                  Create account
                </Link>
              </p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
};

export default Login;
