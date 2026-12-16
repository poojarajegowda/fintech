import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import api from "../api/axiosInstance.js";
import NotificationBell from "../components/NotificationBell.jsx";

const panel = "rounded-2xl border border-slate-200 bg-white shadow-sm";
const button =
  "inline-flex justify-center rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60";
const subtle = "text-sm font-semibold text-indigo-700 hover:underline";
const field =
  "block w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900";
const date = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});
const dashboard = (id) => "/dashboard?organization=" + encodeURIComponent(id);

function Setup({ workspaces, onCreate, onCancel }) {
  const [mode, setMode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const hasPersonal = workspaces.some((w) => w.personal);
  function choose(value) {
    setError("");
    setMode(value);
  }

  async function submit(e) {
    e.preventDefault();
    const value = new FormData(e.currentTarget).get("value")?.trim();
    if (mode === "join") {
      try {
        const url = new URL(value, window.location.origin);
        const token = url.searchParams.get("token");
        if (url.pathname !== "/accept-invitation" || !token) throw new Error();
        navigate("/accept-invitation?token=" + encodeURIComponent(token));
      } catch {
        setError("Paste the full invitation link from your email.");
      }
      return;
    }
    setError("");
    setBusy(true);
    try {
      const { data } = await api.post(
        "/organizations",
        mode === "firm" ? { name: value } : { personal: true },
      );
      onCreate(data.data);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Could not create your workspace. Please try again.",
      );
      setBusy(false);
    }
  }
  return (
    <section className="mx-auto max-w-3xl py-10 sm:py-20">
      <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">
        Workspace setup
      </p>
      <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
        {mode === "join"
          ? "Join an organization"
          : mode === "firm"
            ? "Create an organization"
            : "How will you use Fintech?"}
      </h1>
      {!mode ? (
        <>
          <p className="mt-3 text-slate-600">
            You can add more workspaces later. Each keeps its own clients, cases
            and tasks.
          </p>
          <div className="mt-8 grid gap-5 sm:grid-cols-2">
            {!hasPersonal && (
              <form
                onSubmit={submit}
                className={panel + " flex flex-col items-start p-7"}
              >
                <h2 className="text-xl font-bold">Personal use</h2>
                <p className="mb-8 mt-2 flex-1 text-slate-600">
                  Manage your own practice in a private workspace. Only you have
                  access.
                </p>
                <button className={button} disabled={busy}>
                  {busy ? "Creating…" : "Start personal workspace"}
                </button>
              </form>
            )}
            <div className={panel + " flex flex-col items-start p-7"}>
              <h2 className="text-xl font-bold">Work with a team</h2>
              <p className="mb-8 mt-2 flex-1 text-slate-600">
                Use your invitation to join a firm and see the work assigned to
                you.
              </p>
              <button
                disabled={busy}
                className={button}
                onClick={() => choose("join")}
              >
                Join an organization
              </button>
            </div>
            {hasPersonal && (
              <div className={panel + " flex flex-col items-start p-7"}>
                <h2 className="text-xl font-bold">Start a firm</h2>
                <p className="mb-8 mt-2 flex-1 text-slate-600">
                  Set up a shared workspace and invite your team.
                </p>
                <button className={button} onClick={() => choose("firm")}>
                  Create an organization
                </button>
              </div>
            )}
          </div>
          {!hasPersonal && (
            <p className="mt-6 text-sm text-slate-600">
              Starting your own firm?{" "}
              <button
                disabled={busy}
                className={subtle}
                onClick={() => choose("firm")}
              >
                Create an organization
              </button>
            </p>
          )}
        </>
      ) : (
        <form
          key={mode}
          onSubmit={submit}
          className={panel + " mt-7 space-y-5 p-6"}
        >
          {mode === "join" && (
            <p className="text-slate-600">
              Open the invitation email or paste its link below. If you haven’t
              received one, ask your firm’s owner or admin to invite your
              sign-in email.
            </p>
          )}
          <label className="block font-semibold">
            {mode === "join" ? "Invitation link" : "Organization name"}
            <input
              name="value"
              required
              maxLength={mode === "firm" ? 150 : 2048}
              className={field + " mt-2"}
            />
          </label>
          <button className={button} disabled={busy}>
            {mode === "join"
              ? "Review invitation"
              : busy
                ? "Creating…"
                : "Create workspace"}
          </button>
          <button
            type="button"
            disabled={busy}
            className={subtle + " ml-5"}
            onClick={() => choose("")}
          >
            Back
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="mt-4 text-rose-700">
          {error}
        </p>
      )}
      {workspaces.length > 0 && (
        <button
          className={subtle + " mt-6 block"}
          disabled={busy}
          onClick={onCancel}
        >
          Return to dashboard
        </button>
      )}
    </section>
  );
}

function Dashboard({ workspace, user }) {
  const { id, role, personal } = workspace;
  const owner = role === "owner";
  const [tasks, setTasks] = useState(null);
  const [stats, setStats] = useState(null);
  const [retry, setRetry] = useState(0);
  const url = (path) => path + "?organization=" + encodeURIComponent(id);
  useEffect(() => {
    const controller = new AbortController();
    const config = { params: { organization: id }, signal: controller.signal };
    function load(path, set) {
      api
        .get(path, config)
        .then(({ data }) => {
          if (!controller.signal.aborted) set(data.data);
        })
        .catch(() => {
          if (!controller.signal.aborted) set(false);
        });
    }
    load("/tasks/my-tasks", setTasks);
    if (owner) load("/organizations/analytics", setStats);
    return () => controller.abort();
  }, [id, owner, retry]);
  const upcoming = tasks
    ? tasks
        .filter((t) => !["CANCELLED", "COMPLETED"].includes(t.status))
        .slice(0, 5)
    : [];
  const actions = [
    ["My cases", "/cases/my"],
    ["My tasks", "/tasks/my"],
    ["Hearings", "/cases/hearings"],
    ["Clients", "/clients"],
  ];
  if (owner)
    actions.push(
      ["Quotations", "/quotations"],
      ["Invoices", "/invoices"],
      ["Engagements", "/engagements"],
      ["Activity log", "/activity"],
    );
  if (!personal && (owner || role === "admin"))
    actions.push(["Manage team", "/organizations"]);
  const failure = (
    <p role="alert" className="p-5 text-sm text-rose-700">
      Couldn’t load this section.{" "}
      <button className={subtle} onClick={() => setRetry((n) => n + 1)}>
        Try again
      </button>
    </p>
  );
  return (
    <>
      <section className="flex flex-wrap items-center justify-between gap-5 py-8">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">
            {personal ? "Personal" : role} · Dashboard
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">
            Welcome {user.first_name || "there"}
          </h1>
        </div>
        <Link className={button} to={url(owner ? "/clients/new" : "/tasks/my")}>
          {owner ? "+ Add client" : "View my tasks"}
        </Link>
      </section>
      {owner && (
        <section aria-label="Owner analytics" className="mb-6">
          <h2 className="mb-3 text-lg font-bold">Workspace overview</h2>
          {stats === false ? (
            failure
          ) : (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                ["Clients", "clients", "/clients"],
                ["Active cases", "activeCases", "/cases"],
                ["Open tasks", "openTasks", "/tasks"],
                ["Overdue tasks", "overdue", "/tasks"],
              ].map(([label, key, path]) => (
                <Link
                  key={key}
                  to={url(path)}
                  className={panel + " p-5 hover:border-indigo-300"}
                >
                  <span className="text-sm font-medium text-slate-600">
                    {label}
                  </span>
                  <strong
                    className={
                      "mt-2 block text-3xl " +
                      (key === "overdue" && Number(stats?.overdue) > 0
                        ? "text-rose-700"
                        : "")
                    }
                  >
                    {stats?.[key] ?? "…"}
                  </strong>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}
      <div className="grid items-start gap-6 pb-10 lg:grid-cols-3">
        <section className={panel + " lg:col-span-2"}>
          <div className="flex items-center justify-between border-b border-slate-100 p-5">
            <h2 className="text-lg font-bold">My deadlines</h2>
            <Link className={subtle} to={url("/tasks/my")}>
              All my tasks →
            </Link>
          </div>
          {tasks === false ? (
            failure
          ) : tasks === null ? (
            <p role="status" className="p-6">
              Loading tasks…
            </p>
          ) : upcoming.length ? (
            <ul className="divide-y divide-slate-100">
              {upcoming.map((t) => (
                <li key={t.id}>
                  <Link
                    className="flex flex-wrap items-center justify-between gap-3 p-5 hover:bg-indigo-50"
                    to={url("/tasks/" + t.id)}
                  >
                    <div className="min-w-0">
                      <p className="break-words font-semibold">{t.title}</p>
                      <p className="text-sm text-slate-500">
                        {t.client_name} · {t.case_number}
                      </p>
                    </div>
                    <time
                      dateTime={t.due_at}
                      className={
                        Number(t.is_overdue)
                          ? "text-sm font-semibold text-rose-700"
                          : "text-sm text-slate-600"
                      }
                    >
                      {Number(t.is_overdue) ? "Overdue · " : ""}
                      {date.format(new Date(t.due_at))}
                    </time>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-5 py-12 text-center">
              <h3 className="font-semibold">No open deadlines</h3>
              <p className="mt-2 text-sm text-slate-600">
                Tasks assigned to you will appear here in deadline order.
              </p>
              {owner && stats && (
                <Link
                  className={subtle + " mt-5 inline-block"}
                  to={url(
                    !Number(stats.clients)
                      ? "/clients/new"
                      : !Number(stats.activeCases)
                        ? "/cases/new"
                        : "/tasks/new",
                  )}
                >
                  {!Number(stats.clients)
                    ? "Add your first client"
                    : !Number(stats.activeCases)
                      ? "Create a case"
                      : "Create a task"}{" "}
                  →
                </Link>
              )}
            </div>
          )}
        </section>
        <nav aria-label="Workspace shortcuts" className={panel + " p-5"}>
          <h2 className="mb-3 text-lg font-bold">Quick links</h2>
          {actions.map(([label, path]) => (
            <Link
              key={path}
              to={url(path)}
              className="flex justify-between rounded-lg px-2 py-2.5 text-sm font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
            >
              {label}
              <span aria-hidden="true">→</span>
            </Link>
          ))}
        </nav>
      </div>
    </>
  );
}

export default function Home() {
  const [account, setAccount] = useState(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const {
          data: { data: user },
        } = await api.get("/auth/me");
        const {
          data: { data: workspaces },
        } = await api.get("/organizations");
        if (active) setAccount({ user, workspaces });
      } catch (err) {
        if (!active) return;
        if (err.response?.status === 401) navigate("/login", { replace: true });
        else setError("Could not load your workspaces.");
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [navigate]);
  const key = account && "fintech.workspace." + account.user.id;
  const workspaces = account?.workspaces || [];
  const requested =
    params.get("organization") || (key && localStorage.getItem(key));
  const current =
    workspaces.find((w) => String(w.id) === requested) || workspaces[0];
  useEffect(() => {
    if (current) localStorage.setItem(key, String(current.id));
  }, [current, key]);
  function open(workspace) {
    setAccount({ ...account, workspaces: [...workspaces, workspace] });
    setAdding(false);
    navigate(dashboard(workspace.id), { replace: true });
  }
  async function logout() {
    try {
      await api.post("/auth/logout", {});
      navigate("/login", { replace: true });
    } catch {
      setError("Could not sign out. Please try again.");
    }
  }
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-[#111936] text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-5 py-4">
          <span className="mr-auto text-xl font-bold">
            Fintech<span className="text-cyan-300">.</span>
          </span>
          {current && !adding && (
            <>
              <select
                aria-label="Switch workspace"
                className="max-w-52 rounded-lg border border-slate-600 bg-slate-800 px-3 py-2 text-sm"
                value={current.id}
                onChange={(e) =>
                  e.target.value === "add"
                    ? setAdding(true)
                    : navigate(dashboard(e.target.value))
                }
              >
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
                <option value="add">+ Add workspace</option>
              </select>
              <NotificationBell key={current.id} organizationId={current.id} />
            </>
          )}
          <button
            onClick={logout}
            className="text-sm font-semibold hover:underline"
          >
            Sign out
          </button>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-5">
        {error && (
          <p role="alert" className="pt-5 text-rose-700">
            {error}{" "}
            <button className={subtle} onClick={() => window.location.reload()}>
              Reload
            </button>
          </p>
        )}
        {!account ? (
          !error && (
            <p role="status" className="py-10">
              Loading workspace…
            </p>
          )
        ) : !current || adding ? (
          <Setup
            workspaces={workspaces}
            onCreate={open}
            onCancel={() => setAdding(false)}
          />
        ) : (
          <Dashboard key={current.id} workspace={current} user={account.user} />
        )}
      </div>
    </main>
  );
}
