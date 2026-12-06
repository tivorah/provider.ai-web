/** Homes: every SIL and SDA house, how full each one is, who lives there, and what needs doing. */
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, House, MapPin, Plus, Search, TriangleAlert, UserRound, Wrench, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { CountUp } from "../../components/CountUp";
import { PageHeader } from "../../components/PageHeader";
import { Skeleton } from "../../components/Skeleton";
import { Tip } from "../../components/Tip";
import { ApiError, homesApi, type HomeSummary, type RoomState } from "../../liveApi";
import { HomeDrawer } from "./HomeDrawer";
import { HomeFormModal } from "./forms";
import { initials, kindShort, leaseLabel, money, notify, relative, roomStates, sdaLabel, showDate } from "./model";

type Filter = "all" | "vacancies" | "lease" | "issues" | "archived";
const problem = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);
/** `#/homes?id=…` (from a notification or a participant's record) opens that home. */
const linkedId = () => new URLSearchParams(window.location.hash.split("?")[1] ?? "").get("id") ?? undefined;
const stateOrder: RoomState[] = ["occupied", "moving_out", "moving_in", "vacant", "unavailable"];

function RoomStrip({ states }: { states: RoomState[] }) {
  if (!states.length) return <span className="text-[12px] text-muted">No rooms yet</span>;
  return (
    <span className="flex flex-wrap gap-1" aria-hidden>
      {states.map((state, index) => <i key={index} title={roomStates[state].label} className={`h-2.5 w-5 rounded-[3px] ${roomStates[state].dot}`} />)}
    </span>
  );
}

function HomeCard({ home, today, onOpen }: { home: HomeSummary; today: string; onOpen: () => void }) {
  const offered = home.rooms - home.unavailable;
  const full = offered > 0 && home.vacant === 0 && home.movingIn === 0;
  const counts = stateOrder.map((state) => [state, home.roomStates.filter((item) => item === state).length] as const).filter(([, count]) => count > 0);
  return (
    <button type="button" onClick={onOpen} className="data-row group/home grid content-start gap-4 rounded-2xl border border-line bg-white p-5 text-left transition-[border-color,box-shadow] hover:border-[#d5dcd8] hover:shadow-[0_8px_24px_-16px_rgba(20,24,32,.25)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <strong className="block truncate text-[15.5px] font-semibold text-ink">{home.name}</strong>
          <span className="mt-0.5 flex items-center gap-1 truncate text-[12.5px] text-muted"><MapPin className="size-3 shrink-0" />{home.suburb || "No address yet"}{home.state ? `, ${home.state}` : ""}</span>
        </div>
        <span className="shrink-0 rounded-md bg-[#f4f6f5] px-2 py-0.5 text-[11.5px] font-semibold text-ink" title={home.sdaCategory ? sdaLabel[home.sdaCategory] : undefined}>{kindShort[home.kind]}</span>
      </div>

      <div className="grid gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[13px] text-copy"><strong className="text-[20px] font-semibold tabular-nums tracking-[-.02em] text-ink">{home.occupied}</strong><span className="text-muted"> of {offered} {offered === 1 ? "room" : "rooms"} filled</span></span>
          {full ? <span className="text-[12px] font-semibold text-[#16815e]">Full</span> : home.vacant > 0 ? <span className="text-[12px] font-semibold text-[#c2440c]">{home.vacant} empty</span> : null}
        </div>
        <RoomStrip states={home.roomStates} />
        {counts.length > 1 && <p className="m-0 text-[11.5px] text-muted">{counts.map(([state, count]) => `${count} ${roomStates[state].label.toLowerCase()}`).join(" · ")}</p>}
      </div>

      <div className="flex items-center gap-2">
        <span className="flex -space-x-1.5">
          {home.residents.slice(0, 5).map((person) => <span key={person.participantId} title={person.name} className="grid size-7 place-items-center rounded-full bg-[#eceeed] text-[10.5px] font-semibold text-copy ring-2 ring-white">{initials(person.name)}</span>)}
          {home.residents.length > 5 && <span className="grid size-7 place-items-center rounded-full bg-[#f4f6f5] text-[10.5px] font-semibold text-muted ring-2 ring-white">+{home.residents.length - 5}</span>}
        </span>
        <span className="min-w-0 truncate text-[12px] text-muted">{home.residents.length ? home.residents.map((person) => person.name.split(" ")[0]).join(", ") : "Nobody lives here yet"}</span>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-[#eef1ef] pt-3 text-[12px] text-muted">
        <span className="inline-flex items-center gap-1"><UserRound className="size-3.5" />{home.managerName ?? "No house leader"}</span>
        <span className="tabular-nums">{money.format(home.weeklyRent)}/wk</span>
        {(home.leaseState === "ending" || home.leaseState === "ended") && home.leaseEndsOn && (
          <span className={`inline-flex items-center gap-1 font-semibold ${home.leaseState === "ended" ? "text-[#c44d63]" : "text-[#8a6a12]"}`}><CalendarClock className="size-3.5" />{home.leaseState === "ended" ? "Lease ended" : `Lease ends ${relative(home.leaseEndsOn, today)}`}</span>
        )}
        {home.openIssues > 0 && <span className="inline-flex items-center gap-1 font-semibold text-[#8a6a12]"><Wrench className="size-3.5" />{home.openIssues} to fix</span>}
        {home.status === "archived" && <span className="font-semibold">Archived</span>}
      </div>
    </button>
  );
}

export function HomesPage() {
  const access = useQuery({ queryKey: ["homes", "access"], queryFn: homesApi.access, staleTime: 60_000 });
  const [filter, setFilter] = useState<Filter>("all");
  const [find, setFind] = useState("");
  const [openId, setOpenId] = useState<string | undefined>(linkedId);
  const [adding, setAdding] = useState(false);
  const list = useQuery({ queryKey: ["homes", "list", filter === "archived" ? "archived" : "active"], queryFn: () => homesApi.list(filter === "archived" ? "archived" : "active"), enabled: access.data?.ready !== false });
  useEffect(() => {
    const follow = () => { const id = linkedId(); if (id) setOpenId(id); };
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);
  const close = () => { setOpenId(undefined); if (linkedId()) history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/homes`); };

  const homes = list.data?.items ?? [];
  const today = list.data?.today ?? "";
  const totals = useMemo(() => homes.reduce((sum, home) => ({
    rooms: sum.rooms + home.rooms - home.unavailable, occupied: sum.occupied + home.occupied, vacant: sum.vacant + home.vacant, movingOut: sum.movingOut + home.movingOut, movingIn: sum.movingIn + home.movingIn,
    rent: sum.rent + home.weeklyRent, unlet: sum.unlet + home.vacantRent, leases: sum.leases + (home.leaseState === "ending" || home.leaseState === "ended" ? 1 : 0), issues: sum.issues + home.openIssues,
  }), { rooms: 0, occupied: 0, vacant: 0, movingOut: 0, movingIn: 0, rent: 0, unlet: 0, leases: 0, issues: 0 }), [homes]);
  const visible = useMemo(() => {
    const term = find.trim().toLowerCase();
    return homes.filter((home) => {
      if (filter === "vacancies" && !(home.vacant || home.movingOut)) return false;
      if (filter === "lease" && !(home.leaseState === "ending" || home.leaseState === "ended")) return false;
      if (filter === "issues" && !home.openIssues) return false;
      if (!term) return true;
      return [home.name, home.suburb, home.addressLine, home.managerName ?? "", ...home.residents.map((person) => person.name)].join(" ").toLowerCase().includes(term);
    });
  }, [homes, filter, find]);
  const chips: Array<{ id: Filter; label: string; count?: number }> = [
    { id: "all", label: "All homes", count: filter === "archived" ? undefined : homes.length },
    { id: "vacancies", label: "With vacancies", count: filter === "archived" ? undefined : homes.filter((home) => home.vacant || home.movingOut).length },
    { id: "lease", label: "Lease to renew", count: filter === "archived" ? undefined : homes.filter((home) => home.leaseState === "ending" || home.leaseState === "ended").length },
    { id: "issues", label: "Things to fix", count: filter === "archived" ? undefined : homes.filter((home) => home.openIssues).length },
    { id: "archived", label: "Archived" },
  ];
  const occupancy = totals.rooms ? Math.round((totals.occupied / totals.rooms) * 100) : 0;
  const tiles = [
    { label: "Rooms filled", value: totals.rooms ? `${occupancy}%` : "–", note: `${totals.occupied} of ${totals.rooms} rooms on offer` },
    { label: "Empty rooms", value: String(totals.vacant), note: totals.unlet ? `${money.format(totals.unlet)} a week unlet` : "Nothing unlet", colour: totals.vacant ? "#c2440c" : undefined },
    { label: "Moving soon", value: String(totals.movingOut + totals.movingIn), note: `${totals.movingOut} out · ${totals.movingIn} booked in` },
    { label: "Rent a week", value: money.format(totals.rent), note: totals.leases ? `${totals.leases} ${totals.leases === 1 ? "lease" : "leases"} to renew` : "Every lease current" },
  ];
  const manage = Boolean(access.data?.manage);

  return (
    <section className="page w-full max-w-none px-[clamp(12px,1.5vw,24px)] pb-14 pt-8 text-[13px]">
      <PageHeader category="Service delivery" title="Homes" description="Your supported living and SDA homes: every room, who lives in it, and when people move in and out. Empty rooms and leases to renew show up here first.">
        {manage && <button className="primary-button" onClick={() => setAdding(true)} disabled={!access.data?.ready}><Plus className="size-4" />Add a home</button>}
      </PageHeader>

      {access.data && !access.data.ready && (
        <div role="alert" className="mb-5 flex gap-3 rounded-xl border border-[#ecdcae] bg-[#fdf8e7] p-4 text-[13px] leading-6 text-[#6f5510]"><TriangleAlert className="mt-0.5 size-4 shrink-0" /><span><strong className="font-semibold">Homes need a database update.</strong> Ask whoever runs your VivaWorkbench to apply it.</span></div>
      )}

      {filter !== "archived" && (
        <div className="summary-grid">
          {tiles.map((tile) => (
            <div key={tile.label} className="summary-card">
              <p className="text-[13px] font-medium text-muted">{tile.label}</p>
              <strong className="mb-1.5 mt-3 block text-[26px] font-semibold leading-none tracking-[-.03em] text-ink" style={tile.colour ? { color: tile.colour } : undefined}>{list.isLoading ? "…" : <CountUp value={tile.value} />}</strong>
              <p className="text-xs leading-5 text-muted">{tile.note}</p>
            </div>
          ))}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-x-1 gap-y-2">
        {chips.map((chip) => (
          <button key={chip.id} type="button" aria-pressed={filter === chip.id} onClick={() => setFilter(chip.id)}
            className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${filter === chip.id ? "border-ink bg-ink text-[#fff]" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>
            {chip.label} {chip.count !== undefined && <span className={filter === chip.id ? "opacity-70" : "text-muted"}>{chip.count}</span>}
          </button>
        ))}
        <label className="ml-auto flex h-9 min-w-0 items-center gap-2 rounded-lg border border-[#d5dcd8] bg-white px-2.5 max-sm:w-full sm:w-[280px]">
          <Search className="size-4 text-[#9a9d94]" /><input className="min-w-0 flex-1 border-0 bg-transparent text-[13px] outline-0" value={find} onChange={(event) => setFind(event.target.value)} placeholder="Home, suburb or resident…" aria-label="Search homes" />
          {find && <button type="button" aria-label="Clear search" className="grid size-6 place-items-center rounded border-0 bg-transparent text-muted" onClick={() => setFind("")}><X className="size-3.5" /></button>}
        </label>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-muted" aria-label="What the room colours mean">
        {stateOrder.map((state) => <Tip key={state} title={roomStates[state].label} text={roomStates[state].hint}><span className="inline-flex items-center gap-1.5"><i className={`h-2.5 w-4 rounded-[3px] ${roomStates[state].dot}`} />{roomStates[state].label}</span></Tip>)}
      </div>

      {access.isLoading || list.isLoading ? <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">{[0, 1, 2].map((item) => <Skeleton key={item} className="h-[232px] w-full rounded-2xl" />)}</div>
        : access.isError || list.isError ? <div role="alert" className="rounded-2xl border border-warning/30 bg-warning/5 p-6 text-[14px] leading-6 text-copy"><strong className="font-semibold text-ink">Homes could not be loaded.</strong> {problem(access.error ?? list.error, "Check your connection.")} <button className="border-0 bg-transparent p-0 font-semibold text-ink underline" onClick={() => { void access.refetch(); void list.refetch(); }}>Try again</button></div>
        : !visible.length ? (
          <div className="grid min-h-72 place-content-center justify-items-center gap-3 rounded-2xl border border-dashed border-[#cfd6d2] bg-[#fbfcfb] p-8 text-center">
            <span className="grid size-16 place-items-center rounded-full bg-white text-ink shadow-sm" aria-hidden><House className="size-7" /></span>
            <strong className="text-[16px] font-semibold text-ink">{find ? "Nothing matches that" : filter === "archived" ? "No archived homes" : filter === "vacancies" ? "No empty rooms" : filter === "lease" ? "No leases to renew" : filter === "issues" ? "Nothing to fix" : "No homes yet"}</strong>
            <p className="m-0 max-w-[46ch] text-[13.5px] leading-6 text-muted">{find ? "Try the home's name, its suburb, or someone who lives there." : filter === "all" ? "Add the houses you run supported living in. Each one gets its rooms, who lives where, its lease, notes and documents." : "Good news. Check back later."}</p>
            {find ? <button className="secondary-button" onClick={() => setFind("")}>Clear search</button> : filter === "all" && manage && <button className="primary-button" onClick={() => setAdding(true)}><Plus className="size-4" />Add a home</button>}
          </div>
        ) : (
          <div className="stagger grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
            {visible.map((home) => <HomeCard key={home.id} home={home} today={today} onOpen={() => setOpenId(home.id)} />)}
          </div>
        )}

      {filter !== "archived" && homes.some((home) => home.leaseEndsOn) && (
        <section className="mt-8 grid gap-3">
          <h2 className="m-0 text-[14px]! font-semibold! text-ink">Leases</h2>
          <div className="overflow-hidden rounded-xl border border-line bg-white">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead><tr className="border-b border-line bg-[#fbfcfb] text-[11.5px] uppercase tracking-[.04em] text-muted"><th className="px-4 py-2.5 font-semibold">Home</th><th className="px-3 py-2.5 font-semibold">Landlord</th><th className="px-3 py-2.5 font-semibold">Ends</th><th className="px-3 py-2.5 font-semibold">Status</th></tr></thead>
              <tbody>
                {[...homes].filter((home) => home.leaseEndsOn).sort((a, b) => a.leaseEndsOn!.localeCompare(b.leaseEndsOn!)).map((home) => (
                  <tr key={home.id} tabIndex={0} onClick={() => setOpenId(home.id)} onKeyDown={(event) => { if (event.key === "Enter") setOpenId(home.id); }} className="cursor-pointer border-b border-[#eef2f0] last:border-0 hover:bg-[#fbfcfb]">
                    <td className="px-4 py-2.5 font-semibold text-ink">{home.name}</td>
                    <td className="px-3 py-2.5 text-copy">{home.landlord ?? <span className="text-muted">Not recorded</span>}</td>
                    <td className="px-3 py-2.5 text-copy">{showDate(home.leaseEndsOn, today)} <span className="text-muted">({relative(home.leaseEndsOn!, today)})</span></td>
                    <td className={`px-3 py-2.5 font-semibold ${home.leaseState === "ended" ? "text-[#c44d63]" : home.leaseState === "ending" ? "text-[#8a6a12]" : "text-copy"}`}>{leaseLabel[home.leaseState]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {adding && <HomeFormModal onClose={() => setAdding(false)} onSaved={(home) => { setAdding(false); notify(`${home.name} added.`); void list.refetch(); setOpenId(home.id); }} />}
      {openId && <HomeDrawer id={openId} manage={manage} onClose={close} />}
    </section>
  );
}
