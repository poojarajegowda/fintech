import axios from "axios";
import { useState } from "react";
import { Link } from "react-router-dom";

const inputClassName =
  "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";

const ForgotPassword = () => {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [requestComplete, setRequestComplete] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      await axios.post("http://localhost:3000/auth/forgotPassword", { email });
      setRequestComplete(true);
    } catch (err) {
      if (err.response?.status === 404) {
        setRequestComplete(true);
      } else {
        setError(
          err.response?.data?.message ||
            "We couldn’t process your request right now. Please try again.",
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-5xl items-center justify-center">
        <div className="grid w-full overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5 lg:min-h-[560px] lg:grid-cols-[0.9fr_1.1fr]">
          <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#101a3a] p-10 text-white lg:flex xl:p-12">
            <div
              aria-hidden="true"
              className="absolute -bottom-32 -right-28 h-80 w-80 rounded-full bg-indigo-500/20 blur-3xl"
            />
            <Link
              to="/login"
              className="relative inline-flex w-fit items-center gap-3 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-300 text-sm font-black text-[#101a3a]">
                F
              </span>
              <span className="text-lg font-semibold tracking-tight">Fintech</span>
            </Link>
            <div className="relative max-w-md py-12">
              <p className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-cyan-200">
                Account recovery
              </p>
              <h1 className="text-4xl font-semibold leading-[1.12] tracking-tight xl:text-[2.75rem]">
                We’ll help you get back in.
              </h1>
              <p className="mt-5 max-w-sm text-base leading-7 text-slate-300">
                Request a secure link to choose a new password.
              </p>
            </div>
            <p className="relative text-xs text-slate-400">
              Reset links expire after 15 minutes.
            </p>
          </aside>

          <section className="flex items-center justify-center px-6 py-10 sm:px-12 lg:px-12 xl:px-16">
            <div className="w-full max-w-md">
              <Link
                to="/login"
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
                  Forgot password
                </p>
                <h2 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
                  Reset your password
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  Enter the email address for your account. We’ll send a reset
                  link if it’s registered.
                </p>
              </div>

              {requestComplete ? (
                <div
                  role="status"
                  className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-800"
                >
                  If an account exists for that email, reset instructions have
                  been sent. Check your inbox and spam folder.
                </div>
              ) : (
                <form className="space-y-5" onSubmit={handleSubmit}>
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
                      value={email}
                      onChange={(event) => {
                        setEmail(event.target.value);
                        setError("");
                      }}
                      className={inputClassName}
                    />
                  </div>

                  {error && (
                    <p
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
                    {isSubmitting ? "Sending reset link…" : "Send reset link"}
                  </button>
                </form>
              )}

              <p className="mt-7 text-center text-sm text-slate-500">
                Remembered your password?{" "}
                <Link
                  to="/login"
                  className="font-semibold text-indigo-600 underline-offset-4 hover:underline focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                >
                  Back to sign in
                </Link>
              </p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
};

export default ForgotPassword;
