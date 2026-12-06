/**
 * "Whose calendar?" — on the calendar layout, pick one support worker or one participant (or everyone) and the
 * calendar shows only their shifts. It sets the roster's ordinary filter, so the filter chips show and clear it too.
 */
import { CalendarDays, Check, ChevronDown, Search, UserRound, UsersRound, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { OPEN_SHIFTS, type RosterFilterOption, type RosterFilterValue } from "./RosterFilter";

type Tab = "workers" | "participants";
const initials = (name: string) => name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();

export function CalendarPersonPicker({ workers, participants, value, onChange }: {
  workers: RosterFilterOption[];
  participants: RosterFilterOption[];
  value: RosterFilterValue;
  onChange: (next: RosterFilterValue) => void;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("workers");
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);

  const labelOf = (kind: Tab, key: string) => (kind === "workers" ? workers : participants).find((option) => option.key === key)?.label ?? value.labels?.[key] ?? (key === OPEN_SHIFTS ? "Open shifts" : "Someone not on this roster");
  const chosen = [
    ...value.workers.map((key) => ({ kind: "workers" as Tab, key, label: labelOf("workers", key) })),
    ...value.participants.map((key) => ({ kind: "participants" as Tab, key, label: labelOf("participants", key) })),
  ];

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setTab(value.participants.length && !value.workers.length ? "participants" : "workers");
    search.current?.focus();
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const list = useMemo(() => {
    const options = (tab === "workers" ? workers : participants).filter((option) => option.key !== OPEN_SHIFTS);
    const term = query.trim().toLowerCase();
    return term ? options.filter((option) => option.label.toLowerCase().includes(term)) : options;
  }, [tab, workers, participants, query]);

  // Each tick applies straight away, so the calendar behind updates while the window stays open.
  const toggle = (kind: Tab, key: string, label: string) => {
    const current = value[kind];
    const next = current.includes(key) ? current.filter((item) => item !== key) : [...current, key];
    onChange({ ...value, [kind]: next, labels: { ...(value.labels ?? {}), [key]: label } });
  };
  const clear = () => onChange({ workers: [], participants: [], labels: value.labels });

  const buttonLabel = chosen.length === 0 ? "Everyone’s calendar"
    : chosen.length === 1 ? chosen[0]!.label
    : `${chosen[0]!.label} +${chosen.length - 1} more`;
  const countIn = (kind: Tab) => value[kind].length;

  return (
    <>
      <span className="inline-flex items-center">
        <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" title={chosen.map((item) => item.label).join(", ") || undefined}
          className={`inline-flex min-h-9 max-w-[320px] items-center gap-2 rounded-[9px] border px-3 text-[12.5px] font-semibold transition-colors ${chosen.length ? "rounded-r-none border-brand-500 bg-[#f4f6f5] text-ink" : "border-line bg-white text-copy hover:border-[#dfe4e1]"}`}>
          {chosen.length === 1 ? (chosen[0]!.kind === "workers" ? <UsersRound size={15} className="shrink-0" /> : <UserRound size={15} className="shrink-0" />) : <CalendarDays size={15} className="shrink-0" />}
          <span className="truncate">{buttonLabel}</span>
          {chosen.length === 1 && <span className="shrink-0 font-normal text-ink">· {chosen[0]!.kind === "workers" ? "worker" : "participant"}</span>}
          <ChevronDown size={14} className="shrink-0 opacity-60" />
        </button>
        {chosen.length > 0 && (
          <button type="button" aria-label="Show everyone’s calendar" title="Show everyone" onClick={clear}
            className="grid min-h-9 w-8 place-items-center rounded-r-[9px] border border-l-0 border-brand-500 bg-[#f4f6f5] text-ink hover:bg-[#eceeed]">
            <X size={14} />
          </button>
        )}
      </span>

      {open && (
        <div className="fixed inset-0 z-[120] grid place-items-center bg-[rgba(20,24,32,.22)] p-4" onPointerDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="calendar-person-title" className="pop-in flex max-h-[min(680px,calc(100dvh-32px))] w-[min(460px,100%)] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-[0_24px_60px_rgba(20,24,32,.25)]">
            <header className="flex items-start justify-between gap-3 border-b border-line px-5 pb-4 pt-5">
              <div>
                <h2 id="calendar-person-title" className="m-0 text-[16px]! font-semibold! text-ink">Whose calendar?</h2>
                <p className="m-0 mt-1 text-[12.5px] leading-5 text-muted">Tick support workers or participants. The calendar shows their shifts as you choose.</p>
              </div>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-lg border-0 bg-transparent text-muted hover:bg-[#f2f5f8]"><X size={17} /></button>
            </header>


            {value.workers.length > 0 && value.participants.length > 0 && <p className="m-0 border-b border-line bg-[#f8fafc] px-5 py-2.5 text-[12px] leading-4 text-muted">With workers and participants both ticked, you see shifts where those workers support those participants.</p>}
            <div className="grid gap-3 px-5 pt-4">
              <div role="tablist" className="grid grid-cols-2 rounded-lg bg-[#ecf3fa] p-1">
                {([["workers", "Support workers", UsersRound], ["participants", "Participants", UserRound]] as const).map(([kind, label, Icon]) => (
                  <button key={kind} role="tab" type="button" aria-selected={tab === kind} onClick={() => setTab(kind)}
                    className={`flex items-center justify-center gap-1.5 rounded-md border-0 py-2 text-[12.5px] font-bold ${tab === kind ? "bg-white text-[#4682c6] shadow-sm" : "bg-transparent text-[#858593]"}`}>
                    <Icon size={14} />{label}{countIn(kind) > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-brand-600 px-1 text-[11px] text-[#fff]">{countIn(kind)}</span>}
                  </button>
                ))}
              </div>
              <label className="relative block">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input ref={search} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={tab === "workers" ? "Search support workers…" : "Search participants…"}
                  className="h-10 w-full rounded-[10px] border border-line bg-white pl-9 pr-3 text-[13px] outline-none focus:border-[#aab3ae]" />
              </label>
            </div>

            <ul className="m-0 grid min-h-0 flex-1 list-none content-start gap-1 overflow-y-auto p-3">
              {list.length === 0 && <li className="px-3 py-8 text-center text-[13px] text-muted">{query ? "No one matches that search." : tab === "workers" ? "No support workers on this roster yet." : "No participants on this roster yet."}</li>}
              {list.map((option) => {
                const selected = value[tab].includes(option.key);
                return (
                  <li key={option.key}>
                    <button type="button" role="checkbox" aria-checked={selected} onClick={() => toggle(tab, option.key, option.label)}
                      className={`flex w-full items-center gap-3 rounded-xl border-0 px-3 py-2.5 text-left hover:bg-[#f4f7fb] ${selected ? "bg-[#f4f6f5]" : "bg-transparent"}`}>
                      <span className={`grid size-5 shrink-0 place-items-center rounded-md border ${selected ? "border-brand-600 bg-brand-600 text-[#fff]" : "border-[#c9d0cc] bg-white"}`}>{selected && <Check size={13} strokeWidth={3} />}</span>
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#eceeed] text-[12px] font-semibold text-copy">{initials(option.label)}</span>
                      <span className="min-w-0 flex-1"><strong className="block truncate text-[13px] font-semibold text-ink">{option.label}</strong>{option.detail && <span className="block truncate text-[11.5px] text-[#94591d]">{option.detail}</span>}<span className="text-[12px] text-muted tabular-nums">{option.count ? `${option.count} ${option.count === 1 ? "shift" : "shifts"} in this period` : "No shifts in this period"}</span></span>
                    </button>
                  </li>
                );
              })}
            </ul>

            <footer className="sticky bottom-0 flex items-center justify-between gap-3 border-t border-line bg-white px-5 py-3.5">
              <span className="flex items-center gap-3 text-[12.5px] text-muted">
                {chosen.length ? `${chosen.length} selected` : "Showing everyone"}
                {chosen.length > 0 && <button type="button" onClick={clear} className="border-0 bg-transparent p-0 text-[12.5px] font-semibold text-ink">Clear all</button>}
              </span>
              <button type="button" className="primary-button min-w-[110px] justify-center" onClick={() => setOpen(false)}>Done</button>
            </footer>
          </div>
        </div>
      )}
    </>
  );
}
