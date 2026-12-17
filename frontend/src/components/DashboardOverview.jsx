import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../api/axiosInstance.js";
import { formatHearingDate, formatHearingTime } from "../utils/hearingManagement.js";
import { can } from "../workspaceAccess.js";

const icons = {
  case: "M4 7h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2ZM8 7V4h8v3M2 12q10 4 20 0M12 13v3",
  calendar: "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2",
  task: "M9 5H6a2 2 0 0 0-2 2v13q0 2 2 2h12q2 0 2-2V7q0-2-2-2h-3M9 3h6v4H9zM8 14l3 3 5-6",
  money: "M6 4h12M6 9h12M6 4h4a5 5 0 0 1 0 10H6l8 7",
  client: "M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM2 21a8 7 0 0 1 16 0m1-13v6m-3-3h6",
  quote: "M5 3h10l4 4v14H5zM14 3v5h5M9 12h6m-6 4h4",
  invoice: "M5 3h14v18l-3-2-4 2-4-2-3 2zM9 8h6m-6 4h6m-6 4h2",
  alert: "M10 4q2-3 4 0l8 15q1 2-2 2H4q-3 0-2-2ZM12 9v5m0 3v.1",
  bolt: "M14 2 4 14h7l-1 8 10-12h-7z",
  trend: "M3 18l6-7 4 4 8-10m-7 0h7v7",
  chart: "M10 3a9 9 0 1 0 11 11H10zM14 2v8h8a9 9 0 0 0-8-8Z",
};
const colors = ["#7054ee", "#3886fb", "#14b89b", "#ffad38", "#ed679d", "#94a3b8"];
const panel = "min-w-0 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs";
const money = value => value == null ? null : "₹" + Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 });

function Icon({ name }) {
  return <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8"><path d={icons[name]} /></svg>;
}

function Heading({ icon, children, action }) {
  return <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
    <h2 className="flex items-center gap-2 font-bold tracking-tight text-slate-900">
      <span className={icon === "alert" ? "text-rose-500" : "text-indigo-600"}><Icon name={icon} /></span>{children}
    </h2>{action}
  </div>;
}

function StageChart({ stages, total }) {
  const groups = stages.length <= 6 ? stages : [
    ...stages.slice(0, 5),
    { stage: "Other stages", total: stages.slice(5).reduce((sum, row) => sum + row.total, 0) },
  ];
  let offset = 0;
  const slices = groups.map(({ total: count }, index) => {
    const start = offset;
    offset += count / total * 100;
    return colors[index] + " " + start + "% " + offset + "%";
  });
  return <div className="flex min-h-44 flex-wrap items-center justify-center gap-5">
    <div className="grid size-36 place-items-center rounded-full bg-slate-100" style={total ? { background: "conic-gradient(" + slices.join(",") + ")" } : {}}>
      <div className="grid size-26 place-content-center rounded-full bg-white text-center">
        <strong className="text-3xl">{total}</strong><span className="text-xs text-slate-500">Active cases</span>
      </div>
    </div>
    <ul className="min-w-36 flex-1 space-y-3 text-xs font-medium text-slate-600">
      {groups.map((row, index) => <li key={index} className="flex items-center gap-2">
        <span className="size-2.5 shrink-0 rounded-full" style={{ background: colors[index] }} />
        <span className="flex-1 wrap-anywhere">{row.stage}</span>
        <b>{row.total}</b><span className="text-slate-500">({Math.round(row.total / total * 100)}%)</span>
      </li>)}
      {!total && <li>Active cases will appear here by stage.</li>}
    </ul>
  </div>;
}

function Trend({ months }) {
  const [range, setRange] = useState(6);
  const rows = months.slice(-range);
  const step = Math.ceil(Math.max(1, ...rows.flatMap(row => [row.opened, row.closed])) / 4);
  const x = i => 28 + 448 * i / (range - 1);
  const y = count => 146 - count * 33 / step;
  return <section className={panel}>
    <Heading icon="trend" action={<select aria-label="Case trend period" className="rounded-lg border border-slate-200 p-1.5 text-xs text-slate-600" value={range} onChange={e => setRange(Number(e.target.value))}>
      {[3, 6, 12].map(n => <option key={n} value={n}>Last {n} months</option>)}
    </select>}>Case trend</Heading>
    <div className="flex justify-end gap-4 text-xs font-medium"><span className="text-violet-600">● Opened</span><span className="text-teal-600">● Closed</span></div>
    <svg className="w-full" viewBox="0 0 500 176" role="img" aria-label="Cases opened and closed by month">
      {[0, 1, 2, 3, 4].map(i => <g key={i}>
        <text x="22" y={y(i * step) + 4} textAnchor="end" fill="#64748b" fontSize="11">{i * step}</text>
        <path d={`M28 ${y(i * step)}H476`} stroke="#e2e8f0" strokeDasharray="4 4" />
      </g>)}
      {["opened", "closed"].map((field, series) => {
        const color = colors[series * 2];
        const line = rows.map((row, i) => {
          if (!i) return `M28 ${y(row[field])}`;
          const mid = (x(i - 1) + x(i)) / 2;
          return `C${mid} ${y(rows[i - 1][field])} ${mid} ${y(row[field])} ${x(i)} ${y(row[field])}`;
        }).join(" ");
        return <g key={field}>
          <defs><linearGradient id={field} x2="0" y2="1"><stop stopColor={color} stopOpacity=".16" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
          <path d={line + "V146H28Z"} fill={`url(#${field})`} />
          <path d={line} fill="none" stroke={color} strokeWidth="2.5" />
          {rows.map((row, i) => <circle key={row.period} cx={x(i)} cy={y(row[field])} r="3.5" fill="white" stroke={color} strokeWidth="2" />)}
        </g>;
      })}
      {rows.map((row, i) => <g key={row.period}>
        <text x={x(i)} y="168" textAnchor="middle" fontSize="11" fill="#64748b">{new Date(row.period + "-01").toLocaleString("en", { month: "short", timeZone: "UTC" })}</text>
        <rect x={x(i) - 18} width="36" height="170" fill="transparent"><title>{row.period} · {row.opened} opened · {row.closed} closed</title></rect>
      </g>)}
    </svg>
  </section>;
}

function Upcoming({ hearings, url }) {
  const path = "/cases/hearings";
  return <section className={panel}>
    <Heading icon="calendar" action={<Link className="text-xs font-semibold text-indigo-600" to={url(path) + "&view=upcoming"}>View all →</Link>}>Upcoming hearings</Heading>
    {!hearings ? <p>Hearings unavailable</p> : !hearings.data.length ?
      <p className="py-6 text-sm text-slate-500">No upcoming hearings scheduled.</p> :
      hearings.data.map(({ id, hearing_datetime: time, case_number, client_name, authority }) =>
        <Link key={id} to={url(path + "/" + id)} className="flex items-center gap-3 border-t border-slate-100 py-2.5 hover:text-indigo-600">
          <span className="grid w-11 shrink-0 rounded-lg bg-indigo-50 py-1 text-center font-bold text-indigo-700">
            {formatHearingDate(time, hearings.timezone, { day: "2-digit" })}
            <span className="text-[10px] uppercase">{formatHearingDate(time, hearings.timezone, { month: "short" })}</span>
          </span>
          <span className="grid min-w-0 flex-1 gap-1 text-sm font-semibold">
            <span className="truncate">{client_name}</span><span className="truncate text-xs font-normal text-slate-500">{case_number} · {authority}</span>
          </span>
          <span className="text-xs font-semibold">{formatHearingTime(time, hearings.timezone)}</span>
        </Link>)}
  </section>;
}

const violet = "bg-violet-50 text-violet-700";
const blue = "bg-blue-50 text-blue-700";
const green = "bg-emerald-50 text-emerald-700";
const orange = "bg-orange-50 text-orange-700";
const red = "bg-rose-50 text-rose-700";

export default function DashboardOverview({ organization }) {
  const { id, role } = organization;
  const finance = can(organization, "analytics");
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const get = (path, params) => api.get(path, { signal: controller.signal, params: { organization: id, ...params } });
    const requests = [get("/cases/overview"), get("/hearings", { view: "upcoming", limit: 4 })];
    if (finance) requests.push(get("/invoices/summary"));
    Promise.allSettled(requests).then(([cases, hearings, invoices]) => {
      if (!controller.signal.aborted) setResult({
        overview: cases.value?.data.data,
        hearings: hearings.value?.data,
        invoices: invoices?.value?.data.data,
      });
    });
    return () => controller.abort();
  }, [id, finance, retry]);

  if (!result) return <div role="status" className="grid animate-pulse grid-cols-2 gap-4 xl:grid-cols-4">
    <span className="sr-only">Loading dashboard</span>
    {[1, 2, 3, 4].map(i => <div key={i} className="h-32 rounded-2xl bg-slate-200" />)}
  </div>;

  const { overview, hearings, invoices } = result;
  const failed = !overview || !hearings || (finance && !invoices);
  const tasks = overview?.tasks;
  const active = overview?.stages.reduce((sum, row) => sum + row.total, 0);
  const summary = hearings?.summary;
  const member = role === "member";
  const url = path => path + "?organization=" + id;
  const metrics = [
    ["case", violet, "Active cases", active, overview?.months.at(-1).opened + " opened this month", "/cases"],
    ["calendar", blue, "Hearings", summary?.upcoming_count, "Next 7 days · " + summary?.today_count + " today", "/cases/hearings", false, "&view=upcoming"],
    ["task", green, "Pending tasks", tasks?.pending, tasks?.overdue + " overdue", "/tasks", tasks?.overdue > 0],
    finance ? ["money", orange, "Outstanding", money(invoices?.outstanding), money(invoices?.overdue) + " overdue", "/invoices", invoices?.overdue > 0]
      : ["task", orange, "Completed tasks", tasks?.completed, "All time", "/tasks", false, "&status=COMPLETED"],
  ];
  const attention = [
    ["task", red, "Overdue tasks", tasks?.overdue, "/tasks", "&status=OVERDUE"],
    ["calendar", orange, "Overdue hearings", summary?.overdue_count, "/cases/hearings", "&view=overdue"],
    ["quote", violet, "Tasks under review", tasks?.review, "/tasks", "&status=UNDER_REVIEW"],
    ...(finance ? [["money", red, "Overdue payments", money(invoices?.overdue), "/invoices", "&payment=OVERDUE"]] : []),
  ];
  const actions = [
    ["case", violet, member ? "My cases" : "Create case", member ? "/cases/my" : "/cases/new"],
    ["calendar", blue, "Schedule hearing", "/cases/hearings/new"],
    ["task", green, "Create task", "/tasks/new"],
    ["client", orange, member ? "View clients" : "Add client", member ? "/clients" : "/clients/new"],
    ...(can(organization, "quotations") ? [["quote", "bg-pink-50 text-pink-700", "Create quotation", "/quotations/new"]] : []),
    ...(can(organization, "invoices") ? [["invoice", "bg-cyan-50 text-cyan-700", "Create invoice", "/invoices/new"]] : []),
  ];

  return <div className="grid gap-5 text-slate-900">
    {failed && <div role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Some dashboard data is unavailable.
      <button className="ml-2 font-bold underline" onClick={() => { setResult(null); setRetry(retry + 1); }}>Retry</button>
    </div>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map(([icon, tone, label, value, detail, path, warning, filter = ""]) =>
        <Link key={label} to={url(path) + filter} className={panel + " flex items-start gap-3 transition-shadow hover:shadow-md"}>
          <span className={tone + " rounded-xl p-2.5"}><Icon name={icon} /></span>
          <div className="min-w-0">
            <h2 className="text-sm font-medium text-slate-600">{label}</h2>
            <p className="my-1 text-[26px] font-bold tracking-tight wrap-anywhere">{value ?? "—"}</p>
            <p className={`text-xs font-medium ${warning ? "text-rose-600" : "text-slate-500"}`}>{value == null ? "Unavailable" : detail}</p>
          </div>
        </Link>)}
    </div>
    {overview && <div className="grid gap-5 xl:grid-cols-[.9fr_1.1fr]">
      <section className={panel}>
        <Heading icon="chart">Cases by stage</Heading>
        <StageChart stages={overview.stages} total={active} />
      </section>
      <Trend months={overview.months} />
    </div>}
    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-[1.25fr_1fr_1fr]">
      <Upcoming hearings={hearings} url={url} />
      <section className={panel}>
        <Heading icon="alert">Requires attention</Heading>
        {attention.map(([icon, tone, label, count, path, filter]) =>
          <Link key={label} to={url(path) + filter} className="flex items-center gap-2 border-t border-slate-100 py-3 text-sm font-medium hover:text-indigo-600">
            <span className={tone + " rounded-lg p-1.5"}><Icon name={icon} /></span>
            <span className="flex-1">{label}</span>
            <span className={tone + " rounded-full px-2 py-1 text-xs font-bold"}>{count ?? "—"}</span>
            <span aria-hidden="true" className="text-slate-400">›</span>
          </Link>)}
      </section>
      <section className={panel}>
        <Heading icon="bolt">Quick actions</Heading>
        <div className="grid grid-cols-2 gap-2.5">
          {actions.map(([icon, tone, label, path]) => <Link key={path} to={url(path)} className={tone + " flex flex-col items-center justify-center gap-1.5 rounded-xl p-3 text-center text-xs font-semibold hover:brightness-95"}>
            <Icon name={icon} />{label}
          </Link>)}
        </div>
      </section>
    </div>
  </div>;
}
