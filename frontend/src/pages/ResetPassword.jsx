import axios from "axios";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

const inputClassName =
  "mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";

const ResetPassword = () => {
  const [searchParams] = useSearchParams();
  const [token] = useState(() => searchParams.get("token") || "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (token) navigate("/reset-password", { replace: true });
  }, [navigate, token]);

  const handleResetPassword = async (event) => {
    event.preventDefault();
    setMessage("");
    setError("");

    if (!token) {
      setError("This reset link is missing or invalid. Request a new one.");
      return;
    }

    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    const meetsPasswordPolicy =
      password.length >= 8 &&
      /[A-Z]/.test(password) &&
      /[a-z]/.test(password) &&
      /[0-9]/.test(password) &&
      /[^A-Za-z0-9]/.test(password);

    if (!meetsPasswordPolicy) {
      setError(
        "Use at least 8 characters, including uppercase and lowercase letters, a number, and a symbol.",
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await axios.post(
        "http://localhost:3000/auth/resetPassword",
        { token, password },
      );
      setMessage(result.data?.message || "Password reset successfully.");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "We couldn’t reset your password. Please try again.",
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
                Secure account recovery
              </p>
              <h1 className="text-4xl font-semibold leading-[1.12] tracking-tight xl:text-[2.75rem]">
                Choose a new password.
              </h1>
              <p className="mt-5 max-w-sm text-base leading-7 text-slate-300">
                Your reset link can only be used once and expires after 15 minutes.
              </p>
            </div>
            <p className="relative text-xs text-slate-400">
              If you didn’t request this, you can ignore the email.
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
                  Password reset
                </p>
                <h2 className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
                  Set a new password
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  Use at least 8 characters, including uppercase and lowercase
                  letters, a number, and a symbol.
                </p>
              </div>

              {message ? (
                <div className="space-y-5">
                  <p
                    role="status"
                    className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-800"
                  >
                    {message}
                  </p>
                  <Link
                    to="/login"
                    className="flex w-full items-center justify-center rounded-xl bg-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                  >
                    Back to sign in
                  </Link>
                </div>
              ) : (
                <form className="space-y-5" onSubmit={handleResetPassword}>
                  <div>
                    <label
                      htmlFor="new-password"
                      className="text-sm font-medium text-slate-700"
                    >
                      New password
                    </label>
                    <input
                      id="new-password"
                      type="password"
                      name="password"
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(event) => {
                        setPassword(event.target.value);
                        setError("");
                      }}
                      className={inputClassName}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="confirm-password"
                      className="text-sm font-medium text-slate-700"
                    >
                      Confirm new password
                    </label>
                    <input
                      id="confirm-password"
                      type="password"
                      name="confirmPassword"
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(event) => {
                        setConfirmPassword(event.target.value);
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
                    {isSubmitting ? "Updating password…" : "Reset password"}
                  </button>
                </form>
              )}

              <p className="mt-7 text-center text-sm text-slate-500">
                Need a new reset link?{" "}
                <Link
                  to="/forgot-password"
                  className="font-semibold text-indigo-600 underline-offset-4 hover:underline focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                >
                  Request another
                </Link>
              </p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
};

export default ResetPassword;
