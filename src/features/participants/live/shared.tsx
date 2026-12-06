import { can, type AccessSubject } from "../../../config/product";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { X, type LucideIcon } from "lucide-react";
import { useEffect, type FormEvent, type ReactNode } from "react";
import { ApiError } from "../../../liveApi";
import type { AgreementStatus, DocumentCategory, NoteCategory, Page, Participant, ParticipantPlanSummary, PlanManagement, Shift } from "../../../types";

/* ── Events the app shell listens for ─────────────────────────────────────── */
export const notify = (message: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: message }));
export const navigate = (detail: Page | { page: Page; action?: string }) => window.dispatchEvent(new CustomEvent("provider-navigate", { detail }));

/* ── Who may change a participant's record (mirrors the API's `participants: manage`) ── */
/** Mirrors the API: participants.manage edits records; organisation.admin may delete anyone's note. Demo principals (no permission map) fall back to built-in roles. */
export const canManageParticipants = (subject?: AccessSubject | null) => subject?.permissions ? can(subject, "participants", "manage") : ["owner", "administrator", "roster_coordinator", "compliance_manager"].includes(subject?.role ?? "");
export const isWorkspaceAdmin = (subject?: AccessSubject | null) => can(subject, "organisation", "admin");

/* ── Formatting: always the viewer's own time zone and Australian conventions ── */
const DAY_MS = 86_400_000;
const dateFormat = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric" });
const dayTimeFormat = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const timeFormat = new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit" });
const longDayFormat = new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const wholeDollars = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });
const dollarsAndCents = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" });

/** A calendar date (YYYY-MM-DD) as local midnight, so it never slips a day in the viewer's zone. */
export const calendarDate = (value: string) => { const [year, month, day] = value.split("-").map(Number); return new Date(year, (month ?? 1) - 1, day ?? 1); };
const asDate = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? calendarDate(value) : new Date(value));
export const formatDate = (value?: string) => (value ? dateFormat.format(asDate(value)) : "Not recorded");
export const formatDayTime = (value: string) => dayTimeFormat.format(new Date(value));
export const formatTime = (value: string) => timeFormat.format(new Date(value));
export const formatLongDay = (value: Date) => longDayFormat.format(value);
export const formatMoney = (amount: number) => (Number.isInteger(amount) ? wholeDollars : dollarsAndCents).format(amount);
export const formatBytes = (bytes: number) => (bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`);
export const startOfToday = () => { const now = new Date(); now.setHours(0, 0, 0, 0); return now; };
/** Whole days from today to a calendar date: 0 is today, negative is in the past. */
export const daysUntil = (value: string) => Math.round((calendarDate(value).getTime() - startOfToday().getTime()) / DAY_MS);
export const todayIso = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; };
export function ageFrom(dateOfBirth?: string) {
  if (!dateOfBirth) return undefined;
  const born = calendarDate(dateOfBirth); const now = new Date();
  const age = now.getFullYear() - born.getFullYear() - (now.getMonth() < born.getMonth() || (now.getMonth() === born.getMonth() && now.getDate() < born.getDate()) ? 1 : 0);
  return age >= 0 && age < 130 ? age : undefined;
}
export const hoursOf = (shift: Shift) => (new Date(shift.endsAt).getTime() - new Date(shift.startsAt).getTime()) / 3_600_000;
export const trimNumber = (value: number) => value.toFixed(1).replace(/\.0$/, "");
export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
export const sentence = (value: string) => value.replaceAll("_", " ").replace(/^\w/, (letter) => letter.toUpperCase());
export const fullName = (person: Pick<Participant, "firstName" | "lastName">) => `${person.firstName} ${person.lastName}`;
export const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
export const formatNdis = (value?: string) => (value ? value.replace(/^(\d{3})(\d{3})(\d{3})$/, "$1 $2 $3") : "Not recorded");

/* ── Labels ───────────────────────────────────────────────────────────────── */
export const managementLabel: Record<PlanManagement, string> = { agency: "NDIA managed", plan: "Plan managed", self: "Self managed" };
export const noteCategories: Array<{ value: NoteCategory; label: string }> = [{ value: "general", label: "General" }, { value: "support", label: "Support" }, { value: "health", label: "Health" }, { value: "incident", label: "Incident" }, { value: "family", label: "Family" }];
export const documentCategories: Array<{ value: DocumentCategory; label: string }> = [{ value: "plan", label: "NDIS plan" }, { value: "agreement", label: "Service agreement" }, { value: "assessment", label: "Assessment" }, { value: "consent", label: "Consent" }, { value: "identity", label: "Identity" }, { value: "report", label: "Report" }, { value: "other", label: "Other" }];
export const documentCategoryLabel = (value: DocumentCategory) => documentCategories.find((item) => item.value === value)?.label ?? sentence(value);
export const PLAN_ENDING_SOON_DAYS = 60;

/** Where a plan stands today. */
export function planState(plan: Pick<ParticipantPlanSummary, "startsOn" | "endsOn">) {
  const remaining = daysUntil(plan.endsOn);
  if (daysUntil(plan.startsOn) > 0) return { state: "upcoming" as const, remaining };
  if (remaining < 0) return { state: "ended" as const, remaining };
  return { state: remaining <= PLAN_ENDING_SOON_DAYS ? ("ending" as const) : ("current" as const), remaining };
}
export const endsIn = (remaining: number) => (remaining === 0 ? "ends today" : remaining === 1 ? "ends tomorrow" : `ends in ${remaining} days`);

/* ── Status pills: green good, gold warning, rose critical, grey inactive ─── */
type Tone = "good" | "warning" | "critical" | "inactive" | "brand";
const tones: Record<Tone, { pill: string; dot: string }> = {
  good: { pill: "bg-[#e3f5ec] text-[#16815e]", dot: "bg-[#16815e]" },
  warning: { pill: "bg-[#fbf3d9] text-[#8a6a12]", dot: "bg-[#d4a72c]" },
  critical: { pill: "bg-[#fbe6ea] text-[#c44d63]", dot: "bg-[#c44d63]" },
  inactive: { pill: "bg-[#ebf0ed] text-muted", dot: "bg-[#a3a69d]" },
  brand: { pill: "bg-[#f4f6f5] text-ink", dot: "bg-brand-500" },
};
const statusTone: Record<string, Tone> = {
  active: "good", intake: "warning", inactive: "inactive", exited: "inactive",
  draft: "inactive", sent: "warning", superseded: "inactive", ended: "inactive",
  published: "brand", in_progress: "warning", completed: "good", cancelled: "critical",
  current: "good", ending: "warning", upcoming: "brand",
};
const statusLabel: Record<string, string> = { published: "Scheduled", ending: "Ending soon" };
export function StatusPill({ status, tone, children }: { status: string; tone?: Tone; children?: ReactNode }) {
  const style = tones[tone ?? statusTone[status] ?? "inactive"];
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${style.pill}`}><i className={`size-1.5 rounded-full ${style.dot}`} />{children ?? statusLabel[status] ?? sentence(status)}</span>;
}
export const agreementNext: Record<AgreementStatus, { status: "sent" | "active" | "ended"; label: string } | undefined> = {
  draft: { status: "sent", label: "Mark as sent" }, sent: { status: "active", label: "Mark as signed" }, active: { status: "ended", label: "End agreement" }, superseded: undefined, ended: undefined,
};

/* ── Small building blocks ────────────────────────────────────────────────── */
export function Card({ title, count, action, children, className = "" }: { title?: string; count?: number; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`overflow-hidden rounded-2xl border border-line bg-white ${className}`}>
    {(title || action) && <header className="flex min-h-[52px] flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-2.5">
      <h3 className="m-0 flex items-center gap-2 text-[14px]! font-semibold! text-ink">{title}{count !== undefined && <span className="rounded-full bg-[#f1f5f3] px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted">{count}</span>}</h3>
      {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
    </header>}
    {children}
  </section>;
}

export function EmptyState({ icon: Icon, title, body, action, compact = false }: { icon: LucideIcon; title: string; body?: string; action?: ReactNode; compact?: boolean }) {
  return <div className={`grid place-items-center gap-2 px-6 text-center ${compact ? "py-9" : "py-14"}`}>
    <span className="grid size-12 place-items-center rounded-full bg-[#f4f7f5] text-muted"><Icon className="size-5" /></span>
    <strong className="text-sm font-semibold text-ink">{title}</strong>
    {body && <p className="m-0 max-w-[44ch] text-[13px] leading-5 text-muted">{body}</p>}
    {action && <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>}
  </div>;
}

/** Fact tile: a quiet label over a value, used for key details. */
export function Fact({ label, children, icon: Icon, className = "" }: { label: string; children: ReactNode; icon?: LucideIcon; className?: string }) {
  return <div className={`min-w-0 rounded-xl bg-[#f4f7f5] px-4 py-3 ${className}`}>
    <dt className="flex items-center gap-1.5 text-[11.5px] text-muted">{Icon && <Icon size={12} />}{label}</dt>
    <dd className="m-0 mt-1 truncate text-[13.5px] font-medium text-ink">{children}</dd>
  </div>;
}

/** Shown in place of a section the API cannot serve for this workspace or role. */
export function Unavailable({ icon, title, body }: { icon: LucideIcon; title: string; body: string }) {
  return <Card><EmptyState icon={icon} title={title} body={body} /></Card>;
}

/* ── Forms ────────────────────────────────────────────────────────────────── */
export const fieldLabel = "grid gap-1.5 text-[12.5px] font-semibold text-ink";
export function Field({ label, error, hint, children, as = "label", className = "" }: { label: ReactNode; error?: string; hint?: string; children: ReactNode; as?: "label" | "div"; className?: string }) {
  const Tag = as;
  return <Tag className={`${fieldLabel} ${className}`}>
    <span>{label}</span>
    {children}
    {error ? <span role="alert" className="text-[12px] font-medium text-danger">{error}</span> : hint ? <span className="text-[12px] font-normal text-muted">{hint}</span> : null}
  </Tag>;
}

/** Modal form in the same shape as the rest of the workspace: icon and title, fields, then Cancel / Save. */
export function ModalForm({ title, description, icon: Icon, submitLabel, busyLabel = "Saving…", busy = false, error, danger = false, onClose, onSubmit, children, width = "max-w-[560px]!" }: {
  title: string; description?: string; icon: LucideIcon; submitLabel: string; busyLabel?: string; busy?: boolean; error?: string; danger?: boolean;
  onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; children?: ReactNode; width?: string;
}) {
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [busy, onClose]);
  return <div className="app-backdrop fixed inset-0 z-[130] grid place-items-center overflow-y-auto p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <form onSubmit={(event) => { event.preventDefault(); onSubmit(event); }} role="dialog" aria-modal="true" aria-label={title} noValidate={false} className={`modal-card w-full ${width} p-0!`}>
      <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${danger ? "bg-[#fbe6ea] text-[#c44d63]" : "bg-[#f4f6f5] text-ink"}`}><Icon size={18} /></span>
          <div className="min-w-0"><h2 className="m-0 text-[18px]! font-semibold!">{title}</h2>{description && <p className="m-0 mt-0.5 text-[12.5px] leading-5 text-muted">{description}</p>}</div>
        </div>
        <button type="button" className="icon-button" aria-label="Close" onClick={onClose} disabled={busy}><X className="size-4" /></button>
      </header>
      {(children || error) && <div className="grid gap-4 px-6 py-5">
        {children}
        {error && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] text-danger">{error}</p>}
      </div>}
      <footer className="flex justify-end gap-2 border-t border-line bg-[#fbfcfb] px-6 py-4">
        <button type="button" className="secondary-button" onClick={onClose} disabled={busy}>Cancel</button>
        <button className={danger ? "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border-0 bg-[#c44d63] px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#ab3f54] disabled:cursor-not-allowed disabled:opacity-60" : "primary-button"} disabled={busy}>{busy ? busyLabel : submitLabel}</button>
      </footer>
    </form>
  </div>;
}

/* ── API errors ───────────────────────────────────────────────────────────── */
export interface FormProblem { message: string; fields: Record<string, string> }
/** Turns an API failure into a form-level message plus one message per field the API named. */
export function problemFrom(error: unknown, fallback = "We couldn’t save that. Please try again."): FormProblem {
  if (!(error instanceof ApiError)) return { message: fallback, fields: {} };
  const fields = Object.fromEntries(Object.entries(error.fields ?? {}).filter(([, messages]) => messages?.length).map(([field, messages]) => [field, messages.join(" ")]));
  if (error.status === 403) return { message: error.code === "NOT_NOTE_AUTHOR" ? error.message : "Your role can view this record but not change it.", fields };
  if (error.status === 404) return { message: "This record is no longer available. Go back and reopen the participant.", fields };
  if (error.status === 429) return { message: "That was a lot at once. Wait a moment and try again.", fields };
  if (error.status === 0) return { message: error.message, fields };
  return { message: Object.keys(fields).length ? "Check the highlighted fields." : error.message || fallback, fields };
}

/**
 * A write against one participant's record. On success the record and the directory are refetched and a toast is shown;
 * failures are left to the caller, which shows them next to the form.
 */
export function useRecordMutation<Input, Output>(participantId: string, mutationFn: (input: Input) => Promise<Output>, success: string | ((output: Output, input: Input) => string)) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (output, input) => {
      queryClient.invalidateQueries({ queryKey: ["participant-record", participantId] });
      queryClient.invalidateQueries({ queryKey: ["participants"] });
      notify(typeof success === "string" ? success : success(output, input));
    },
  });
}
