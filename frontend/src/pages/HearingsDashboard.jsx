import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import axiosInstance from "../api/axiosInstance.js";
import SearchableSelect from "../components/SearchableSelect.jsx";
import { caseRequestConfig } from "../utils/caseManagement.js";
import { dateKeyInTimezone, formatDisplayName, formatHearingDate, formatHearingTime, fromOrgDateTimeInput, hearingStatusLabel, isOverdueHearing } from "../utils/hearingManagement.js";

const shell = "rounded-2xl border border-slate-200 bg-white shadow-sm";
const input = "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-700 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10";
const statusClass = { SCHEDULED: "bg-indigo-50 text-indigo-700", COMPLETED: "bg-emerald-50 text-emerald-700", ADJOURNED: "bg-amber-50 text-amber-700", CANCELLED: "bg-slate-100 text-slate-600" };
const localKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const dateFromKey = (key) => new Date(`${key}T12:00:00`);
const shiftDate = (date, days) => { const next = new Date(date); next.setDate(next.getDate() + days); return next; };
const displayName = (person) => [person?.first_name, person?.last_name].filter(Boolean).join(" ") || person?.email || "Team member";

function calendarDates(mode, value) {
  if (mode === "day") return [value];
  if (mode === "week") {
    const start = shiftDate(value, -((value.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, index) => shiftDate(start, index));
  }
  const first = new Date(value.getFullYear(), value.getMonth(), 1, 12);
  const start = shiftDate(first, -((first.getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, index) => shiftDate(start, index));
}

export default function HearingsDashboard() {
  const { organization, organizationId, workspaceUrl } = useOutletContext();
  const [listHearings, setListHearings] = useState([]);
  const [calendarHearings, setCalendarHearings] = useState([]);
  const [summary, setSummary] = useState({ today_count: 0, upcoming_count: 0, completed_count: 0, overdue_count: 0 });
  const [members, setMembers] = useState([]);
  const [cases, setCases] = useState([]);
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [search, setSearch] = useState("");
  const [params] = useSearchParams();
  const view = params.get("view");
  const [viewFilter, setViewFilter] = useState(["upcoming", "overdue"].includes(view) ? view : "");
  const [assignedTo, setAssignedTo] = useState("");
  const [status, setStatus] = useState("ALL");
  const [caseId, setCaseId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [mode, setMode] = useState(viewFilter ? "list" : "calendar");
  const [calendarMode, setCalendarMode] = useState("month");
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState(() => localKey(new Date()));
  const [listKeyLoaded, setListKeyLoaded] = useState("");
  const [calendarRangeLoaded, setCalendarRangeLoaded] = useState("");
  const [error, setError] = useState("");
  const initializedOrganizationDate = useRef(false);
  const calendarDays = useMemo(() => calendarDates(calendarMode, calendarDate), [calendarMode, calendarDate]);
  const calendarRange = useMemo(() => [localKey(calendarDays[0]), localKey(calendarDays[calendarDays.length - 1])], [calendarDays]);

  const requestConfig = useCallback((params = {}) => ({ ...caseRequestConfig(organizationId), params: { organization: String(organizationId), ...params } }), [organizationId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      axiosInstance.get(`/organizations/${encodeURIComponent(organizationId)}/members`),
      axiosInstance.get("/cases", { ...caseRequestConfig(organizationId), params: { organization: String(organizationId), status: "ALL", limit: 500 } }),
    ]).then(([membersResponse, casesResponse]) => {
      if (active) { setMembers((membersResponse.data.data || []).filter((member) => member.status === "active")); setCases(casesResponse.data.data || []); }
    }).catch(() => { if (active) { setMembers([]); setCases([]); } });
    return () => { active = false; };
  }, [organizationId]);

  const calendarParams = useMemo(() => ({ from: calendarRange[0], to: calendarRange[1], assigned_to: assignedTo || undefined, status: status === "ALL" ? undefined : status, case_id: caseId || undefined, search: search.trim() || undefined }), [calendarRange, assignedTo, status, caseId, search]);
  const calendarRangeKey = JSON.stringify(calendarParams);
  const listRequestKey = JSON.stringify([organizationId, search, assignedTo, status, viewFilter, caseId, fromDate, toDate]);
  const busy = mode === "list" ? listKeyLoaded !== listRequestKey : calendarRangeLoaded !== calendarRangeKey;
  const hearings = mode === "list" ? listHearings : calendarHearings;

  useEffect(() => {
    let active = true;
    const params = { assigned_to: assignedTo || undefined, status: status === "ALL" ? undefined : status, case_id: caseId || undefined, from: fromDate || undefined, to: toDate || undefined, search: search.trim() || undefined, view: viewFilter || undefined };
    axiosInstance.get("/hearings", requestConfig(params)).then(({ data }) => {
      if (!active) return;
      const orgToday = dateKeyInTimezone(new Date(), data.timezone || "Asia/Kolkata");
      setListHearings(data.data || []); setSummary(data.summary || { today_count: 0, upcoming_count: 0, completed_count: 0, overdue_count: 0 }); setTimezone(data.timezone || "Asia/Kolkata");
      if (!initializedOrganizationDate.current) { setSelectedDate(orgToday); setCalendarDate(dateFromKey(orgToday)); initializedOrganizationDate.current = true; }
      setError(""); setListKeyLoaded(listRequestKey);
    }).catch((requestError) => { if (active) { setError(requestError.response?.data?.message || "Could not load hearings."); setListKeyLoaded(listRequestKey); } });
    return () => { active = false; };
  }, [organizationId, search, assignedTo, status, viewFilter, caseId, fromDate, toDate, listRequestKey, requestConfig]);

  useEffect(() => {
    if (mode !== "calendar") return undefined;
    let active = true;
    axiosInstance.get("/hearings/calendar", requestConfig(calendarParams)).then(({ data }) => {
      if (active) { setCalendarHearings(data.data || []); setTimezone(data.timezone || "Asia/Kolkata"); setError(""); setCalendarRangeLoaded(calendarRangeKey); }
    }).catch((requestError) => { if (active) { setError(requestError.response?.data?.message || "Could not load the hearing calendar."); setCalendarRangeLoaded(calendarRangeKey); } });
    return () => { active = false; };
  }, [organizationId, mode, calendarParams, calendarRangeKey, requestConfig]);

  const selectedHearings = hearings.filter((hearing) => dateKeyInTimezone(hearing.hearing_datetime, timezone) === selectedDate);
  const titleDate = calendarMode === "day"
    ? formatHearingDate(fromOrgDateTimeInput(`${selectedDate}T12:00`, timezone), timezone, { weekday: "long", year: "numeric", month: "long", day: "numeric" })
    : calendarMode === "week"
      ? `${formatHearingDate(fromOrgDateTimeInput(`${calendarRange[0]}T12:00`, timezone), timezone, { month: "short", day: "numeric" })} – ${formatHearingDate(fromOrgDateTimeInput(`${calendarRange[1]}T12:00`, timezone), timezone, { month: "short", day: "numeric", year: "numeric" })}`
      : new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: timezone }).format(new Date(Date.UTC(calendarDate.getFullYear(), calendarDate.getMonth(), 15)));
  const selectView = (value) => { setViewFilter((current) => current === value ? "" : value); setMode("list"); };
  const moveCalendar = (amount) => {
    const next = new Date(calendarDate);
    if (calendarMode === "month") next.setMonth(next.getMonth() + amount);
    else next.setDate(next.getDate() + amount * (calendarMode === "week" ? 7 : 1));
    setCalendarDate(next); setSelectedDate(localKey(next));
  };

  return <section>
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-indigo-600">{organization?.name} · Calendar</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">{organization.role === "member" ? "My Hearings" : "Hearings"}</h1><p className="mt-2 text-sm text-slate-500">{organization.role === "member" ? "Track your assigned hearings and outcomes." : "Manage and track organization hearings."}</p></div><Link to={workspaceUrl(organizationId, "/hearings/new")} className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 hover:bg-indigo-700"><span aria-hidden="true">＋</span> Schedule hearing</Link></div>
    <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {[["Today", summary.today_count, "today", "bg-indigo-50 text-indigo-600"], ["Upcoming", summary.upcoming_count, "upcoming", "bg-sky-50 text-sky-600"], ["Completed", summary.completed_count, "completed", "bg-emerald-50 text-emerald-600"], ["Overdue", summary.overdue_count, "overdue", "bg-rose-50 text-rose-600"]].map(([label, count, filter, color]) => <button key={label} type="button" onClick={() => { if (filter === "completed") { setStatus("COMPLETED"); setViewFilter(""); setMode("list"); } else selectView(filter); }} className={`${shell} p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md ${viewFilter === filter ? "ring-2 ring-indigo-300" : ""}`}><span className={`inline-flex h-9 w-9 items-center justify-center rounded-xl text-lg font-bold ${color}`}>{label === "Today" ? "◷" : label === "Upcoming" ? "↗" : label === "Completed" ? "✓" : "!"}</span><span className="mt-3 block text-sm font-medium text-slate-500">{label}</span><span className="mt-0.5 block text-2xl font-semibold text-slate-900">{count}</span></button>)}
    </div>
    <div className={`${shell} mt-6 overflow-hidden`}>
      <div className="flex flex-col gap-4 border-b border-slate-100 p-4 sm:p-5 xl:flex-row xl:items-center xl:justify-between"><div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1"><button onClick={() => setMode("list")} className={`rounded-lg px-4 py-2 text-sm font-semibold ${mode === "list" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500"}`}>List</button><button onClick={() => setMode("calendar")} className={`rounded-lg px-4 py-2 text-sm font-semibold ${mode === "calendar" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-500"}`}>Calendar</button></div>
        {mode === "list" ? <div className="grid gap-3 md:grid-cols-3 xl:w-[78%]"><input aria-label="Search hearings" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search hearings, case or client…" className={input} />{organization.role !== "member" && <SearchableSelect label="Assigned employee" value={assignedTo} options={[{ value: "", label: "All employees" }, ...members.map((member) => ({ value: String(member.id), label: displayName(member) }))]} onChange={setAssignedTo} placeholder="All employees" />}<select aria-label="Case filter" value={caseId} onChange={(event) => setCaseId(event.target.value)} className={input}><option value="">All cases</option>{cases.map((item) => <option key={item.id} value={item.id}>{item.case_number} · {item.client_name}</option>)}</select><select aria-label="Hearing status" value={status} onChange={(event) => setStatus(event.target.value)} className={input}><option value="ALL">All statuses</option><option value="SCHEDULED">Scheduled</option><option value="COMPLETED">Completed</option><option value="ADJOURNED">Adjourned</option><option value="CANCELLED">Cancelled</option></select><select aria-label="Hearing view filter" value={viewFilter} onChange={(event) => setViewFilter(event.target.value)} className={input}><option value="">All dates</option><option value="today">Today</option><option value="upcoming">Upcoming</option><option value="past">Past</option><option value="needs-updates">Needs updates</option><option value="overdue">Overdue</option></select><div className="grid grid-cols-2 gap-2"><label className="text-xs font-medium text-slate-500">From<input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} className={input} /></label><label className="text-xs font-medium text-slate-500">To<input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} className={input} /></label></div></div> : <div className="flex flex-wrap items-center gap-2"><div className="flex items-center gap-1"><button aria-label="Previous calendar period" onClick={() => moveCalendar(-1)} className="rounded-lg border border-slate-200 px-3 py-2 text-slate-600 hover:bg-slate-50">‹</button><button onClick={() => { setCalendarDate(new Date()); setSelectedDate(localKey(new Date())); }} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">Today</button><button aria-label="Next calendar period" onClick={() => moveCalendar(1)} className="rounded-lg border border-slate-200 px-3 py-2 text-slate-600 hover:bg-slate-50">›</button></div><span className="min-w-36 text-center text-sm font-semibold text-slate-800">{titleDate}</span><div className="flex rounded-lg border border-slate-200 p-1">{["month", "week", "day"].map((value) => <button key={value} onClick={() => { setCalendarMode(value); setCalendarDate(dateFromKey(selectedDate)); }} className={`rounded-md px-2.5 py-1.5 text-xs font-semibold capitalize ${calendarMode === value ? "bg-indigo-600 text-white" : "text-slate-500"}`}>{value}</button>)}</div></div>}
      </div>
      {error && <p role="alert" className="m-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}
      {mode === "list" ? <div className="overflow-x-auto p-4 sm:p-5">{busy ? <div role="status" className="flex min-h-48 items-center justify-center text-sm text-slate-500">Loading hearings…</div> : hearings.length ? <table className="w-full min-w-[850px] text-left text-sm"><thead><tr className="border-y border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-400"><th className="px-4 py-3">Case / Client</th><th className="px-4 py-3">Date &amp; time</th><th className="px-4 py-3">Assigned to</th><th className="px-4 py-3">Status</th><th className="px-4 py-3" /></tr></thead><tbody className="divide-y divide-slate-100">{hearings.map((hearing) => { const overdue = isOverdueHearing(hearing); return <tr key={hearing.id} className="hover:bg-slate-50/70"><td className="px-4 py-4"><Link to={workspaceUrl(organizationId, `/hearings/${hearing.id}`)} className="font-semibold text-slate-900 hover:text-indigo-700">{hearing.case_number}</Link><span className="mt-1 block text-xs text-slate-500">{hearing.client_name} · {hearing.title}</span></td><td className="px-4 py-4 text-slate-700">{formatHearingDate(hearing.hearing_datetime, timezone)}<span className="mt-1 block text-xs text-slate-500">{formatHearingTime(hearing.hearing_datetime, timezone)}</span></td><td className="px-4 py-4 text-slate-600">{formatDisplayName(hearing)}</td><td className="px-4 py-4"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${overdue ? "bg-rose-50 text-rose-700" : statusClass[hearing.status]}`}>{hearingStatusLabel(hearing.status, overdue)}</span></td><td className="px-4 py-4 text-right"><Link to={workspaceUrl(organizationId, `/hearings/${hearing.id}`)} className="text-sm font-semibold text-indigo-700">Details →</Link></td></tr>; })}</tbody></table> : <div className="flex min-h-48 flex-col items-center justify-center text-center"><h2 className="font-semibold text-slate-900">No hearings found</h2><p className="mt-1 text-sm text-slate-500">Schedule a hearing for an existing case to see it here.</p></div>}</div> : <div className="grid lg:grid-cols-[minmax(0,1fr)_19rem]">{busy ? <div role="status" className="p-10 text-center text-sm text-slate-500">Loading calendar…</div> : <div className="p-4 sm:p-5"><div className="grid grid-cols-7 border-l border-t border-slate-100">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <div key={day} className="border-b border-r border-slate-100 bg-slate-50 px-1 py-2 text-center text-[10px] font-semibold uppercase text-slate-400 sm:px-2 sm:text-xs">{day}</div>)}{calendarDays.map((day) => { const key = localKey(day); const dayHearings = hearings.filter((hearing) => dateKeyInTimezone(hearing.hearing_datetime, timezone) === key); const inMonth = day.getMonth() === calendarDate.getMonth(); return <button key={key} onClick={() => setSelectedDate(key)} className={`min-h-[72px] border-b border-r border-slate-100 p-1 text-left transition sm:min-h-24 sm:p-2 ${selectedDate === key ? "bg-indigo-50 ring-1 ring-inset ring-indigo-300" : "hover:bg-slate-50"} ${calendarMode === "month" && !inMonth ? "bg-slate-50/60 text-slate-300" : "text-slate-700"}`}><span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs ${key === localKey(new Date()) ? "bg-indigo-600 font-semibold text-white" : ""}`}>{day.getDate()}</span>{dayHearings.length > 0 && <span className="mt-1 block truncate rounded-md bg-indigo-100 px-1 py-0.5 text-[9px] font-semibold text-indigo-700 sm:text-[10px]">{dayHearings.length} {dayHearings.length === 1 ? "hearing" : "hearings"}</span>}</button>; })}</div></div>}<aside className="border-t border-slate-100 p-4 sm:p-5 lg:border-l lg:border-t-0"><p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Hearings on</p><h2 className="mt-1 text-lg font-semibold text-slate-900">{formatHearingDate(`${selectedDate}T12:00:00`, timezone, { weekday: "short", month: "short", day: "numeric" })}</h2><div className="mt-4 space-y-3">{selectedHearings.length ? selectedHearings.map((hearing) => <Link key={hearing.id} to={workspaceUrl(organizationId, `/hearings/${hearing.id}`)} className="block rounded-xl border border-slate-100 p-3 hover:border-indigo-200 hover:bg-indigo-50/40"><p className="text-xs font-semibold text-indigo-700">{formatHearingTime(hearing.hearing_datetime, timezone)}</p><p className="mt-1 text-sm font-semibold text-slate-800">{hearing.client_name}</p><p className="mt-0.5 text-xs text-slate-500">{hearing.title}</p><p className="mt-2 text-xs text-slate-500">Assigned to {formatDisplayName(hearing)}</p></Link>) : <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No hearings scheduled for this day.</p>}</div></aside></div>}
    </div>
    <p className="mt-3 text-right text-[11px] text-slate-400">Times shown in {timezone}.</p>
  </section>;
}
