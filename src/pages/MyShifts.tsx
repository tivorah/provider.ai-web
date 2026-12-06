import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CalendarCheck2, CalendarClock, CalendarOff, CalendarDays, ChevronRight, Clock3, History, MapPin, NotebookPen, RefreshCw, RotateCcw, Wallet, type LucideIcon } from "lucide-react";
import { MyPay } from "../features/pay/MyPay";
import { AvailabilityEditor } from "../features/availability/AvailabilityEditor";
import { useEffect, useMemo, useState } from "react";
import { CountUp } from "../components/CountUp";
import { PageHeader } from "../components/PageHeader";
import { Pagination, usePagination } from "../components/Pagination";
import { HeaderSkeleton, Skeleton } from "../components/Skeleton";
import { NoteBody, NoteCardSkeleton, NoteStatusBadge, serverPagination, SourceBadge, formatShiftWindow, formatTime, formatDayTime } from "../features/shift-notes/shared";
import { canClockIn, noteWindowOpen, ReturnedBanner, ShiftPanel, ShiftStatusBadge } from "../features/shifts/ShiftPanel";
import { liveApi } from "../liveApi";
import type { Principal, Shift, ShiftNote, ShiftNoteStatus } from "../types";
import { poll } from "../realtime/liveUpdates";

type View = "shifts" | "notes" | "pay" | "availability";
type NoteFilter = ShiftNoteStatus | "all";
const noteFilters: Array<[NoteFilter, string]> = [["all", "All"], ["returned", "Returned to me"], ["submitted", "Submitted"], ["approved", "Approved"]];
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const readView = (): View => { const view = new URLSearchParams(window.location.hash.split("?")[1] ?? "").get("view"); return view === "notes" || view === "pay" || view === "availability" ? view : "shifts"; };

/** A support worker's day: their shifts (clock in/out, notes, voice notes) and every note they have written. */
export function MyShifts({ principal }: { principal: Principal }) {
  const shifts = useQuery({ queryKey: ["shifts"], queryFn: liveApi.shifts, refetchInterval: poll(60_000) });
  const returned = useQuery({ queryKey: ["shift-notes", "mine-count", "returned"], queryFn: () => liveApi.shiftNotes({ mine: true, status: "returned", limit: 1 }).then((result) => result.meta.total) });
  const [view, setViewState] = useState<View>(readView);
  const [selected, setSelected] = useState<{ id: string; editNote?: string } | null>(null);
  const setView = (next: View) => { setViewState(next); history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/shifts${next === "shifts" ? "" : `?view=${next}`}`); };

  const groups = useMemo(() => {
    const now = new Date();
    const list = (shifts.data ?? []).filter((shift) => shift.status !== "draft");
    const today = list.filter((shift) => shift.status === "in_progress" || sameDay(new Date(shift.startsAt), now)).sort((a, b) => (a.status === "in_progress" ? -1 : b.status === "in_progress" ? 1 : a.startsAt.localeCompare(b.startsAt)));
    const todayIds = new Set(today.map((shift) => shift.id));
    const upcoming = list.filter((shift) => !todayIds.has(shift.id) && new Date(shift.startsAt) > now && shift.status !== "completed").sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    const upcomingIds = new Set(upcoming.map((shift) => shift.id));
    const recent = list.filter((shift) => !todayIds.has(shift.id) && !upcomingIds.has(shift.id)).sort((a, b) => b.startsAt.localeCompare(a.startsAt));
    return { today, upcoming, recent };
  }, [shifts.data]);
  const selectedShift = shifts.data?.find((shift) => shift.id === selected?.id);
  const live = groups.today.find((shift) => shift.status === "in_progress");
  const next = live ?? groups.today.find((shift) => shift.status === "published" && new Date(shift.endsAt) > new Date()) ?? groups.upcoming[0];

  if (shifts.isLoading) {
    return <section className="pinned-workspace-page" role="status" aria-label="Loading your shifts"><HeaderSkeleton action={false} /><div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-[108px] rounded-2xl" />)}</div><Skeleton className="mb-5 h-10 w-64 rounded-[10px]" /><div className="grid gap-3">{Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="h-24 rounded-2xl" />)}</div></section>;
  }

  const stats: Array<{ icon: LucideIcon; tone: string; title: string; value: string; detail: string; onClick?: () => void }> = [
    { icon: CalendarCheck2, tone: "bg-brand-600 text-white", title: "Today", value: String(groups.today.length), detail: groups.today.length ? `${groups.today.filter((shift) => shift.status === "completed").length} completed` : "No shifts today" },
    { icon: Clock3, tone: live ? "bg-[#eceeed] text-ink" : "bg-[#f1f5f3] text-muted", title: live ? "On shift now" : "Next shift", value: next ? formatTime(live?.clockedInAt ?? next.startsAt) : "—", detail: next ? `${next.participantName}${live ? " · since" : ` · ${formatDayTime(next.startsAt).split(",")[0]}`}` : "Nothing scheduled", onClick: next ? () => setSelected({ id: next.id }) : undefined },
    { icon: CalendarClock, tone: "bg-[#e3f0fb] text-[#1a6fb0]", title: "Coming up", value: String(groups.upcoming.length), detail: "Scheduled after today" },
    { icon: RotateCcw, tone: returned.data ? "bg-[#fbf3d9] text-[#8a6a12]" : "bg-[#f1f5f3] text-muted", title: "Notes returned", value: String(returned.data ?? 0), detail: returned.data ? "Your supervisor asked for changes" : "Nothing to fix", onClick: () => setView("notes") },
  ];

  return (
    <section className="pinned-workspace-page">
      <PageHeader category={`Hi ${principal.firstName}`} title="My shifts" description="Clock in and out, write shift notes or record a voice note, see what your supervisor sent back, and check your timesheets and payslips.">
        <button className="secondary-button max-sm:min-h-11" onClick={() => { void shifts.refetch(); void returned.refetch(); }} disabled={shifts.isFetching}><RefreshCw className={shifts.isFetching ? "animate-spin" : ""} />Refresh</button>
      </PageHeader>

      {live && (
        <button type="button" onClick={() => setSelected({ id: live.id })} className="mb-4 flex w-full flex-wrap items-center gap-3 rounded-2xl border-0 bg-brand-600 p-4 text-left text-white shadow-[0_14px_30px_-16px_rgba(45,52,65,.9)] transition-transform duration-300 hover:-translate-y-0.5">
          <span className="relative grid size-11 place-items-center rounded-full bg-white/15"><span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-white/20 motion-reduce:hidden" /><Clock3 className="relative size-5" /></span>
          <span className="min-w-0 flex-1"><strong className="block text-[15px] font-semibold">You’re on shift with {live.participantName}</strong><span className="text-[13px] text-white/85">Clocked in {formatTime(live.clockedInAt ?? live.startsAt)} · ends {formatTime(live.endsAt)} — tap to add notes or clock out</span></span>
          <ChevronRight className="size-5" />
        </button>
      )}

      <div className="stagger mb-5 grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        {stats.map((stat) => {
          const content = <>
            <span className="flex items-center gap-2.5"><span className={`grid size-8 place-items-center rounded-lg ${stat.tone}`}><stat.icon size={16} /></span><span className="min-w-0 truncate text-[13px] font-medium text-muted">{stat.title}</span></span>
            <strong className="mt-3 block text-[28px] font-semibold leading-none tracking-[-.035em] text-ink tabular-nums"><CountUp value={stat.value} /></strong>
            <span className="mt-1.5 block truncate text-xs text-muted">{stat.detail}</span>
          </>;
          return stat.onClick
            ? <button key={stat.title} type="button" onClick={stat.onClick} className="min-w-0 rounded-2xl border border-line bg-white p-4 text-left transition-all sm:p-5 duration-300 hover:-translate-y-0.5 hover:border-[#dfe4e1] hover:shadow-[0_14px_28px_-16px_rgba(124,47,18,.25)]">{content}</button>
            : <div key={stat.title} className="min-w-0 rounded-2xl border border-line bg-white p-4 sm:p-5">{content}</div>;
        })}
      </div>

      <div role="tablist" aria-label="My shifts sections" className="workspace-tabs">
        <button role="tab" aria-selected={view === "shifts"} className={`max-sm:min-h-11 ${view === "shifts" ? "active" : ""}`} onClick={() => setView("shifts")}><CalendarDays className="mr-1.5 inline size-3.5" />Shifts</button>
        <button role="tab" aria-selected={view === "notes"} className={`max-sm:min-h-11 ${view === "notes" ? "active" : ""}`} onClick={() => setView("notes")}><NotebookPen className="mr-1.5 inline size-3.5" />My notes{returned.data ? <span className="badge-pop ml-1.5 rounded-full bg-[#d4a72c] px-1.5 py-0.5 text-[11px] text-white tabular-nums">{returned.data}</span> : null}</button>
        <button role="tab" aria-selected={view === "pay"} className={`max-sm:min-h-11 ${view === "pay" ? "active" : ""}`} onClick={() => setView("pay")}><Wallet className="mr-1.5 inline size-3.5" />My pay</button>
        <button role="tab" aria-selected={view === "availability"} className={`max-sm:min-h-11 ${view === "availability" ? "active" : ""}`} onClick={() => setView("availability")}><CalendarOff className="mr-1.5 inline size-3.5" />When I can work</button>
      </div>

      <div key={view} className="animate-[rise-in_.4s_var(--ease-out)_backwards] motion-reduce:animate-none">
        {view === "shifts" ? (
          shifts.isError ? <div role="alert" className="rounded-2xl border border-danger/20 bg-danger/5 p-6 text-sm text-danger">We couldn’t load your shifts. <button className="font-semibold underline" onClick={() => shifts.refetch()}>Try again</button></div>
          : <div className="grid gap-6">
            <ShiftGroup title="Today" icon={CalendarCheck2} shifts={groups.today} empty="No shifts today. Enjoy your day!" onOpen={(id) => setSelected({ id })} />
            <ShiftGroup title="Upcoming" icon={CalendarClock} shifts={groups.upcoming} empty="Nothing else scheduled yet. New shifts appear here once your coordinator publishes them." onOpen={(id) => setSelected({ id })} />
            <ShiftGroup title="Recent" icon={History} shifts={groups.recent} empty="Your past shifts will appear here." onOpen={(id) => setSelected({ id })} />
          </div>
        ) : view === "pay" ? <MyPay /> : view === "availability" ? <div className="grid max-w-[860px] gap-3"><p className="m-0 text-[13px] text-muted">Tell your coordinators when you can work. Shifts are only offered to you in these hours, and never on days you're away.</p><AvailabilityEditor /></div> : <MyNotes onOpen={(note) => setSelected({ id: note.shiftId, editNote: note.status === "returned" ? note.id : undefined })} shifts={shifts.data ?? []} />}
      </div>

      {selected && selectedShift && <ShiftPanel key={selected.id} shift={selectedShift} initialEdit={selected.editNote} onClose={() => setSelected(null)} />}
      {selected && !selectedShift && shifts.data && <MissingShift onClose={() => setSelected(null)} />}
    </section>
  );
}

function MissingShift({ onClose }: { onClose: () => void }) {
  useEffect(() => { window.dispatchEvent(new CustomEvent("provider-notice", { detail: "That shift is outside the recent window, so it can’t be opened here." })); onClose(); }, [onClose]);
  return null;
}

function ShiftGroup({ title, icon: Icon, shifts, empty, onOpen }: { title: string; icon: LucideIcon; shifts: Shift[]; empty: string; onOpen: (id: string) => void }) {
  const { pageItems, pagination } = usePagination(shifts, title === "Today" ? 10 : 10);
  return (
    <section aria-label={`${title} shifts`}>
      <h2 className="m-0 mb-2.5 flex items-center gap-2 text-[15px]! font-semibold!"><Icon className="size-4 text-brand-600" />{title}<span className="rounded-full bg-[#f1f5f3] px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted">{shifts.length}</span></h2>
      {shifts.length === 0 ? <p className="m-0 rounded-2xl border border-dashed border-line bg-white px-5 py-6 text-center text-[13px] text-muted">{empty}</p> : (
        <div className="overflow-hidden rounded-2xl border border-line bg-white">
          <ul className="m-0 list-none p-0">
            {pageItems.map((shift) => {
              const start = new Date(shift.startsAt);
              const ready = canClockIn(shift);
              return (
                <li key={shift.id} className="data-row border-0 border-t border-[#ecf0ed] p-0 first:border-t-0">
                  <button type="button" onClick={() => onOpen(shift.id)} className={`grid min-h-[72px] w-full grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-3 border-0 px-4 py-3 text-left transition-colors hover:bg-[#fffaf5] sm:grid-cols-[56px_minmax(0,1fr)_auto_20px] ${shift.status === "in_progress" ? "bg-[#f4f6f5]" : "bg-white"}`}>
                    <span className={`grid h-[52px] place-items-center rounded-xl text-center leading-none ${shift.status === "in_progress" ? "bg-brand-600 text-white" : "bg-[#f4f7f5] text-ink"}`}><span className="text-[10.5px] font-semibold uppercase tracking-[.05em] opacity-75">{start.toLocaleDateString("en-AU", { month: "short" })}</span><span className="text-[19px] font-semibold">{start.getDate()}</span></span>
                    <span className="min-w-0">
                      <strong className="block truncate text-[14px] font-semibold text-ink">{shift.participantName}</strong>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12.5px] text-muted"><span className="inline-flex items-center gap-1"><Clock3 className="size-3" />{formatShiftWindow(shift.startsAt, shift.endsAt).replace(/^\w+, /, "")}</span>{shift.location && <span className="inline-flex min-w-0 items-center gap-1"><MapPin className="size-3 shrink-0" /><span className="truncate">{shift.location}</span></span>}</span>
                    </span>
                    <span className="flex flex-col items-end gap-1">{ready ? <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-brand-600 px-2.5 py-1 text-[11.5px] font-semibold text-white"><i className="live-dot size-1.5 bg-white" />Ready to clock in</span> : <ShiftStatusBadge status={shift.status} />}{shift.status === "completed" && noteWindowOpen(shift) && <span className="text-[11px] text-muted">Notes open</span>}</span>
                    <ChevronRight className="hidden size-4 text-[#b4bdb8] sm:block" />
                  </button>
                </li>
              );
            })}
          </ul>
          <Pagination {...pagination} label="shifts" />
        </div>
      )}
    </section>
  );
}

function MyNotes({ onOpen, shifts }: { onOpen: (note: ShiftNote) => void; shifts: Shift[] }) {
  const [filter, setFilter] = useState<NoteFilter>("all");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  useEffect(() => setPage(1), [filter]);
  const notes = useQuery({
    queryKey: ["shift-notes", "mine", { filter, page, size }],
    queryFn: () => liveApi.shiftNotes({ mine: true, status: filter === "all" ? undefined : filter, limit: size, offset: (page - 1) * size }),
    placeholderData: keepPreviousData,
  });
  const known = new Set(shifts.map((shift) => shift.id));
  const total = notes.data?.meta.total ?? 0;
  return (
    <div>
      <div role="tablist" aria-label="Filter my notes" className="mb-4 flex flex-wrap gap-1.5">
        {noteFilters.map(([id, name]) => <button key={id} role="tab" aria-selected={filter === id} onClick={() => setFilter(id)} className={`min-h-9 rounded-full border px-3.5 text-[12.5px] font-semibold transition-all max-sm:min-h-11 ${filter === id ? "border-brand-600 bg-brand-600 text-white shadow-[0_4px_12px_-6px_rgba(45,52,65,.8)]" : "border-line bg-white text-copy hover:border-[#cfd6d2]"}`}>{name}</button>)}
      </div>
      {notes.isLoading ? <div className="grid gap-3">{Array.from({ length: 3 }, (_, index) => <NoteCardSkeleton key={index} />)}</div>
        : notes.isError ? <div role="alert" className="rounded-2xl border border-danger/20 bg-danger/5 p-6 text-sm text-danger">We couldn’t load your notes. <button className="font-semibold underline" onClick={() => notes.refetch()}>Try again</button></div>
        : total === 0 ? <div className="grid place-items-center gap-2 rounded-2xl border border-line bg-white px-6 py-14 text-center"><span className="grid size-12 place-items-center rounded-full bg-[#f4f6f5] text-ink"><NotebookPen className="size-5" /></span><strong className="text-sm font-semibold text-ink">{filter === "returned" ? "Nothing returned to you" : "No notes yet"}</strong><p className="m-0 max-w-[42ch] text-[13px] leading-5 text-muted">{filter === "returned" ? "When a supervisor asks for changes to a note, it shows up here." : "Open a shift you’re working (or finished in the last 7 days) to add a note."}</p></div>
        : <div className={`overflow-hidden rounded-2xl border border-line bg-white transition-opacity ${notes.isPlaceholderData ? "opacity-60" : ""}`}>
          <ul className="stagger m-0 grid list-none gap-3 bg-canvas p-3 sm:p-4">
            {notes.data?.data.map((note) => (
              <li key={note.id} className={`rounded-2xl border bg-white p-4 sm:p-5 ${note.status === "returned" ? "border-[#f1dd9c]" : "border-line"}`}>
                <div className="mb-3 flex flex-wrap items-start gap-2">
                  <div className="min-w-0 flex-1"><strong className="block text-[14.5px] font-semibold text-ink">{note.participantName}</strong><span className="text-[12.5px] text-muted">{formatShiftWindow(note.shiftStartsAt, note.shiftEndsAt)}{note.kind === "completion" && " · completion note"}</span></div>
                  <SourceBadge source={note.source} /><NoteStatusBadge status={note.status} workerView />
                </div>
                {note.status === "returned" && <ReturnedBanner note={note} onEdit={known.has(note.shiftId) ? () => onOpen(note) : undefined} />}
                <NoteBody note={note} />
                {known.has(note.shiftId) && note.status !== "returned" && <button className="mt-3 inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-[12.5px] font-semibold text-ink hover:bg-[#f4f6f5] max-sm:min-h-11" onClick={() => onOpen(note)}>Open shift<ChevronRight className="size-3.5" /></button>}
              </li>
            ))}
          </ul>
          <Pagination {...serverPagination(total, page, size, setPage, setSize)} label="notes" />
        </div>}
    </div>
  );
}
