/**
 * The recruitment board's controls: which job the board is showing, and the filters and sort order for its cards.
 * Choices are remembered on this device so the board opens the way it was left.
 */
import { ArrowDownWideNarrow, BarChart3, BriefcaseBusiness, Check, ChevronDown, ListChecks, MapPin, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Candidate, Job } from "../../../types";
import { channelName } from "../channels";

export type MatchFilter = "any" | "strong" | "good" | "low" | "unscored";
export type SortOrder = "newest" | "best" | "oldest" | "name";
export interface BoardFilters { channels: string[]; match: MatchFilter; within: 0 | 7 | 30; sort: SortOrder }
export const defaultFilters: BoardFilters = { channels: [], match: "any", within: 0, sort: "newest" };
const STORAGE = "provider-ai-recruitment-board";

export function useBoardState() {
  const saved = (() => { try { return JSON.parse(localStorage.getItem(STORAGE) ?? "{}") as { job?: string; filters?: BoardFilters }; } catch { return {}; } })();
  const [job, setJob] = useState<string>(saved.job ?? "all");
  const [filters, setFilters] = useState<BoardFilters>({ ...defaultFilters, ...saved.filters });
  useEffect(() => { localStorage.setItem(STORAGE, JSON.stringify({ job, filters })); }, [job, filters]);
  return { job, setJob, filters, setFilters };
}

const matchChoices: Array<[MatchFilter, string]> = [["any", "Any match"], ["strong", "Strong · 80% or more"], ["good", "Good · 55–79%"], ["low", "Low · under 55%"], ["unscored", "Not scored yet"]];
const sortChoices: Array<[SortOrder, string]> = [["newest", "Newest first"], ["best", "Best match first"], ["oldest", "Oldest first"], ["name", "Name A–Z"]];
const withinChoices: Array<[BoardFilters["within"], string]> = [[0, "Any time"], [7, "Last 7 days"], [30, "Last 30 days"]];

/** Applies the filters and sort to a list of candidates. */
export function applyBoardFilters(candidates: Candidate[], filters: BoardFilters) {
  const cutoff = filters.within ? Date.now() - filters.within * 86_400_000 : 0;
  const kept = candidates.filter((candidate) => {
    if (filters.channels.length && !filters.channels.includes(channelName(candidate.source))) return false;
    if (cutoff && Date.parse(candidate.createdAt) < cutoff) return false;
    const score = candidate.score;
    switch (filters.match) {
      case "strong": return score >= 80;
      case "good": return score >= 55 && score < 80;
      case "low": return score > 0 && score < 55;
      case "unscored": return !score;
      default: return true;
    }
  });
  const by: Record<SortOrder, (a: Candidate, b: Candidate) => number> = {
    newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
    oldest: (a, b) => a.createdAt.localeCompare(b.createdAt),
    best: (a, b) => b.score - a.score || b.createdAt.localeCompare(a.createdAt),
    name: (a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`),
  };
  return [...kept].sort(by[filters.sort]);
}
export const filterCount = (filters: BoardFilters) => filters.channels.length + (filters.match !== "any" ? 1 : 0) + (filters.within ? 1 : 0);

const statusDot: Record<Job["status"], string> = { open: "bg-[#16815e]", draft: "bg-[#a3a69d]", paused: "bg-[#d4a72c]", closed: "bg-[#c44d63]" };
const active = (candidate: Candidate) => !["hired", "rejected", "withdrawn"].includes(candidate.stage);

/** "All jobs" plus one chip per job with its active applicants; scrolls sideways when there are many. */
export function JobSwitcher({ jobs, candidates, value, onChange }: { jobs: Job[]; candidates: Candidate[]; value: string; onChange: (job: string) => void }) {
  const listed = jobs.filter((job) => job.status !== "closed" || candidates.some((candidate) => candidate.jobId === job.id && active(candidate)));
  const count = (jobId?: string) => candidates.filter((candidate) => active(candidate) && (jobId === undefined || candidate.jobId === jobId)).length;
  const general = candidates.filter((candidate) => active(candidate) && !candidate.jobId).length;
  const chip = (id: string, label: string, total: number, dot?: string, title?: string) => (
    <button key={id} role="tab" aria-selected={value === id} title={title} onClick={() => onChange(id)}
      className={`flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-[12.5px] font-semibold transition-all ${value === id ? "border-brand-500 bg-brand-600 text-[#fff] shadow-[0_8px_18px_-10px_rgba(194,72,10,.7)]" : "border-line bg-white text-copy hover:border-[#dfe4e1] hover:text-ink"}`}>
      {dot && <i className={`size-2 rounded-full ${dot}`} aria-hidden />}
      <span className="max-w-[220px] truncate">{label}</span>
      <em className={`rounded-full px-1.5 py-px text-[11px] not-italic tabular-nums ${value === id ? "bg-[#fff]/20 text-[#fff]" : "bg-[#f1f4f2] text-muted"}`}>{total}</em>
    </button>
  );
  return (
    <div role="tablist" aria-label="Which job the board shows" className="mb-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
      {chip("all", "All jobs", count())}
      {listed.map((job) => chip(job.id, job.title, count(job.id), statusDot[job.status], `${job.title} · ${job.location} · ${job.status}`))}
      {general > 0 && chip("none", "No job", general, undefined, "People added without a job")}
    </div>
  );
}

/** The selected job, so the board clearly says which role it is about. */
export function JobStrip({ job, applicants, onAnalyse, onCriteria }: { job: Job; applicants: number; onAnalyse?: () => void; onCriteria?: () => void }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-3 rounded-2xl border border-[#dfe4e1] bg-[#fafbfa] px-4 py-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-ink shadow-[0_1px_2px_rgba(20,22,26,.08)]"><BriefcaseBusiness size={18} /></span>
      <span className="min-w-0 flex-1">
        <strong className="block truncate text-[15px] font-semibold text-ink">{job.title}</strong>
        <span className="flex flex-wrap items-center gap-x-3 text-[12px] text-muted"><span className="inline-flex items-center gap-1"><MapPin size={12} />{job.location}</span><span className="capitalize">{job.employmentType}</span><span className="inline-flex items-center gap-1.5"><i className={`size-2 rounded-full ${statusDot[job.status]}`} /><span className="capitalize">{job.status}</span></span><span>{applicants} in the pipeline</span></span>
      </span>
      {onCriteria && <button className="secondary-button" onClick={onCriteria}><ListChecks size={15} />What we look for</button>}
      {onAnalyse && <button className="primary-button" onClick={onAnalyse}><BarChart3 size={15} />Analysis</button>}
    </div>
  );
}

/** Filter and sort menus, with the active filters shown as removable chips. */
export function FilterMenu({ filters, onChange, channels }: { filters: BoardFilters; onChange: (next: BoardFilters) => void; channels: string[] }) {
  const [open, setOpen] = useState<"filter" | "sort" | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(null); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(null); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", escape); };
  }, [open]);
  const count = filterCount(filters);
  const set = (patch: Partial<BoardFilters>) => onChange({ ...filters, ...patch });
  const option = (selected: boolean, label: string, onClick: () => void) => (
    <button key={label} type="button" role="menuitemcheckbox" aria-checked={selected} onClick={onClick} className={`flex w-full items-center justify-between gap-3 rounded-lg border-0 px-2.5 py-2 text-left text-[12.5px] ${selected ? "bg-[#f4f6f5] font-semibold text-ink" : "bg-transparent text-copy hover:bg-[#f4f7f5]"}`}>{label}{selected && <Check size={14} />}</button>
  );
  const button = "filter-button flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-3 text-[12px] font-semibold text-[#5e5f5c] hover:bg-[#f6fdfb]";
  return (
    <div ref={box} className="relative ml-auto flex shrink-0 items-center gap-2">
      <button className={`${button} ${count ? "border-[#cfd6d2]! text-ink!" : ""}`} aria-expanded={open === "filter"} onClick={() => setOpen(open === "filter" ? null : "filter")}>
        <SlidersHorizontal size={16} />Filter{count > 0 && <em className="rounded-full bg-brand-600 px-1.5 text-[11px] not-italic text-[#fff]">{count}</em>}<ChevronDown size={14} />
      </button>
      <button className={button} aria-expanded={open === "sort"} onClick={() => setOpen(open === "sort" ? null : "sort")}>
        <ArrowDownWideNarrow size={16} />{sortChoices.find(([value]) => value === filters.sort)?.[1]}<ChevronDown size={14} />
      </button>
      {open === "filter" && (
        <div role="menu" className="absolute right-0 top-12 z-40 grid w-[300px] gap-3 rounded-2xl border border-line bg-white p-3 shadow-[0_24px_48px_-20px_rgba(20,22,26,.35)]">
          <section><p className="m-0 mb-1 px-1 text-[11px] font-semibold uppercase tracking-[.06em] text-muted">Match</p>{matchChoices.map(([value, label]) => option(filters.match === value, label, () => set({ match: value })))}</section>
          <section><p className="m-0 mb-1 px-1 text-[11px] font-semibold uppercase tracking-[.06em] text-muted">Applied</p>{withinChoices.map(([value, label]) => option(filters.within === value, label, () => set({ within: value })))}</section>
          {channels.length > 0 && <section><p className="m-0 mb-1 px-1 text-[11px] font-semibold uppercase tracking-[.06em] text-muted">Came from</p>{channels.map((channel) => option(filters.channels.includes(channel), channel, () => set({ channels: filters.channels.includes(channel) ? filters.channels.filter((item) => item !== channel) : [...filters.channels, channel] })))}</section>}
          <div className="flex justify-between border-t border-line pt-2.5"><button className="secondary-button" disabled={!count} onClick={() => onChange({ ...defaultFilters, sort: filters.sort })}>Clear</button><button className="primary-button" onClick={() => setOpen(null)}>Done</button></div>
        </div>
      )}
      {open === "sort" && (
        <div role="menu" className="absolute right-0 top-12 z-40 grid w-[220px] gap-0.5 rounded-2xl border border-line bg-white p-2 shadow-[0_24px_48px_-20px_rgba(20,22,26,.35)]">
          {sortChoices.map(([value, label]) => option(filters.sort === value, label, () => { set({ sort: value }); setOpen(null); }))}
        </div>
      )}
    </div>
  );
}

/** What is being filtered, as chips under the toolbar. */
export function ActiveFilters({ filters, onChange, shown, total }: { filters: BoardFilters; onChange: (next: BoardFilters) => void; shown: number; total: number }) {
  if (!filterCount(filters)) return null;
  const chips: Array<{ label: string; clear: () => void }> = [
    ...(filters.match !== "any" ? [{ label: matchChoices.find(([value]) => value === filters.match)![1], clear: () => onChange({ ...filters, match: "any" }) }] : []),
    ...(filters.within ? [{ label: `Applied in the ${withinChoices.find(([value]) => value === filters.within)![1].toLowerCase()}`, clear: () => onChange({ ...filters, within: 0 }) }] : []),
    ...filters.channels.map((channel) => ({ label: `From ${channel}`, clear: () => onChange({ ...filters, channels: filters.channels.filter((item) => item !== channel) }) })),
  ];
  return (
    <div className="-mt-2 mb-4 flex flex-wrap items-center gap-2 text-[12px]">
      <span className="text-muted">Showing {shown} of {total}</span>
      {chips.map((chip) => <button key={chip.label} onClick={chip.clear} className="inline-flex items-center gap-1 rounded-full border border-[#dfe4e1] bg-[#f4f6f5] px-2.5 py-1 font-medium text-ink hover:bg-[#eceeed]">{chip.label}<X size={12} /></button>)}
      <button onClick={() => onChange({ ...defaultFilters, sort: filters.sort })} className="border-0 bg-transparent p-0 font-semibold text-ink">Clear all</button>
    </div>
  );
}
