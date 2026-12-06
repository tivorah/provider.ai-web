import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock3, LogIn, LogOut, MapPin, NotebookPen, Pencil, Plus, Sparkles, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Skeleton } from "../../components/Skeleton";
import { ApiError, liveApi } from "../../liveApi";
import type { Shift, ShiftNote } from "../../types";
import { Modal, ProblemBanner, useDialog } from "../access/live/shared";
import { formatDayTime, formatDuration, formatShiftWindow, formatTime, NoteBody, NoteStatusBadge, notify, SourceBadge } from "../shift-notes/shared";
import { NoteComposer, noteProblem } from "./NoteComposer";
import { ShiftBrief } from "./ShiftBrief";

const NOTE_WINDOW_MS = 7 * 86_400_000;
/** Mirrors the API: published, starting within 30 minutes, and not yet over. */
export const canClockIn = (shift: Shift, now = Date.now()) => shift.status === "published" && new Date(shift.startsAt).getTime() <= now + 30 * 60_000 && new Date(shift.endsAt).getTime() >= now;
/** Notes are open while the shift runs and for 7 days after it finishes. */
export const noteWindowOpen = (shift: Shift, now = Date.now()) => shift.status === "in_progress" || (shift.status === "completed" && now - new Date(shift.clockedOutAt ?? shift.endsAt).getTime() <= NOTE_WINDOW_MS);

const shiftStatus: Record<Shift["status"], { label: string; pill: string; dot: string }> = {
  draft: { label: "Draft", pill: "bg-[#ebf0ed] text-muted", dot: "bg-[#a3a69d]" },
  published: { label: "Scheduled", pill: "bg-[#f4f6f5] text-ink", dot: "bg-brand-500" },
  in_progress: { label: "On shift now", pill: "bg-brand-600 text-white", dot: "bg-white live-dot" },
  completed: { label: "Completed", pill: "bg-[#e3f5ec] text-[#16815e]", dot: "bg-[#16815e]" },
  cancelled: { label: "Cancelled", pill: "bg-[#fbe6ea] text-[#c44d63]", dot: "bg-[#c44d63]" },
};
export function ShiftStatusBadge({ status }: { status: Shift["status"] }) {
  const style = shiftStatus[status];
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${style.pill}`}><i className={`size-1.5 rounded-full ${style.dot}`} />{style.label}</span>;
}

function useElapsed(since?: string) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!since) return; const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, [since]);
  return since ? Math.max(0, (now - new Date(since).getTime()) / 1000) : 0;
}

export function ShiftPanel({ shift, onClose, initialEdit }: { shift: Shift; onClose: () => void; initialEdit?: string }) {
  const queryClient = useQueryClient();
  const notes = useQuery({ queryKey: ["shift-notes", "shift", shift.id], queryFn: () => liveApi.shiftNotesFor(shift.id), enabled: shift.status === "in_progress" || shift.status === "completed" });
  const [composing, setComposing] = useState<"new" | string | null>(initialEdit ?? null);
  const [clockingOut, setClockingOut] = useState(false);
  const [problem, setProblem] = useState("");
  // Escape does not discard a note being written (or a recording); the Close button still does.
  const ref = useDialog(onClose, clockingOut || composing !== null);
  const elapsed = useElapsed(shift.status === "in_progress" ? shift.clockedInAt ?? shift.startsAt : undefined);
  const updateShift = (next: Shift) => queryClient.setQueryData<Shift[]>(["shifts"], (current) => current?.map((item) => (item.id === next.id ? { ...item, ...next } : item)));
  const clockIn = useMutation({
    mutationFn: () => liveApi.clockIn(shift.id),
    onSuccess: (next) => { updateShift(next); queryClient.invalidateQueries({ queryKey: ["shifts"] }); notify(`Clocked in with ${shift.participantName}. Have a good shift!`); },
    onError: (error) => setProblem(error instanceof ApiError && error.code === "SHIFT_NOT_ACTIONABLE" ? "You can clock in from 30 minutes before the start until the shift ends. If the time looks right, refresh — the shift may have changed." : noteProblem(error, "Clock in failed. Try again.")),
  });
  const open = noteWindowOpen(shift);
  const editingNote = composing && composing !== "new" ? notes.data?.find((note) => note.id === composing) : undefined;

  return (
    <div className="app-backdrop fixed inset-0 z-[130] flex justify-end" onMouseDown={(event) => { if (event.target === event.currentTarget && !clockingOut && composing === null) onClose(); }}>
      <aside ref={ref as React.Ref<HTMLElement>} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Shift with ${shift.participantName}`} className="flex h-full w-full max-w-[640px] flex-col overflow-y-auto bg-white shadow-2xl outline-none">
        <header className="sage-card relative border-b border-line p-6">
          <button className="icon-button absolute right-4 top-4 max-sm:size-11!" aria-label="Close" onClick={onClose}><X /></button>
          <ShiftStatusBadge status={shift.status} />
          <h2 className="mb-0 mt-3 pr-12 text-[22px]! font-semibold! tracking-[-.02em]!">{shift.participantName}</h2>
          <p className="m-0 mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-copy"><span className="inline-flex items-center gap-1.5"><Clock3 className="size-3.5" />{formatShiftWindow(shift.startsAt, shift.endsAt)}</span>{shift.location && <span className="inline-flex items-center gap-1.5"><MapPin className="size-3.5" />{shift.location}</span>}</p>
        </header>
        <div className="grid gap-5 p-5 sm:p-6">
          {shift.notes && <section className="rounded-xl bg-[#f4f7f5] px-4 py-3"><h3 className="m-0 text-[11.5px]! font-medium! text-muted">Shift brief</h3><p className="m-0 mt-1 whitespace-pre-wrap text-[13.5px] leading-6 text-ink">{shift.notes}</p></section>}

          {shift.status !== "completed" && <ShiftBrief shift={shift} />}

          <section className={`rounded-2xl border p-4 ${shift.status === "in_progress" ? "border-[#cfd6d2] bg-[#f4f6f5]" : "border-line"}`} aria-label="Attendance">
            {shift.status === "in_progress" ? (
              <div className="flex flex-wrap items-center gap-3">
                <span className="relative grid size-12 place-items-center rounded-full bg-brand-600 text-white"><span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-brand-500/30 motion-reduce:hidden" /><Clock3 className="relative size-5" /></span>
                <div className="min-w-0 flex-1"><strong className="block text-[13.5px] font-semibold text-ink">On shift · <span className="tabular-nums">{elapsed >= 3600 ? `${Math.floor(elapsed / 3600)}:${formatDuration(elapsed % 3600).padStart(5, "0")}` : formatDuration(elapsed)}</span></strong><span className="text-[12.5px] text-ink">Clocked in at {formatTime(shift.clockedInAt ?? shift.startsAt)}</span></div>
                <button className="primary-button min-h-11!" onClick={() => setClockingOut(true)}><LogOut />Clock out</button>
              </div>
            ) : shift.status === "published" ? (
              <div className="flex flex-wrap items-center gap-3">
                <span className="grid size-12 place-items-center rounded-full bg-[#eceeed] text-ink"><LogIn className="size-5" /></span>
                <div className="min-w-0 flex-1"><strong className="block text-[13.5px] font-semibold text-ink">{canClockIn(shift) ? "Ready to start" : new Date(shift.endsAt).getTime() < Date.now() ? "This shift has ended" : "Not started yet"}</strong><span className="text-[12.5px] text-muted">{canClockIn(shift) ? "Clock in when you arrive." : new Date(shift.endsAt).getTime() < Date.now() ? "It was never clocked in. Contact your coordinator if you worked it." : `Clock in opens 30 minutes before ${formatTime(shift.startsAt)}.`}</span></div>
                <button className="primary-button min-h-11!" disabled={!canClockIn(shift) || clockIn.isPending} onClick={() => { setProblem(""); clockIn.mutate(); }}><LogIn />{clockIn.isPending ? "Clocking in…" : "Clock in"}</button>
              </div>
            ) : shift.status === "completed" ? (
              <p className="m-0 text-[13px] text-copy"><strong className="font-semibold text-[#16815e]">Completed.</strong> {shift.clockedInAt && `Clocked in ${formatTime(shift.clockedInAt)}`}{shift.clockedOutAt && ` · out ${formatTime(shift.clockedOutAt)}`}{open ? " · You can still add notes for 7 days." : " · The 7-day note window has closed."}</p>
            ) : <p className="m-0 text-[13px] text-muted">This shift is {shiftStatus[shift.status].label.toLowerCase()}.</p>}
            {problem && <p role="alert" className="m-0 mt-3 text-[12.5px] font-medium text-danger">{problem}</p>}
          </section>

          <section aria-labelledby="shift-notes-heading">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h3 id="shift-notes-heading" className="m-0 flex items-center gap-2 text-[15px]! font-semibold!"><NotebookPen className="size-4 text-brand-600" />Shift notes{notes.data && <span className="rounded-full bg-[#f1f5f3] px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted">{notes.data.length}</span>}</h3>
              {open && composing !== "new" && <button className="secondary-button max-sm:min-h-11" onClick={() => setComposing("new")}><Plus />Add note</button>}
            </div>
            {composing === "new" && <div className="mb-3 animate-[rise-in_.35s_var(--ease-out)_backwards] rounded-2xl border border-[#dfe4e1] bg-white p-4 shadow-[0_10px_30px_-18px_rgba(124,47,18,.35)] motion-reduce:animate-none"><NoteComposer shiftId={shift.id} onCancel={() => setComposing(null)} onDone={() => { setComposing(null); void notes.refetch(); }} /></div>}
            {shift.status !== "in_progress" && shift.status !== "completed" ? <p className="m-0 rounded-xl bg-[#f4f7f5] px-4 py-3 text-[13px] text-muted">Notes open once you clock in.</p>
              : notes.isLoading ? <div className="grid gap-2"><Skeleton className="h-28 rounded-2xl" /><Skeleton className="h-20 rounded-2xl" /></div>
              : notes.isError ? <p role="alert" className="m-0 text-[13px] text-danger">Notes couldn’t be loaded. <button className="font-semibold underline" onClick={() => notes.refetch()}>Try again</button></p>
              : !notes.data?.length ? (composing !== "new" && <p className="m-0 rounded-xl bg-[#f4f7f5] px-4 py-3 text-[13px] text-muted">{open ? "No notes yet. Add one as things happen — or record a voice note." : "No notes were written for this shift."}</p>)
              : <ul className="stagger m-0 grid list-none gap-2.5 p-0">{[...notes.data].reverse().map((note) => (
                <li key={note.id} className={`rounded-2xl border p-4 ${note.status === "returned" ? "border-[#f1dd9c] bg-[#fffdf5]" : "border-line bg-white"}`}>
                  {editingNote?.id === note.id ? <NoteComposer shiftId={shift.id} existing={note} onCancel={() => setComposing(null)} onDone={() => { setComposing(null); void notes.refetch(); }} /> : <>
                    <div className="mb-2.5 flex flex-wrap items-center gap-1.5"><NoteStatusBadge status={note.status} workerView /><SourceBadge source={note.source} /><span className="ml-auto text-[11.5px] text-muted">{note.kind === "completion" ? "Completion note · " : ""}{formatDayTime(note.createdAt)}</span></div>
                    {note.status === "returned" && <ReturnedBanner note={note} onEdit={open ? () => setComposing(note.id) : undefined} />}
                    <NoteBody note={note} />
                    {note.status === "approved" && note.reviewedByName && <p className="m-0 mt-2 text-[12px] text-[#16815e]">Approved by {note.reviewedByName}{note.reviewedAt && ` · ${formatDayTime(note.reviewedAt)}`}</p>}
                  </>}
                </li>
              ))}</ul>}
          </section>
        </div>
      </aside>
      {clockingOut && <ClockOutDialog shift={shift} onClose={() => setClockingOut(false)} onDone={(next) => { updateShift(next); setClockingOut(false); void queryClient.invalidateQueries({ queryKey: ["shifts"] }); void queryClient.invalidateQueries({ queryKey: ["shift-notes"] }); }} />}
    </div>
  );
}

export function ReturnedBanner({ note, onEdit }: { note: ShiftNote; onEdit?: () => void }) {
  return <div className="mb-3 rounded-xl border border-[#f1dd9c] bg-[#fff7dc] px-3.5 py-2.5 text-[12.5px] leading-5 text-[#6f5410]">
    <strong className="block font-semibold">{note.reviewedByName ?? "Your supervisor"} asked for changes{note.reviewedAt && <span className="font-normal"> · {formatDayTime(note.reviewedAt)}</span>}</strong>
    {note.reviewComment && <p className="m-0 mt-0.5 whitespace-pre-wrap">“{note.reviewComment}”</p>}
    {onEdit ? <button className="primary-button mt-2 max-sm:min-h-11" onClick={onEdit}><Pencil />Edit and resubmit</button> : <p className="m-0 mt-1 text-[12px]">The 7-day note window for this shift has closed — speak to your supervisor.</p>}
  </div>;
}

function ClockOutDialog({ shift, onClose, onDone }: { shift: Shift; onClose: () => void; onDone: (shift: Shift) => void }) {
  const [note, setNote] = useState("");
  const [aiUsed, setAiUsed] = useState(false);
  const [hint, setHint] = useState("");
  const [error, setError] = useState("");
  const draft = useMutation({
    mutationFn: () => liveApi.draftShiftNote(shift.id, note.trim()),
    onSuccess: (text) => { setNote(text.slice(0, 2500)); setAiUsed(true); setHint("Drafted by Sage — check every detail before clocking out."); },
    onError: (problem) => setHint(problem instanceof ApiError && problem.code === "AI_NOT_CONFIGURED" ? "AI drafting isn’t enabled for your organisation. Write the note yourself." : noteProblem(problem, "AI drafting failed. Your text is still here.")),
  });
  const clockOut = useMutation({
    mutationFn: () => liveApi.clockOut(shift.id, { completionNote: note.trim(), noteSource: aiUsed ? "ai_assisted" : "manual" }),
    onSuccess: (next) => { notify("Clocked out. Your completion note is with your supervisor for review."); onDone(next); },
    onError: (problem) => setError(problem instanceof ApiError && problem.code === "SHIFT_NOT_ACTIONABLE" ? "This shift has already changed. Close and refresh." : noteProblem(problem, "Clock out failed. Try again.")),
  });
  const submit = (event: FormEvent) => { event.preventDefault(); setError(""); if (note.trim().length < 10) return setError("Write at least 10 characters about the shift."); clockOut.mutate(); };
  return (
    <Modal title="Clock out" description={`Finish your shift with ${shift.participantName}. A short completion note is required.`} icon={LogOut} busy={clockOut.isPending} onClose={onClose} onSubmit={submit}
      footer={<><button type="button" className="secondary-button max-sm:min-h-11" onClick={onClose} disabled={clockOut.isPending}>Keep working</button><button className="primary-button max-sm:min-h-11" disabled={clockOut.isPending}><LogOut />{clockOut.isPending ? "Clocking out…" : "Clock out"}</button></>}>
      <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">
        <span className="flex items-center justify-between">Completion note<span className="text-[11.5px] font-normal tabular-nums text-muted">{note.length}/2500</span></span>
        <textarea autoFocus className="workspace-field min-h-36 py-2.5 leading-6" maxLength={2500} value={note} onChange={(event) => setNote(event.target.value)} placeholder="How the shift went, what was done, anything to follow up…" />
      </label>
      <div className="-mt-1 flex flex-wrap items-center gap-2">
        <button type="button" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#dfe4e1] bg-[#f4f6f5] px-3 text-[12.5px] font-semibold text-ink hover:bg-[#eceeed] disabled:opacity-60 max-sm:min-h-11" disabled={draft.isPending || clockOut.isPending} onClick={() => { setHint(""); if (note.trim().length < 20) return setHint("Jot down at least 20 characters of observations, then Sage can draft the note."); draft.mutate(); }}><Sparkles className="size-3.5" />{draft.isPending ? "Drafting…" : "Draft with AI"}</button>
        {hint && <span role="status" className="text-[12px] leading-5 text-muted">{hint}</span>}
      </div>
      {error && <ProblemBanner problem={{ title: "Couldn’t clock out", message: error, fields: {} }} />}
    </Modal>
  );
}
