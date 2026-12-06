import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ArrowRight, BriefcaseBusiness, Building2, Clock3, MapPin, Search, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { api, isMockMode } from "../api";
import { Select } from "../components/Select";
import { Skeleton } from "../components/Skeleton";
import { liveApi, type BoardJob, type JobBoardFilters, type JobBoardQuery, type JobWorkType } from "../liveApi";
import { JobCard, JobCardSkeleton, jobGrid } from "../features/jobs/JobCard";
import { Role } from "./Careers";

const PAGE = 12;
const posted = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short" });
const label = (value: string) => value.replace(/[-_]/g, " ").replace(/^\w/, (letter) => letter.toUpperCase());
const stateNames: Record<string, string> = { NSW: "New South Wales", VIC: "Victoria", QLD: "Queensland", SA: "South Australia", WA: "Western Australia", TAS: "Tasmania", NT: "Northern Territory", ACT: "Australian Capital Territory" };
const typeNames: Record<JobWorkType, string> = { casual: "Casual", part_time: "Part-time", full_time: "Full-time", contract: "Contract" };
const typeWord: Record<JobWorkType, string> = { casual: "casual", part_time: "part", full_time: "full", contract: "contract" };
const postedChoices: [string, string][] = [["", "Any time"], ["1", "Last 24 hours"], ["3", "Last 3 days"], ["7", "Last 7 days"], ["14", "Last 14 days"], ["30", "Last 30 days"]];
const sortChoices: [NonNullable<JobBoardQuery["sort"]>, string][] = [["newest", "Newest first"], ["oldest", "Oldest first"], ["title", "Job title A–Z"]];
const roles = (count: number) => `${count} ${count === 1 ? "role" : "roles"}`;

/** What the visitor has chosen. Kept in the address (#/jobs?state=SA&type=casual) so a filtered board can be shared or reloaded. */
type Filters = { q: string; state: string; type: "" | JobWorkType; organisation: string; posted: string; sort: NonNullable<JobBoardQuery["sort"]> };
const empty: Filters = { q: "", state: "", type: "", organisation: "", posted: "", sort: "newest" };
function readFilters(): Filters {
  const params = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
  const type = params.get("type") ?? "";
  const sort = params.get("sort") ?? "";
  return { q: params.get("q") ?? "", state: (params.get("state") ?? "").toUpperCase(), type: type in typeNames ? (type as JobWorkType) : "", organisation: params.get("organisation") ?? "", posted: postedChoices.some(([value]) => value === params.get("posted")) ? params.get("posted")! : "", sort: sortChoices.some(([value]) => value === sort) ? (sort as Filters["sort"]) : "newest" };
}
function writeFilters(filters: Filters) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value && !(key === "sort" && value === "newest")) params.set(key, value);
  const query = params.toString();
  history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/jobs${query ? `?${query}` : ""}`);
}
const toQuery = (filters: Filters, offset: number): JobBoardQuery => ({ search: filters.q || undefined, state: filters.state || undefined, type: filters.type || undefined, organisation: filters.organisation || undefined, postedWithin: filters.posted ? Number(filters.posted) : undefined, sort: filters.sort, limit: PAGE, offset });

/** Demo workspace: no public API, so the demo organisation's open roles are filtered here in the same way. */
async function demoJobs(): Promise<BoardJob[]> {
  return (await api.jobs()).filter((job) => job.status === "open").map((job) => ({ id: job.id, title: job.title, location: job.location, employmentType: job.employmentType, description: job.description, postedAt: job.createdAt, organisation: { name: "Harbour Care", slug: "harbour-care" } }));
}
const stateOf = (location: string) => Object.keys(stateNames).find((state) => new RegExp(`\\b${state}\\b`, "i").test(location));
async function loadBoard(filters: Filters, offset: number): Promise<{ jobs: BoardJob[]; hasMore: boolean }> {
  if (!isMockMode) return liveApi.publicJobs(toQuery(filters, offset));
  const words = filters.q.toLowerCase().split(/\s+/).filter(Boolean);
  const since = filters.posted ? Date.now() - Number(filters.posted) * 86_400_000 : 0;
  const jobs = (await demoJobs())
    .filter((job) => words.every((word) => `${job.title} ${job.location} ${job.organisation.name} ${job.description}`.toLowerCase().includes(word)))
    .filter((job) => (!filters.state || stateOf(job.location) === filters.state) && (!filters.type || job.employmentType.toLowerCase().includes(typeWord[filters.type])) && (!filters.organisation || job.organisation.slug === filters.organisation) && new Date(job.postedAt).getTime() >= since)
    .sort((a, b) => (filters.sort === "oldest" ? a.postedAt.localeCompare(b.postedAt) : filters.sort === "title" ? a.title.localeCompare(b.title) : b.postedAt.localeCompare(a.postedAt)));
  return { jobs: jobs.slice(offset, offset + PAGE), hasMore: jobs.length > offset + PAGE };
}
async function loadFilterChoices(): Promise<JobBoardFilters> {
  if (!isMockMode) return liveApi.publicJobFilters();
  const jobs = await demoJobs();
  const tally = <Key extends string>(keys: Array<Key | undefined>) => { const counts = new Map<Key, number>(); for (const key of keys) if (key) counts.set(key, (counts.get(key) ?? 0) + 1); return [...counts].map(([value, count]) => ({ value, count })); };
  return { total: jobs.length, states: tally(jobs.map((job) => stateOf(job.location))), types: tally(jobs.flatMap((job) => (Object.keys(typeWord) as JobWorkType[]).filter((type) => job.employmentType.toLowerCase().includes(typeWord[type])))), organisations: jobs.length ? [{ name: "Harbour Care", slug: "harbour-care", count: jobs.length }] : [] };
}

/** The shared job board: roles from every business that opted in, with search, filters and an application form. */
export function JobBoard() {
  const [filters, setFilters] = useState<Filters>(readFilters);
  const [draft, setDraft] = useState(filters.q);
  const [open, setOpen] = useState<BoardJob | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const set = (patch: Partial<Filters>) => setFilters((current) => ({ ...current, ...patch }));
  // Search as the person types, without a request per keystroke.
  useEffect(() => { const timer = window.setTimeout(() => set({ q: draft.trim() }), 280); return () => window.clearTimeout(timer); }, [draft]);
  useEffect(() => { writeFilters(filters); }, [filters]);

  const choices = useQuery({ queryKey: ["job-board-filters"], queryFn: loadFilterChoices, staleTime: 60_000 });
  const board = useInfiniteQuery({
    queryKey: ["job-board", filters],
    queryFn: ({ pageParam }) => loadBoard(filters, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length * PAGE : undefined),
    placeholderData: (previous) => previous,
  });
  const jobs = board.data?.pages.flatMap((page) => page.jobs) ?? [];

  const organisationName = choices.data?.organisations.find((item) => item.slug === filters.organisation)?.name ?? filters.organisation;
  const active = useMemo(() => [
    filters.q && { key: "q", text: `“${filters.q}”`, clear: () => { setDraft(""); set({ q: "" }); } },
    filters.type && { key: "type", text: typeNames[filters.type], clear: () => set({ type: "" }) },
    filters.state && { key: "state", text: stateNames[filters.state] ?? filters.state, clear: () => set({ state: "" }) },
    filters.organisation && { key: "organisation", text: organisationName, clear: () => set({ organisation: "" }) },
    filters.posted && { key: "posted", text: postedChoices.find(([value]) => value === filters.posted)?.[1] ?? "", clear: () => set({ posted: "" }) },
  ].filter(Boolean) as { key: string; text: string; clear: () => void }[], [filters, organisationName]);
  const clearAll = () => { setDraft(""); setFilters({ ...empty, sort: filters.sort }); };
  const chosen = active.filter((item) => item.key !== "q").length;

  if (open) return <div className="mx-auto w-full max-w-[1240px] px-4 pb-20 pt-6 sm:px-10 sm:pt-8">
    <Role job={open} slug={open.organisation.slug} organisation={open.organisation.name} backLabel="All jobs" onBack={() => setOpen(null)} />
    <p className="m-0 mt-5 text-center text-[14px] text-muted">Want to see everything this provider is hiring for? <a href={`#/careers/${open.organisation.slug}`} className="font-medium text-ink">All roles at {open.organisation.name}</a></p>
  </div>;

  const typeCount = (type: JobWorkType) => choices.data?.types.find((item) => item.value === type)?.count;
  return (
    <>
      <section className="sage-dark text-[#fff]">
        <div className="stagger mx-auto w-full max-w-[1240px] px-6 pb-10 pt-10 sm:px-10 sm:pb-14 sm:pt-20">
          <p className="m-0 text-[13px] font-semibold uppercase tracking-[.14em] text-accent-300">Job board</p>
          <h1 className="mt-4 max-w-[15ch] text-[clamp(38px,5.6vw,76px)]! font-semibold! leading-[.98]! tracking-[-.05em]! [color:#fff]!">{["Find", "work", "that"].map((word, index) => <span key={word} className="word-rise" style={{ "--i": index } as CSSProperties}>{word}&nbsp;</span>)}<span className="word-rise text-brand-400" style={{ "--i": 3 } as CSSProperties}>matters.</span></h1>
          <p className="m-0 mt-5 max-w-[52ch] text-[18px] leading-8 text-[#fff]/75">Roles in disability support from NDIS providers who run their teams on VivaWorkbench. Apply in a couple of minutes.</p>
          <div className="mt-8 flex max-w-[860px] gap-2.5 sm:mt-9">
            <label className="on-light flex h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl bg-white px-5 shadow-[0_24px_48px_-24px_rgba(0,0,0,.6)] sm:h-16">
              <Search className="size-5 shrink-0 text-muted" />
              <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Role, suburb or organisation" aria-label="Search jobs" className="min-w-0 flex-1 border-0 bg-transparent text-[16px] outline-0 sm:text-[17px]" />
              {draft && <button type="button" onClick={() => setDraft("")} aria-label="Clear search" className="grid size-8 shrink-0 place-items-center rounded-full border-0 bg-[#f1f5f3] text-muted"><X size={15} /></button>}
              {board.isFetching && !board.isFetchingNextPage && <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-[#dfe4e1] border-t-brand-600" aria-hidden />}
            </label>
            <button type="button" onClick={() => setShowFilters((current) => !current)} aria-expanded={showFilters} aria-controls="job-filters" className={`inline-flex h-14 shrink-0 items-center gap-2 rounded-2xl border px-4 text-[15px] font-medium transition-colors sm:h-16 lg:hidden ${showFilters || chosen ? "border-brand-500 bg-brand-600 text-[#fff]" : "border-[#fff]/25 text-[#fff]"}`}><SlidersHorizontal size={18} /><span className="max-[380px]:hidden">Filters</span>{chosen > 0 && <span className="grid size-5 place-items-center rounded-full bg-white text-[11px] font-bold text-ink">{chosen}</span>}</button>
          </div>
          <p className="m-0 mt-3 text-[13px] text-[#fff]/55">Tip: several words narrow the search, like “nurse liverpool” or “weekend casual”.</p>
        </div>
      </section>

      <section className="mx-auto w-full max-w-[1240px] px-4 pb-20 pt-6 sm:px-10 sm:pt-8">
        {/* Work type as one-tap chips: the filter people reach for most. */}
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Work type">
          {([["", "All work types"], ...(Object.entries(typeNames) as [JobWorkType, string][])] as ["" | JobWorkType, string][]).map(([value, text]) => { const on = filters.type === value; const count = value ? typeCount(value) : choices.data?.total; if (value && choices.data && !count && !on) return null; return (
            <button key={value || "all"} type="button" aria-pressed={on} onClick={() => set({ type: value })} className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-[14px] font-medium transition-colors ${on ? "border-pine-900 bg-pine-900 text-[#fff]" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>{text}{count !== undefined && <span className={`text-[12px] ${on ? "text-[#fff]/70" : "text-muted"}`}>{count}</span>}</button>
          ); })}
        </div>

        <div id="job-filters" className={`mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid lg:grid-cols-4 ${showFilters ? "" : "max-lg:hidden"}`}>
          <Select ariaLabel="State or territory" value={filters.state} onChange={(value) => set({ state: value })} placeholder="Any state" options={[{ value: "", label: "Any state or territory" }, ...(choices.data?.states ?? []).map((item) => ({ value: item.value, label: stateNames[item.value] ?? item.value, detail: roles(item.count) }))]} />
          <Select ariaLabel="Organisation" value={filters.organisation} onChange={(value) => set({ organisation: value })} placeholder="Any organisation" searchable searchPlaceholder="Search organisations…" options={[{ value: "", label: "Any organisation" }, ...(choices.data?.organisations ?? []).map((item) => ({ value: item.slug, label: item.name, detail: roles(item.count) }))]} />
          <Select ariaLabel="Date posted" value={filters.posted} onChange={(value) => set({ posted: value })} placeholder="Any time" options={postedChoices.map(([value, text]) => ({ value, label: value ? `Posted: ${text.toLowerCase()}` : "Posted any time" }))} />
          <Select ariaLabel="Sort by" value={filters.sort} onChange={(value) => set({ sort: value as Filters["sort"] })} options={sortChoices.map(([value, text]) => ({ value, label: `Sort: ${text.toLowerCase()}` }))} />
        </div>

        <div className="mt-5 flex min-h-9 flex-wrap items-center gap-2" aria-live="polite">
          <p className="m-0 mr-1 text-[14px] text-muted">{board.isLoading ? "Finding open roles…" : `${jobs.length}${board.hasNextPage ? "+" : ""} open ${jobs.length === 1 ? "role" : "roles"}`}</p>
          {active.map((item) => <button key={item.key} type="button" onClick={item.clear} className="pop-in inline-flex min-h-8 items-center gap-1.5 rounded-full border border-[#dfe4e1] bg-[#f4f6f5] pl-3 pr-2 text-[13px] font-medium text-ink" aria-label={`Remove filter: ${item.text}`}>{item.text}<X size={14} /></button>)}
          {active.length > 1 && <button type="button" onClick={clearAll} className="min-h-8 border-0 bg-transparent px-1 text-[13px] font-medium text-ink underline">Clear all</button>}
        </div>

        <div className="mt-4">
          {board.isLoading ? (
            <div className={jobGrid}>{Array.from({ length: 6 }, (_, index) => <JobCardSkeleton key={index} organisation />)}</div>
          ) : board.isError ? (
            <div role="alert" className="rounded-[22px] border border-danger/20 bg-danger/5 p-8 text-center text-[15px] text-danger">We couldn’t load the job board. <button className="font-semibold underline" onClick={() => board.refetch()}>Try again</button></div>
          ) : jobs.length === 0 ? (
            <div className="grid place-items-center gap-3 rounded-[22px] border border-line bg-white px-6 py-16 text-center sm:py-20">
              <span className="grid size-12 place-items-center rounded-full bg-[#f4f7f5] text-muted"><BriefcaseBusiness className="size-5" /></span>
              <strong className="text-[18px] font-semibold text-ink">{active.length ? "No roles match those filters" : "No open roles right now"}</strong>
              <p className="m-0 max-w-[42ch] text-[15px] text-muted">{active.length ? "Try removing a filter, or search with fewer words." : "New roles appear here as providers publish them."}</p>
              {active.length > 0 && <button className="secondary-button mt-1 min-h-11!" onClick={clearAll}>Clear search and filters</button>}
            </div>
          ) : (
            <>
              <ul className={`stagger m-0 list-none p-0 transition-opacity ${jobGrid} ${board.isPlaceholderData ? "opacity-60" : ""}`}>
                {jobs.map((job) => <li key={job.id}><JobCard job={job} organisation={job.organisation} onOpen={() => { setOpen(job); window.scrollTo({ top: 0 }); }} /></li>)}
              </ul>
              {board.hasNextPage && <div className="mt-8 text-center"><button className="secondary-button min-h-11! px-6! text-[15px]!" onClick={() => board.fetchNextPage()} disabled={board.isFetchingNextPage}>{board.isFetchingNextPage ? "Loading…" : "Show more roles"}</button></div>}
            </>
          )}
        </div>
      </section>
    </>
  );
}
