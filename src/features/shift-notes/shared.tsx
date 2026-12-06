import { AlertTriangle, Bot, CheckCircle2, ChevronDown, Clock3, FileAudio, Keyboard, Mic, RotateCcw } from "lucide-react";
import { openIncident } from "../incidents/model";
import { useEffect, useState, type ReactNode } from "react";
import { liveApi } from "../../liveApi";
import type { ShiftNote, ShiftNoteSource, ShiftNoteStatus, Wellbeing } from "../../types";

export const notify = (message: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: message }));

const dayTime = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const time = new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit" });
export const formatDayTime = (value: string) => dayTime.format(new Date(value));
export const formatTime = (value: string) => time.format(new Date(value));
export const formatShiftWindow = (startsAt: string, endsAt: string) => `${formatDayTime(startsAt)} – ${formatTime(endsAt)}`;
export const formatDuration = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
export const initialsOf = (name = "") => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";

/* ── Wellbeing ────────────────────────────────────────────────────────────── */
export const wellbeingOptions: Array<{ value: Wellbeing; label: string; emoji: string; tone: string; active: string }> = [
  { value: "great", label: "Great", emoji: "😄", tone: "text-[#16815e]", active: "border-[#16815e] bg-[#e3f5ec] text-[#16815e]" },
  { value: "good", label: "Good", emoji: "🙂", tone: "text-[#2f8f5b]", active: "border-[#3aa36c] bg-[#ecf8f1] text-[#227a4c]" },
  { value: "okay", label: "Okay", emoji: "😐", tone: "text-[#8a6a12]", active: "border-[#d4a72c] bg-[#fbf3d9] text-[#8a6a12]" },
  { value: "low", label: "Low", emoji: "😟", tone: "text-[#b26a26]", active: "border-[#aab3ae] bg-[#fdeedd] text-ink" },
  { value: "distressed", label: "Distressed", emoji: "😣", tone: "text-[#c44d63]", active: "border-[#c44d63] bg-[#fbe6ea] text-[#c44d63]" },
];
export const wellbeingOf = (value?: Wellbeing) => wellbeingOptions.find((option) => option.value === value);

export function WellbeingPicker({ value, onChange }: { value?: Wellbeing; onChange: (value?: Wellbeing) => void }) {
  return <div role="radiogroup" aria-label="Participant wellbeing" className="flex flex-wrap gap-1.5">
    {wellbeingOptions.map((option) => {
      const on = value === option.value;
      return <button key={option.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(on ? undefined : option.value)}
        className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold transition-all duration-200 max-sm:min-h-11 ${on ? `${option.active} scale-[1.04] shadow-sm` : "border-[#d5dcd8] bg-white text-copy hover:border-[#cfd6d2]"}`}>
        <span aria-hidden className={`text-[16px] transition-transform ${on ? "scale-110" : ""}`}>{option.emoji}</span>{option.label}
      </button>;
    })}
  </div>;
}

/* ── Badges ───────────────────────────────────────────────────────────────── */
const statusStyle: Record<ShiftNoteStatus, { label: string; pill: string; icon: typeof Clock3 }> = {
  submitted: { label: "Awaiting review", pill: "bg-[#f4f6f5] text-ink border-[#dfe4e1]", icon: Clock3 },
  returned: { label: "Returned", pill: "bg-[#fbf3d9] text-[#8a6a12] border-[#f1dd9c]", icon: RotateCcw },
  approved: { label: "Approved", pill: "bg-[#e3f5ec] text-[#16815e] border-[#bfe5d2]", icon: CheckCircle2 },
};
/** Workers see "Submitted"; reviewers see "Awaiting review". */
export function NoteStatusBadge({ status, workerView = false }: { status: ShiftNoteStatus; workerView?: boolean }) {
  const style = statusStyle[status];
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11.5px] font-semibold ${style.pill}`}><style.icon className="size-3" />{workerView && status === "submitted" ? "Submitted" : workerView && status === "returned" ? "Returned to you" : style.label}</span>;
}
const sourceStyle: Record<ShiftNoteSource, { label: string; icon: typeof Mic; pill: string }> = {
  voice: { label: "Voice", icon: Mic, pill: "bg-[#f1eafa] text-[#7a4bb5]" },
  ai_assisted: { label: "AI-assisted", icon: Bot, pill: "bg-[#e3f0fb] text-[#1a6fb0]" },
  manual: { label: "Typed", icon: Keyboard, pill: "bg-[#f1f5f3] text-muted" },
};
export function SourceBadge({ source }: { source: ShiftNoteSource }) {
  const style = sourceStyle[source];
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${style.pill}`}><style.icon className="size-3" />{style.label}</span>;
}
export function IncidentFlag({ compact = false, incident }: { compact?: boolean; incident?: { id: string; number: string } | null }) {
  if (compact) return <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#c44d63] px-2 py-0.5 text-[11px] font-bold text-white"><AlertTriangle className="size-3" />{incident ? incident.number : "Incident"}</span>;
  return incident
    ? <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#f0c2cb] bg-[#fbe6ea] px-3.5 py-2.5 text-[13px] font-semibold text-[#a53a50]"><AlertTriangle className="size-4 shrink-0" /><span className="flex-1">An incident occurred during this shift. Incident report <span className="font-mono">{incident.number}</span>.</span>
        <button type="button" onClick={() => openIncident(incident.id)} className="rounded-lg border border-[#e7a9b6] bg-white px-2.5 py-1 text-[12px] font-semibold text-[#a53a50] transition-colors hover:bg-[#fdf2f4]">Open report</button></div>
    : <div className="flex items-center gap-2 rounded-xl border border-[#f0c2cb] bg-[#fbe6ea] px-3.5 py-2.5 text-[13px] font-semibold text-[#a53a50]"><AlertTriangle className="size-4 shrink-0" />An incident occurred during this shift, but no incident report number was given. Check it has been reported.</div>;
}

/* ── Audio ────────────────────────────────────────────────────────────────── */
/** Fetches a note's recording with the session cookie and plays it from a blob URL (revoked on unmount). */
export function NoteAudio({ note }: { note: Pick<ShiftNote, "id" | "audioDurationSeconds" | "updatedAt"> }) {
  const [state, setState] = useState<{ url?: string; error?: string }>({});
  const [attempt, setAttempt] = useState(0);
  const requested = attempt > 0;
  useEffect(() => {
    if (!requested) return;
    let url: string | undefined;
    let cancelled = false;
    liveApi.noteAudio(note.id)
      .then((blob) => { if (cancelled) return; url = URL.createObjectURL(blob); setState({ url }); })
      .catch(() => { if (!cancelled) setState({ error: "The recording couldn’t be loaded." }); });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [attempt, requested, note.id, note.updatedAt]);
  return <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-[#e6dcf3] bg-[#faf7fd] p-2">
    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#f1eafa] text-[#7a4bb5]"><FileAudio className="size-4" /></span>
    {state.url ? <audio controls autoPlay src={state.url} className="h-10 min-w-0 flex-1" />
      : state.error ? <span className="flex-1 text-[12.5px] text-danger">{state.error} <button type="button" className="font-semibold underline" onClick={() => { setState({}); setAttempt((value) => value + 1); }}>Retry</button></span>
      : <button type="button" className="min-h-10 flex-1 rounded-lg px-2 text-left text-[13px] font-semibold text-[#7a4bb5] hover:bg-[#f1eafa]" onClick={() => setAttempt(1)} disabled={requested} aria-busy={requested}>{requested ? "Loading recording…" : `Play voice note${note.audioDurationSeconds ? ` · ${formatDuration(note.audioDurationSeconds)}` : ""}`}</button>}
  </div>;
}

export function Collapsible({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <div className="rounded-xl border border-line">
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-10 w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-[12.5px] font-semibold text-copy hover:bg-[#f7f9f8]">{label}<ChevronDown className={`size-4 transition-transform duration-200 ${open ? "rotate-180" : ""}`} /></button>
    {open && <div className="animate-[rise-in_.3s_var(--ease-out)_backwards] whitespace-pre-wrap border-t border-line px-3 py-2.5 text-[13px] leading-6 text-copy motion-reduce:animate-none">{children}</div>}
  </div>;
}

/** Note facts and body, shared by the worker's and reviewer's cards. */
export function NoteBody({ note }: { note: ShiftNote }) {
  const wellbeing = wellbeingOf(note.wellbeing);
  return <div className="grid gap-3">
    {note.incidentOccurred && <IncidentFlag incident={note.incident} />}
    <p className="m-0 whitespace-pre-wrap text-[13.5px] leading-6 text-ink">{note.body}</p>
    {(wellbeing || note.goals) && <dl className="m-0 grid gap-2 sm:grid-cols-[auto_1fr]">
      {wellbeing && <div className="rounded-xl bg-[#f4f7f5] px-3.5 py-2.5"><dt className="text-[11.5px] text-muted">Wellbeing</dt><dd className={`m-0 mt-0.5 text-[13.5px] font-semibold ${wellbeing.tone}`}><span aria-hidden>{wellbeing.emoji}</span> {wellbeing.label}</dd></div>}
      {note.goals && <div className="min-w-0 rounded-xl bg-[#f4f7f5] px-3.5 py-2.5"><dt className="text-[11.5px] text-muted">Goals progress</dt><dd className="m-0 mt-0.5 whitespace-pre-wrap text-[13px] leading-5 text-ink">{note.goals}</dd></div>}
    </dl>}
    {note.hasAudio && <NoteAudio note={note} />}
    {note.transcript && <Collapsible label="Voice transcript">{note.transcript}</Collapsible>}
  </div>;
}

/** Server-side paging adapted to the shared <Pagination /> footer. */
export function serverPagination(total: number, page: number, size: number, setPage: React.Dispatch<React.SetStateAction<number>>, setSize: (size: number) => void) {
  return { page, pages: Math.max(1, Math.ceil(total / size)), size, total, onPage: setPage, onSize: (next: number) => { setSize(next); setPage(1); } };
}

export function NoteCardSkeleton() {
  return <div className="grid gap-3 rounded-2xl border border-line bg-white p-5">
    <div className="flex items-center gap-3"><span className="shimmer block size-10 rounded-full" /><div className="grid flex-1 gap-1.5"><span className="shimmer block h-3.5 w-1/3 rounded-md" /><span className="shimmer block h-2.5 w-1/4 rounded-md" /></div><span className="shimmer block h-6 w-24 rounded-full" /></div>
    <span className="shimmer block h-3 w-full rounded-md" /><span className="shimmer block h-3 w-5/6 rounded-md" /><span className="shimmer block h-3 w-2/3 rounded-md" />
  </div>;
}
