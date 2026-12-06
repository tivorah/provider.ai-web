import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AddNoteModal } from "../features/shifts/AddNoteModal";
import { AssistedTextarea } from "../components/AssistedTextarea";
import { CheckCircle2, ClipboardCheck, Inbox, MessageSquareWarning, RefreshCw, RotateCcw, UserRound, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { CountUp } from "../components/CountUp";
import { PageHeader } from "../components/PageHeader";
import { Pagination } from "../components/Pagination";
import { Select } from "../components/Select";
import { HeaderSkeleton, Skeleton } from "../components/Skeleton";
import { can } from "../config/product";
import { NoteBody, NoteCardSkeleton, NoteStatusBadge, notify, serverPagination, SourceBadge, IncidentFlag, initialsOf, formatShiftWindow, formatDayTime } from "../features/shift-notes/shared";
import { fetchNoteCount, noteCountKey } from "../features/shift-notes/counts";
import { ApiError, liveApi } from "../liveApi";
import type { Principal, ShiftNote, ShiftNoteStatus } from "../types";

type Filter = ShiftNoteStatus | "all";
const filters: Array<[Filter, string]> = [["submitted", "Awaiting review"], ["returned", "Returned"], ["approved", "Approved"], ["all", "All notes"]];

export function ShiftNotesReview({ principal }: { principal: Principal }) {
  const canReview = can(principal, "shift_notes", "review");
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>(canReview ? "submitted" : "all");
  const [participantId, setParticipantId] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [adding, setAdding] = useState(false);
  useEffect(() => setPage(1), [filter, participantId]);
  const list = useQuery({
    queryKey: ["shift-notes", "review", { filter, participantId, page, size }],
    queryFn: () => liveApi.shiftNotes({ status: filter === "all" ? undefined : filter, participantId: participantId || undefined, limit: size, offset: (page - 1) * size }),
    placeholderData: keepPreviousData,
  });
  const counts = {
    submitted: useQuery({ queryKey: noteCountKey("submitted"), queryFn: () => fetchNoteCount("submitted") }),
    returned: useQuery({ queryKey: noteCountKey("returned"), queryFn: () => fetchNoteCount("returned") }),
    approved: useQuery({ queryKey: noteCountKey("approved"), queryFn: () => fetchNoteCount("approved") }),
  };
  const participants = useQuery({ queryKey: ["participants"], queryFn: liveApi.participants, enabled: can(principal, "participants", "read"), staleTime: 60_000 });
  const total = list.data?.meta.total ?? 0;
  const allCount = (counts.submitted.data ?? 0) + (counts.returned.data ?? 0) + (counts.approved.data ?? 0);
  const countFor = (id: Filter) => (id === "all" ? allCount : counts[id].data);

  const refresh = () => { void queryClient.invalidateQueries({ queryKey: ["shift-notes"] }); void queryClient.invalidateQueries({ queryKey: ["notifications"] }); };

  if (list.isLoading) {
    return <section className="pinned-workspace-page" role="status" aria-label="Loading shift notes"><HeaderSkeleton /><div className="mb-5 grid gap-3 sm:grid-cols-3">{Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="h-[104px] rounded-2xl" />)}</div><Skeleton className="mb-5 h-10 w-96 max-w-full rounded-[10px]" /><div className="grid gap-3">{Array.from({ length: 3 }, (_, index) => <NoteCardSkeleton key={index} />)}</div></section>;
  }

  const stats = [
    { id: "submitted" as const, label: "Awaiting review", icon: Inbox, tone: "bg-brand-600 text-white", detail: "Submitted by workers" },
    { id: "returned" as const, label: "Returned for changes", icon: RotateCcw, tone: "bg-[#fbf3d9] text-[#8a6a12]", detail: "Waiting on the worker" },
    { id: "approved" as const, label: "Approved", icon: CheckCircle2, tone: "bg-[#e3f5ec] text-[#16815e]", detail: "Part of the record" },
  ];

  return (
    <section className="pinned-workspace-page">
      <PageHeader category="Service delivery" title="Shift notes" description={canReview ? "Review what support workers recorded on shift. Approve notes for the participant record, or return them with a comment." : "Notes support workers recorded on shift."}>
        <button className="secondary-button max-sm:min-h-11" onClick={refresh} disabled={list.isFetching}><RefreshCw className={list.isFetching ? "animate-spin" : ""} />Refresh</button>
        {canReview && <button className="primary-button max-sm:min-h-11" onClick={() => setAdding(true)}><Plus />Add note</button>}
      </PageHeader>
      {adding && <AddNoteModal onClose={() => setAdding(false)} onAdded={() => { setAdding(false); setFilter("submitted"); refresh(); window.dispatchEvent(new CustomEvent("provider-notice", { detail: "Shift note added." })); }} />}

      <div className="stagger mb-5 grid grid-cols-3 gap-2 sm:gap-3">
        {stats.map((stat) => (
          <button key={stat.id} type="button" onClick={() => setFilter(stat.id)} className={`group min-w-0 rounded-2xl border bg-white p-3 text-left sm:p-5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-16px_rgba(124,47,18,.25)] ${filter === stat.id ? "border-[#aab3ae] shadow-[0_0_0_3px_rgba(45,52,65,.12)]" : "border-line hover:border-[#dfe4e1]"}`}>
            <span className="flex items-center gap-2.5 max-sm:flex-col max-sm:items-start max-sm:gap-1.5"><span className={`grid size-8 shrink-0 place-items-center rounded-lg transition-transform group-hover:scale-110 ${stat.tone}`}><stat.icon size={16} /></span><span className="min-w-0 text-[12px] font-medium leading-4 text-muted sm:text-[13px]">{stat.label}</span></span>
            <strong className="mt-3 block text-[30px] font-semibold leading-none tracking-[-.035em] text-ink tabular-nums">{counts[stat.id].data === undefined ? <Skeleton className="h-[30px] w-12" /> : <CountUp value={String(counts[stat.id].data)} />}</strong>
            <span className="mt-1.5 block text-xs text-muted max-sm:hidden">{stat.detail}</span>
          </button>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Filter notes by status" className="workspace-tabs mb-0!">
          {filters.map(([id, name]) => <button key={id} role="tab" aria-selected={filter === id} className={`max-sm:min-h-11 ${filter === id ? "active" : ""}`} onClick={() => setFilter(id)}>{name}{countFor(id) !== undefined && <span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${filter === id ? "bg-brand-600 text-white" : "bg-white/70 text-muted"}`}>{countFor(id)}</span>}</button>)}
        </div>
        {participants.data && <Select size="sm" className="ml-auto w-full sm:w-[260px]" ariaLabel="Filter by participant" value={participantId} onChange={setParticipantId} searchable searchPlaceholder="Search participants…" options={[{ value: "", label: "All participants" }, ...participants.data.map((person) => ({ value: person.id, label: `${person.firstName} ${person.lastName}` }))]} />}
      </div>

      {list.isError ? (
        <div role="alert" className="rounded-2xl border border-danger/20 bg-danger/5 p-6 text-sm text-danger">We couldn’t load shift notes. <button className="font-semibold underline" onClick={() => list.refetch()}>Try again</button></div>
      ) : total === 0 ? (
        <div className="grid place-items-center gap-2 rounded-2xl border border-line bg-white px-6 py-16 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-[#f4f6f5] text-ink"><ClipboardCheck className="size-6" /></span>
          <strong className="text-[15px] font-semibold text-ink">{filter === "submitted" ? "You’re all caught up" : "No notes here"}</strong>
          <p className="m-0 max-w-[44ch] text-[13px] leading-5 text-muted">{filter === "submitted" ? "New notes appear here as workers submit them from their shifts." : participantId ? "Try another participant or status." : "Notes in this status will appear here."}</p>
        </div>
      ) : (
        <div className={`overflow-hidden rounded-2xl border border-line bg-white transition-opacity ${list.isPlaceholderData ? "opacity-60" : ""}`}>
          <div className="stagger grid gap-3 bg-canvas p-3 sm:p-4">
            {list.data?.data.map((note) => <ReviewCard key={note.id} note={note} canReview={canReview && note.authorUserId !== principal.id} own={note.authorUserId === principal.id} onReviewed={refresh} />)}
          </div>
          <Pagination {...serverPagination(total, page, size, setPage, setSize)} label="notes" />
        </div>
      )}
    </section>
  );
}

function ReviewCard({ note, canReview, own, onReviewed }: { note: ShiftNote; canReview: boolean; own: boolean; onReviewed: () => void }) {
  const queryClient = useQueryClient();
  const [returning, setReturning] = useState(false);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const review = useMutation({
    mutationFn: (input: { decision: "approved" | "returned"; comment?: string }) => liveApi.reviewShiftNote(note.id, input),
    onSuccess: (updated) => {
      // Show the outcome on the card straight away, then refresh lists and counts.
      queryClient.setQueriesData<{ data: ShiftNote[]; meta: { total: number; limit: number; offset: number } }>({ queryKey: ["shift-notes", "review"] }, (current) => current && { ...current, data: current.data.map((item) => (item.id === updated.id ? updated : item)) });
      notify(updated.status === "approved" ? `Note for ${updated.participantName} approved.` : `Note returned to ${updated.authorName ?? "the worker"}.`);
      setReturning(false);
      window.setTimeout(onReviewed, 700);
    },
    onError: (problem) => setError(problem instanceof ApiError ? (problem.code === "NOTE_NOT_REVIEWABLE" ? "This note was already reviewed or changed. Refresh to see its latest state." : problem.status === 403 ? "You can’t review this note (you may have written it)." : problem.message) : "The review couldn’t be saved. Try again."),
  });
  const pending = note.status === "submitted";
  return (
    <article className={`min-w-0 rounded-2xl border bg-white p-4 shadow-[0_1px_2px_rgba(20,22,26,.04)] transition-[border-color,box-shadow] duration-300 sm:p-5 ${note.incidentOccurred ? "border-[#f0c2cb]" : "border-line"} ${review.isSuccess ? "border-[#cfd6d2] shadow-[0_0_0_3px_rgba(45,52,65,.1)]" : ""}`}>
      <header className="flex flex-wrap items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#f4f6f5] text-[12px] font-semibold text-ink">{initialsOf(note.participantName)}</span>
        <div className="min-w-0 flex-1">
          <h3 className="m-0 flex flex-wrap items-center gap-2 text-[15px]! font-semibold!">{note.participantName}{note.incidentOccurred && <IncidentFlag compact incident={note.incident} />}</h3>
          <p className="m-0 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-muted"><span className="inline-flex items-center gap-1"><UserRound className="size-3.5" />{note.authorName ?? "Former team member"}{own && " (you)"}</span><span aria-hidden>·</span><span>{formatShiftWindow(note.shiftStartsAt, note.shiftEndsAt)}</span></p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-[#f1f5f3] px-2 py-0.5 text-[11px] font-semibold text-copy">{note.kind === "completion" ? "Completion note" : "Progress note"}</span>
          <SourceBadge source={note.source} />
          <NoteStatusBadge status={note.status} />
        </div>
      </header>
      <div className="mt-3.5"><NoteBody note={note} /></div>
      {(note.reviewedByName || note.reviewComment) && (
        <div className={`mt-3 rounded-xl border px-3.5 py-2.5 text-[12.5px] leading-5 ${note.status === "approved" ? "border-[#bfe5d2] bg-[#f3fbf7] text-[#16654a]" : "border-[#f1dd9c] bg-[#fffaeb] text-[#6f5410]"}`}>
          <strong className="font-semibold">{note.status === "returned" ? "Returned" : note.status === "approved" ? "Approved" : "Resubmitted after being returned"} by {note.reviewedByName ?? "a reviewer"}</strong>{note.reviewedAt && <span> · {formatDayTime(note.reviewedAt)}</span>}
          {note.reviewComment && <p className="m-0 mt-1 whitespace-pre-wrap">“{note.reviewComment}”</p>}
        </div>
      )}
      <footer className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#f0f2f1] pt-3">
        <span className="mr-auto text-[11.5px] text-muted">Written {formatDayTime(note.createdAt)}{note.updatedAt !== note.createdAt && ` · updated ${formatDayTime(note.updatedAt)}`}</span>
        {canReview && pending && !returning && <>
          <button className="secondary-button max-sm:min-h-11" disabled={review.isPending} onClick={() => { setError(""); setReturning(true); }}><MessageSquareWarning />Return</button>
          <button className="primary-button max-sm:min-h-11" disabled={review.isPending} onClick={() => { setError(""); review.mutate({ decision: "approved" }); }}><CheckCircle2 />{review.isPending ? "Approving…" : "Approve"}</button>
        </>}
        {own && pending && <span className="text-[12px] text-muted">You can’t review your own note.</span>}
      </footer>
      {returning && (
        <form className="mt-3 grid animate-[rise-in_.3s_var(--ease-out)_backwards] gap-2 rounded-xl border border-[#f1dd9c] bg-[#fffaeb] p-3 motion-reduce:animate-none" onSubmit={(event) => { event.preventDefault(); if (comment.trim().length < 5) return setError("Tell the worker what to change (at least 5 characters)."); review.mutate({ decision: "returned", comment: comment.trim() }); }}
          onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); setReturning(false); } }}>
          <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">What should the worker change?<AssistedTextarea kind="note" autoFocus className="workspace-field min-h-20 py-2.5" maxLength={1000} value={comment} onChange={(event) => setComment(event.target.value)} placeholder="e.g. Please add how Lucas managed the community outing." aria-invalid={Boolean(error)} /></label>
          <div className="flex flex-wrap items-center justify-end gap-2"><span className="mr-auto text-[11.5px] text-muted">{comment.trim().length}/1000 · at least 5 characters</span><button type="button" className="secondary-button max-sm:min-h-11" onClick={() => setReturning(false)} disabled={review.isPending}>Cancel</button><button className="primary-button max-sm:min-h-11" disabled={review.isPending}><RotateCcw />{review.isPending ? "Returning…" : "Return to worker"}</button></div>
        </form>
      )}
      {error && <p role="alert" className="m-0 mt-2 text-[12.5px] font-medium text-danger">{error}</p>}
    </article>
  );
}
