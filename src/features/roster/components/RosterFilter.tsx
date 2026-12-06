import { Check, ListFilter, Search, UserRound, UsersRound, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Page } from "../../../types";

/** Who the roster is narrowed to. Keys are ids in a live workspace (names in the demo); "open" means shifts with no worker. */
export interface RosterFilterValue { workers: string[]; participants: string[]; labels?: Record<string, string> }
export interface RosterFilterOption { key: string; label: string; count: number; /** Tells apart two people with the same name (e.g. their email). */ detail?: string }
export const OPEN_SHIFTS = "open";
const KEY = "provider-ai-roster-filter";
export const emptyFilter: RosterFilterValue = { workers: [], participants: [] };
export const isFiltering = (value: RosterFilterValue) => value.workers.length > 0 || value.participants.length > 0;

/** The filter kept for this browser tab, so it is still there after visiting another screen. */
export function storedFilter(): RosterFilterValue {
  try { const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as RosterFilterValue | null; return saved && Array.isArray(saved.workers) && Array.isArray(saved.participants) ? saved : emptyFilter; } catch { return emptyFilter; }
}
export function storeFilter(value: RosterFilterValue) { try { sessionStorage.setItem(KEY, JSON.stringify(value)); } catch { /* not kept between screens; still applied here */ } }

/** Open the roster already narrowed to some people, e.g. from a worker's profile or a participant's record. */
export function openRosterFor(people: { workers?: Array<{ id: string; name: string }>; participants?: Array<{ id: string; name: string }> }) {
  const labels = Object.fromEntries([...(people.workers ?? []), ...(people.participants ?? [])].map((person) => [person.id, person.name]));
  storeFilter({ workers: (people.workers ?? []).map((person) => person.id), participants: (people.participants ?? []).map((person) => person.id), labels });
  window.dispatchEvent(new CustomEvent("provider-navigate", { detail: "roster" as Page }));
}

/** Selected keys that are not among this period's options still need a name, so they can be seen and removed. */
function withSelected(options: RosterFilterOption[], selected: string[], labels: Record<string, string> = {}): RosterFilterOption[] {
  const known = new Set(options.map((option) => option.key));
  return [...options, ...selected.filter((key) => !known.has(key)).map((key) => ({ key, label: labels[key] ?? (key === OPEN_SHIFTS ? "No worker yet" : "Someone not on this roster"), count: 0 }))];
}

/** The Filter button and its panel: tick any number of workers and participants. Changes apply straight away. */
export function RosterFilter({ workers, participants, value, onChange }: { workers: RosterFilterOption[]; participants: RosterFilterOption[]; value: RosterFilterValue; onChange: (next: RosterFilterValue) => void }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"workers" | "participants">("workers");
  const [query, setQuery] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    search.current?.focus();
    const outside = (event: PointerEvent) => { if (box.current && !box.current.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", outside); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);
  const list = tab === "workers" ? withSelected(workers, value.workers, value.labels) : withSelected(participants, value.participants, value.labels);
  const chosen = tab === "workers" ? value.workers : value.participants;
  const shown = useMemo(() => { const term = query.trim().toLowerCase(); return term ? list.filter((option) => option.label.toLowerCase().includes(term)) : list; }, [list, query]);
  const toggle = (key: string) => { const next = chosen.includes(key) ? chosen.filter((item) => item !== key) : [...chosen, key]; onChange({ ...value, [tab]: next }); };
  const total = value.workers.length + value.participants.length;

  return (
    <div ref={box} className="relative">
      <button type="button" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((current) => !current)}
        className={`inline-flex min-h-9 items-center gap-1.5 rounded-[9px] border px-3 text-[12.5px] font-semibold transition-colors ${total ? "border-brand-500 bg-[#f4f6f5] text-ink" : "border-line bg-white text-copy hover:border-[#dfe4e1]"}`}>
        <ListFilter className="size-4" />Filter{total > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-brand-600 px-1 text-[11px] text-[#fff]">{total}</span>}
      </button>
      {open && (
        <div role="dialog" aria-label="Filter the roster" className="pop-in absolute right-0 top-[calc(100%+8px)] z-[60] flex w-[min(360px,calc(100vw-32px))] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-[0_18px_50px_rgba(20,24,32,.18)] max-[760px]:left-0 max-[760px]:right-auto">
          <div role="tablist" className="grid grid-cols-2 gap-1 border-b border-line p-1.5">
            {([["workers", "Workers", UserRound, value.workers.length], ["participants", "Participants", UsersRound, value.participants.length]] as const).map(([id, label, Icon, count]) => (
              <button key={id} role="tab" type="button" aria-selected={tab === id} onClick={() => { setTab(id); setQuery(""); }} className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border-0 text-[13px] font-semibold transition-colors ${tab === id ? "bg-pine-900 text-[#fff]" : "bg-transparent text-copy hover:bg-canvas"}`}>
                <Icon className="size-4" />{label}{count > 0 && <span className={`rounded-full px-1.5 text-[11px] ${tab === id ? "bg-white/20" : "bg-[#eceeed] text-ink"}`}>{count}</span>}
              </button>
            ))}
          </div>
          <label className="m-2.5 flex min-h-9 items-center gap-2 rounded-lg border border-line px-2.5 text-[13px] focus-within:border-[#aab3ae]">
            <Search className="size-4 text-muted" /><input ref={search} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={tab === "workers" ? "Search workers…" : "Search participants…"} className="min-w-0 flex-1 border-0 bg-transparent outline-0" />
            {query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="grid size-6 place-items-center rounded border-0 bg-transparent text-muted"><X className="size-3.5" /></button>}
          </label>
          <ul className="m-0 max-h-[300px] list-none overflow-y-auto px-1.5 pb-1.5" aria-label={tab === "workers" ? "Workers" : "Participants"}>
            {shown.length === 0 && <li className="px-3 py-6 text-center text-[13px] text-muted">Nobody matches “{query}”.</li>}
            {shown.map((option) => {
              const on = chosen.includes(option.key);
              return (
                <li key={option.key}>
                  <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(option.key)} className={`flex w-full items-center gap-2.5 rounded-lg border-0 px-2.5 py-2 text-left text-[13.5px] transition-colors ${on ? "bg-[#f4f6f5]" : "bg-transparent hover:bg-canvas"}`}>
                    <span className={`grid size-[18px] shrink-0 place-items-center rounded-[5px] border-2 transition-colors ${on ? "border-brand-600 bg-brand-600 text-[#fff]" : "border-[#c6ceca] bg-white"}`}>{on && <Check className="size-3" strokeWidth={3} />}</span>
                    <span className={`min-w-0 flex-1 truncate ${option.key === OPEN_SHIFTS ? "font-semibold text-[#94591d]" : "text-ink"}`}>{option.label}{option.detail && <span className="block truncate text-[11px] font-normal text-muted">{option.detail}</span>}</span>
                    <span className="shrink-0 text-[12px] tabular-nums text-muted">{option.count ? `${option.count} ${option.count === 1 ? "shift" : "shifts"}` : "none in view"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <footer className="flex items-center justify-between gap-2 border-t border-line bg-[#fbfcfb] px-3 py-2.5">
            <button type="button" disabled={!total} onClick={() => onChange(emptyFilter)} className="border-0 bg-transparent p-0 text-[13px] font-semibold text-ink disabled:text-muted disabled:opacity-60">Clear all</button>
            <button type="button" className="primary-button min-h-8!" onClick={() => setOpen(false)}>Done</button>
          </footer>
        </div>
      )}
    </div>
  );
}

/** Under the toolbar while filtering: who the roster is narrowed to, each removable, and how much of the week that leaves. */
export function RosterFilterChips({ workers, participants, value, onChange, shown, total }: { workers: RosterFilterOption[]; participants: RosterFilterOption[]; value: RosterFilterValue; onChange: (next: RosterFilterValue) => void; shown: number; total: number }) {
  if (!isFiltering(value)) return null;
  const name = (options: RosterFilterOption[], key: string) => withSelected(options, [key], value.labels).find((option) => option.key === key)?.label ?? key;
  const chip = (group: "workers" | "participants", key: string, label: string) => (
    <span key={`${group}-${key}`} className="pop-in inline-flex min-h-8 items-center gap-1.5 rounded-full border border-[#dfe4e1] bg-white py-0.5 pl-3 pr-1 text-[12.5px] font-medium text-ink">
      {group === "workers" ? <UserRound className="size-3.5 text-ink" /> : <UsersRound className="size-3.5 text-ink" />}{label}
      <button type="button" aria-label={`Stop filtering by ${label}`} onClick={() => onChange({ ...value, [group]: value[group].filter((item) => item !== key) })} className="grid size-6 place-items-center rounded-full border-0 bg-transparent text-muted transition-colors hover:bg-[#f4f6f5] hover:text-ink"><X className="size-3.5" /></button>
    </span>
  );
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-[#e6eae8] bg-[#fafbfa] px-3 py-2" role="status">
      <span className="text-[12.5px] font-semibold text-ink">Showing {shown} of {total} {total === 1 ? "shift" : "shifts"} in view for</span>
      {value.workers.map((key) => chip("workers", key, name(workers, key)))}
      {value.participants.map((key) => chip("participants", key, name(participants, key)))}
      <button type="button" onClick={() => onChange(emptyFilter)} className="ml-auto border-0 bg-transparent p-0 text-[12.5px] font-semibold text-ink hover:underline">Show everyone</button>
    </div>
  );
}
