import { useMemo, useState } from "react";
import SearchableSelect from "./SearchableSelect.jsx";

const CaseTeamPicker = ({ members, primaryId, supportingIds, onPrimaryChange, onSupportingChange }) => {
  const [search, setSearch] = useState("");
  const memberOptions = useMemo(() => members.map((member) => ({
    value: String(member.id),
    label: [member.first_name, member.last_name].filter(Boolean).join(" ") || member.email,
  })), [members]);
  const selectedMembers = members.filter((member) => supportingIds.includes(String(member.id)));
  const availableMembers = members.filter((member) =>
    String(member.id) !== String(primaryId) &&
    [member.first_name, member.last_name, member.email].filter(Boolean).join(" ").toLowerCase().includes(search.trim().toLowerCase()),
  );

  const toggleSupporting = (memberId, checked) => {
    onSupportingChange(checked
      ? [...new Set([...supportingIds, String(memberId)])]
      : supportingIds.filter((id) => id !== String(memberId)));
  };

  return (
    <section className="mt-6 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4 sm:p-5" aria-labelledby="case-team-heading">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div><h3 id="case-team-heading" className="text-sm font-semibold text-slate-900">Assigned team</h3><p className="mt-1 text-xs leading-5 text-slate-500">Choose one primary owner, then add supporting employees from this organization.</p></div>
        <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 shadow-sm">{(primaryId ? 1 : 0) + supportingIds.length} selected</span>
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div>
          <label htmlFor="assigned_to_user_id" className="block text-sm font-medium text-slate-700">Primary responsible employee <span className="text-rose-500">*</span></label>
          <SearchableSelect id="assigned_to_user_id" label="primary responsible employee" value={primaryId} options={memberOptions} onChange={onPrimaryChange} placeholder="Select a primary employee" />
          <p className="mt-1.5 text-xs text-slate-400">This employee owns the case and appears as the primary assignee.</p>
        </div>
        <div>
          <label htmlFor="supporting-search" className="block text-sm font-medium text-slate-700">Supporting employees</label>
          <div className="relative mt-2"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg><input id="supporting-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find an employee by name or email" className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10" /></div>
          <div className="mt-2 max-h-52 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5">
            {availableMembers.length ? availableMembers.map((member) => {
              const memberId = String(member.id);
              const checked = supportingIds.includes(memberId);
              const name = [member.first_name, member.last_name].filter(Boolean).join(" ") || member.email;
              return <label key={member.id} className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 transition ${checked ? "bg-indigo-50" : "hover:bg-slate-50"}`}><input type="checkbox" checked={checked} onChange={(event) => toggleSupporting(memberId, event.target.checked)} className="h-4 w-4 rounded border-slate-300 accent-indigo-600"/><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">{name.slice(0, 1).toUpperCase()}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-slate-800">{name}</span><span className="block truncate text-xs text-slate-400">{member.email}</span></span><span className="text-[11px] font-medium text-slate-400">Supporting</span></label>;
            }) : <p className="px-3 py-5 text-center text-sm text-slate-500">{members.length < 2 ? "Add another active organization member to build a team." : "No employees match your search."}</p>}
          </div>
        </div>
      </div>
      {selectedMembers.length > 0 && <div className="mt-4 border-t border-indigo-100 pt-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Supporting team · {selectedMembers.length}</p><div className="mt-2 flex flex-wrap gap-2">{selectedMembers.map((member) => { const name = [member.first_name, member.last_name].filter(Boolean).join(" ") || member.email; return <span key={member.id} className="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-white py-1 pl-3 pr-1 text-xs font-medium text-slate-700"><span className="max-w-52 truncate">{name}</span><button type="button" onClick={() => toggleSupporting(member.id, false)} aria-label={`Remove ${name} from supporting team`} className="flex h-6 w-6 items-center justify-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600">×</button></span>; })}</div></div>}
    </section>
  );
};

export default CaseTeamPicker;
