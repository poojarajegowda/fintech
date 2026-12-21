import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import EditProfile from "./EditProfile.jsx";
import NotificationBell from "./NotificationBell.jsx";
import { PendingInvitations } from "../pages/WorkspaceSetup.jsx";
import { billing, can } from "../workspaceAccess.js";
import api from "../api/axiosInstance.js";

const icons = {
  person: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2",
  firm: "M3 21h18M5 21V6l10-3v18M15 10h4v11M9 9h2M9 13h2M9 17h2",
  chevron: "m7 10 5 5 5-5",
  check: "m5 12 4 4L19 6",
  add: "M12 5v14M5 12h14",
  mail: "M3 5h18v14H3zM3 6l9 7 9-7",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 5 2.25c-1 .75-2 1-2 2.75m0 3h.01",
};

function Icon({ name, className = "size-5" }) {
  return <svg className={`shrink-0 ${className}`} aria-hidden="true" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>;
}

const panel = "absolute z-40 rounded-2xl border border-slate-200 bg-white text-sm text-slate-900 shadow-[0_12px_36px_-8px_rgba(15,23,42,0.22)]";
const action = "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-slate-50";

function useDropdown() {
  const root = useRef(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const outside = event => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);
  function onKeyDown(event) {
    if (event.key === "Escape" && open) {
      root.current.querySelector('[aria-expanded="true"], input')?.focus();
      setOpen(false);
    }
  }
  return { open, setOpen, container: { ref: root, onKeyDown } };
}

const workspaceName = org => org.is_personal && org.name === "Personal workspace" ? "My CA Practice" : org.name;

function WorkspaceName({ org }) {
  return <span className="min-w-0 flex-1 text-left">
    <span className="block truncate text-sm font-semibold">{workspaceName(org)}</span>
    <span className="mt-0.5 block truncate text-xs capitalize opacity-75">
      {org.is_personal ? "Personal workspace" : `Organization · ${org.role}`}
    </span>
  </span>;
}

function WorkspaceSwitcher({ organization, organizations, invitations, onJoined }) {
  const { open, setOpen, container } = useDropdown();
  const dialog = useRef(null);
  const home = organization ? `/organizations?organization=${organization.id}` : "/organizations";
  return <div {...container} className="relative mr-auto shrink-0 md:w-48 lg:w-56 xl:w-64">
    <button type="button" aria-label={`Select workspace, ${organization ? workspaceName(organization) : "no workspace"}`} aria-expanded={open}
      onClick={() => setOpen(!open)}
      className="flex w-full items-center justify-center h-10 gap-1 rounded-xl border border-slate-200 bg-white px-2 text-slate-800 transition hover:border-indigo-300 hover:bg-indigo-50 focus-visible:outline-indigo-600 md:h-13 md:gap-3 md:px-3">
      <Icon name={organization?.is_personal ? "person" : "firm"} className="size-5 text-indigo-600" />
      <span className="hidden min-w-0 flex-1 md:flex">{organization ? <WorkspaceName org={organization} /> : "Workspaces"}</span>
      <Icon name="chevron" className={`size-4 text-slate-500 ${open ? "rotate-180" : ""}`} />
    </button>
    {open && <section aria-label="Your Workspaces" className={`${panel} left-0 top-full mt-2 max-h-[calc(100dvh-5rem)] w-[min(20rem,calc(100vw-7rem))] overflow-y-auto p-2.5`}>
      <h2 className="px-3 pb-2 pt-1 font-semibold">Your Workspaces</h2>
      {organizations.map(org => {
        const selected = org.id === organization?.id;
        return <Link key={org.id} to={`/organizations?organization=${org.id}`} aria-current={selected ? "true" : undefined}
          onClick={() => setOpen(false)} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ${selected ? "bg-violet-50" : "hover:bg-slate-50"}`}>
          <Icon name={org.is_personal ? "person" : "firm"} className={selected ? "size-5 text-violet-700" : "size-5 text-slate-600"} />
          <WorkspaceName org={org} />
          {selected && <Icon name="check" className="size-5 text-violet-700" />}
        </Link>;
      })}
      <div className="mt-2 border-t border-slate-200 pt-1">
        <Link className={`${action} text-violet-700`} to={`${home}${organization ? "&" : "?"}create=1`} onClick={() => setOpen(false)}>
          <Icon name="add" />Create New Workspace
        </Link>
        <button className={action} onClick={() => { setOpen(false); dialog.current.showModal(); }}>
          <Icon name="mail" />View Invitations
          {!!invitations.length && <span className="ml-auto rounded-full bg-violet-100 px-2 text-violet-700">{invitations.length}</span>}
        </button>
      </div>
    </section>}
    <dialog ref={dialog} aria-label="Workspace invitations" className="m-auto w-[min(30rem,90vw)] rounded-2xl p-6 text-slate-900 backdrop:bg-slate-950/40">
      {invitations.length ? <PendingInvitations invitations={invitations} onJoined={(...args) => {
        dialog.current.close();
        onJoined(...args);
      }} /> : <p>You have no pending invitations.</p>}
      <button className="mt-4 text-sm font-semibold text-indigo-700" onClick={() => dialog.current.close()}>Close</button>
    </dialog>
  </div>;
}

const sources = [
  ["Client", "/clients", "/clients", row => row.client_name],
  ["Case", "/cases", "/cases", row => `${row.case_number} · ${row.case_title}`],
  ["Hearing", "/hearings", "/cases/hearings", row => row.title],
  ["Invoice", "/invoices", "/invoices", row => row.invoice_number || `Draft #${row.id}`],
];

function WorkspaceSearch({ organization }) {
  const { open, setOpen, container } = useDropdown();
  const [query, setQuery] = useState("");
  const [response, setResponse] = useState(null);
  const input = useRef(null);
  const navigate = useNavigate();
  const term = query.trim();
  const invoices = billing(organization);
  const org = organization.id;
  const results = response?.term === term ? response.items : null;

  useEffect(() => {
    const shortcut = event => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && !document.querySelector("dialog[open]")) {
        event.preventDefault();
        input.current.focus();
        input.current.select();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [setOpen]);

  useEffect(() => {
    if (!open || term.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const requests = sources.filter(([, path]) => path !== "/invoices" || invoices)
        .map(async ([type, path, route, label]) => {
          const { data } = await api.get(path, {
            params: { organization: org, search: term, limit: 4 },
            signal: controller.signal,
          });
          return data.data.slice(0, 4).map(row => ({
            type, title: label(row), url: `${route}/${row.id}?organization=${org}`,
          }));
        });
      const responses = await Promise.allSettled(requests);
      if (!controller.signal.aborted) setResponse({
        term, items: responses.flatMap(r => r.value || []), failed: responses.some(r => r.status === "rejected"),
      });
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [term, org, invoices, open]);

  function clear() {
    setOpen(false);
    setQuery("");
    setResponse(null);
  }

  return <div {...container} className="min-w-0 flex-1 sm:max-w-md lg:relative">
    <label className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-slate-500 focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-100">
      <Icon name="search" className="size-4" />
      <input ref={input} type="search" aria-label="Search workspace" maxLength={100} value={query}
        onFocus={() => setOpen(true)} onChange={e => { setOpen(true); setQuery(e.target.value); }}
        onKeyDown={e => {
          if (e.key === "Enter" && open && results?.length) { navigate(results[0].url); clear(); }
        }}
        placeholder={invoices ? "Search clients, cases, hearings, invoices…" : "Search clients, cases, hearings…"}
        className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-500" />
      <kbd className="hidden shrink-0 rounded border border-slate-200 bg-white px-1.5 text-xs lg:block">⌘ K</kbd>
    </label>
    {open && term.length >= 2 && <div className={`${panel} inset-x-3 top-16 max-h-[55dvh] lg:inset-x-0 lg:top-12 overflow-auto p-2`}>
      <p role="status" className="px-3 py-2 text-xs text-slate-500">
        {!results ? "Searching…" : response.failed ? "Some results are unavailable." : results.length ? "Search results" : "No matches in this workspace."}
      </p>
      {results?.map(item => <Link key={item.url} to={item.url} onClick={clear} className={action}>
        <span className="w-14 shrink-0 text-xs text-slate-500">{item.type}</span><span className="truncate">{item.title}</span>
      </Link>)}
    </div>}
  </div>;
}

export default function WorkspaceHeader({ organization, organizations, invitations, onJoined, user, onProfileSaved, logout, unreadCount, setUnreadCount }) {
  const { open, setOpen, container } = useDropdown();
  const settings = useRef(null);
  const profile = useRef(null);
  const showSettings = organization && !organization.is_personal && can(organization, "settings");
  const [help, setHelp] = useState(false);
  const name = user.full_name || user.first_name || user.email;
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
  return <header className="sticky top-0 z-30 flex h-[76px] items-center justify-end gap-2 border-b border-slate-200 bg-white px-3 sm:gap-5 sm:px-7">
    <WorkspaceSwitcher organization={organization} organizations={organizations} invitations={invitations} onJoined={onJoined} />
    {organization && <>
      <WorkspaceSearch organization={organization} />
      <NotificationBell organizationId={organization.id} count={unreadCount} setCount={setUnreadCount} />
    </>}
    <div {...container} className="relative flex shrink-0 items-center gap-4">
      <button aria-label="Help" aria-expanded={open && help} className="hidden text-slate-700 hover:text-indigo-700 sm:block"
        onClick={() => { setOpen(!open || !help); setHelp(true); }}><Icon name="help" /></button>
      <button aria-label={`Account, ${name}`} aria-expanded={open && !help} onClick={() => { setOpen(!open || help); setHelp(false); }}
        className="flex items-center gap-2 sm:border-l sm:border-slate-200 sm:pl-5">
        <span className="grid size-9 place-items-center rounded-full bg-violet-100 text-sm font-semibold text-violet-800">{initials}</span>
        <span className="hidden max-w-36 truncate text-sm font-semibold lg:block">{name}</span>
        <Icon name="chevron" className="hidden size-4 sm:block" />
      </button>
      {open && <div className={`${panel} right-0 top-12 w-[min(17rem,calc(100vw-7rem))] p-3`}>
        {help ? <p className="p-1 leading-6">Switch workspaces to the left of search. Press ⌘ K or Ctrl K to search your current workspace.</p> : <>
          <p className="break-words px-3 pt-1 font-semibold">{name}</p>
          <p className="mb-2 break-all border-b border-slate-100 px-3 pb-3 text-xs text-slate-500">{user.email}</p>
          <button className={action} aria-haspopup="dialog" onClick={() => {
            setOpen(false);
            profile.current.showModal();
          }}>Edit profile</button>
          {showSettings && <button className={action} onClick={() => {
            setOpen(false);
            settings.current.showModal();
          }}>Organization settings</button>}
          {organization && <Link className={action} to={`/notification-preferences?organization=${organization.id}`} onClick={() => setOpen(false)}>Notification preferences</Link>}
          <button className={action} onClick={logout}>Log out</button>
        </>}
      </div>}
    </div>
    <EditProfile dialog={profile} user={user} onSaved={onProfileSaved} />
    {showSettings && <dialog key={organization.id} ref={settings} aria-labelledby="organization-settings-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-6 text-slate-900 shadow-2xl backdrop:bg-slate-950/40">
      <form method="dialog">
        <div className="flex items-center justify-between">
          <h2 id="organization-settings-title" className="text-xl font-bold">Organization settings</h2>
          <button aria-label="Close settings" className="rounded-lg p-2 text-xl text-slate-500 hover:bg-slate-100">×</button>
        </div>
        <dl className="mt-6 space-y-4 text-sm">
          <div><dt className="text-slate-500">Organization name</dt><dd className="mt-1 break-words font-semibold">{organization.name}</dd></div>
          <div><dt className="text-slate-500">Your role</dt><dd className="mt-1 font-semibold capitalize">{organization.role}</dd></div>
          <div><dt className="text-slate-500">Created</dt><dd className="mt-1 font-semibold">
            {organization.created_at ? new Date(organization.created_at).toLocaleDateString(undefined, { dateStyle: "medium" }) : "—"}
          </dd></div>
        </dl>
        <button className="mt-7 w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700">Done</button>
      </form>
    </dialog>}
  </header>;
}
