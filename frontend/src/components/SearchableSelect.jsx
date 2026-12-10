import { useEffect, useId, useRef, useState } from "react";

const SearchableSelect = ({
  label,
  id,
  value = "",
  options = [],
  onChange,
  placeholder = "Select an option",
  allowCustom = false,
  disabled = false,
  className = "",
}) => {
  const generatedId = useId();
  const listId = `select-options-${generatedId}`;
  const rootRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const selected = options.find((option) => String(option.value) === String(value));
  const filtered = options.filter((option) => option.label.toLowerCase().includes(query.trim().toLowerCase()));
  const hasExactMatch = options.some((option) => option.label.toLowerCase() === query.trim().toLowerCase());
  const canUseCustom = allowCustom && query.trim() && !hasExactMatch;
  const itemCount = filtered.length + (canUseCustom ? 1 : 0);

  useEffect(() => {
    if (!isOpen) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!rootRef.current?.contains(event.target)) {
        setIsOpen(false);
        setQuery("");
        setActiveIndex(0);
      }
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, [isOpen]);

  const close = () => {
    setIsOpen(false);
    setQuery("");
    setActiveIndex(0);
  };

  const choose = (nextValue) => {
    onChange(nextValue);
    close();
  };

  const handleKeyDown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, Math.max(itemCount - 1, 0)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter" && itemCount > 0) {
      event.preventDefault();
      if (canUseCustom && activeIndex === filtered.length) choose(query.trim());
      else if (filtered[activeIndex]) choose(filtered[activeIndex].value);
    }
  };

  return (
    <div ref={rootRef} className={`relative mt-2 min-h-12 ${className}`}>
      {!isOpen ? (
        <button
          type="button"
          id={id}
          aria-label={`${label}: ${selected?.label || (value ? String(value) : placeholder)}`}
          aria-haspopup="listbox"
          aria-expanded="false"
          disabled={disabled}
          onClick={() => setIsOpen(true)}
          className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm text-slate-800 outline-none transition hover:border-slate-300 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
        >
          <span className={selected || value ? "truncate" : "truncate text-slate-400"}>{selected?.label || (value ? String(value) : placeholder)}</span>
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400"><path d="m5 7.5 5 5 5-5" /></svg>
        </button>
      ) : (
        <div className="absolute inset-x-0 top-0 z-30 overflow-hidden rounded-xl border border-indigo-200 bg-white shadow-xl shadow-slate-900/10 ring-4 ring-indigo-500/10">
          <div className="relative border-b border-slate-100">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>
            <input
              autoFocus
              role="combobox"
              id={id ? `${id}-search` : undefined}
              aria-label={`Search ${label.toLowerCase()}`}
              aria-controls={listId}
              aria-expanded="true"
              aria-autocomplete="list"
              aria-activedescendant={itemCount ? `${listId}-option-${activeIndex}` : undefined}
              value={query}
              onChange={(event) => { setQuery(event.target.value); setActiveIndex(0); }}
              onKeyDown={handleKeyDown}
              placeholder={`Search ${label.toLowerCase()}…`}
              className="h-12 w-full bg-white pl-10 pr-4 text-sm text-slate-800 outline-none placeholder:text-slate-400"
            />
          </div>
          <div id={listId} role="listbox" aria-label={label} className="max-h-60 overflow-y-auto p-1.5">
            {filtered.map((option, index) => (
              <button key={String(option.value)} type="button" id={`${listId}-option-${index}`} role="option" aria-selected={String(option.value) === String(value)} onMouseEnter={() => setActiveIndex(index)} onClick={() => choose(option.value)} className={`flex min-h-10 w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition ${index === activeIndex ? "bg-indigo-50 text-indigo-800" : "text-slate-700 hover:bg-slate-50"}`}>
                <span className="truncate">{option.label}</span>
                {String(option.value) === String(value) && <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="h-4 w-4 shrink-0 text-indigo-600"><path d="m4 10 4 4 8-8"/></svg>}
              </button>
            ))}
            {canUseCustom && <button type="button" id={`${listId}-option-${filtered.length}`} role="option" aria-selected={activeIndex === filtered.length} onMouseEnter={() => setActiveIndex(filtered.length)} onClick={() => choose(query.trim())} className={`flex min-h-10 w-full items-center rounded-lg px-3 py-2 text-left text-sm transition ${activeIndex === filtered.length ? "bg-indigo-50 text-indigo-800" : "text-slate-700 hover:bg-slate-50"}`}>Use “{query.trim()}”</button>}
            {itemCount === 0 && <p className="px-3 py-5 text-center text-sm text-slate-500">No matches found</p>}
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2 text-[11px] text-slate-400"><span>↑ ↓ to navigate</span><button type="button" onClick={close} className="rounded px-1.5 py-0.5 font-medium text-slate-500 hover:bg-slate-100">Esc to close</button></div>
        </div>
      )}
    </div>
  );
};

export default SearchableSelect;
