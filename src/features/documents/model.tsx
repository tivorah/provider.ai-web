/** Shared words, colours and helpers for Policies (document control). */
import { ApiError, documentsApi, type DocumentArea, type DocumentKind, type DocumentReadState, type DocumentReviewState, type DocumentStatus } from "../../liveApi";
import type { Role } from "../../types";

export const kindLabels: Record<DocumentKind, string> = { policy: "Policy", procedure: "Procedure", form: "Form", guide: "Guide", plan: "Plan", other: "Other" };
/** Areas follow the NDIS Practice Standards, so the register reads like the auditor's checklist. */
export const areaLabels: Record<DocumentArea, string> = {
  governance: "Governance and operations", rights: "Rights and responsibilities", supports: "Provision of supports", environment: "Support environment",
  workforce: "Workforce", incidents: "Incidents and complaints", risk: "Risk and emergencies", clinical: "High-intensity and clinical", privacy: "Information and privacy", other: "Other",
};
export const roleLabels: Record<Role, string> = {
  owner: "Owners", administrator: "Administrators", hr_manager: "HR managers", roster_coordinator: "Roster coordinators", compliance_manager: "Compliance managers",
  finance_officer: "Finance officers", support_worker: "Support workers", auditor: "Auditors",
};
export const roleOrder: Role[] = ["support_worker", "roster_coordinator", "compliance_manager", "hr_manager", "finance_officer", "administrator", "owner", "auditor"];

export const statusMeta: Record<DocumentStatus, { label: string; pill: string }> = {
  draft: { label: "Draft", pill: "bg-[#f1f3f2] text-[#5b6460]" },
  active: { label: "In use", pill: "bg-[#e7f4ee] text-[#16674b]" },
  archived: { label: "Archived", pill: "bg-[#f1f3f2] text-[#7a817d]" },
};
export const reviewMeta: Record<DocumentReviewState, { label: string; tone: string }> = {
  overdue: { label: "Review overdue", tone: "text-[#b23a52]" },
  due_soon: { label: "Review due soon", tone: "text-[#b4480c]" },
  ok: { label: "Reviewed", tone: "text-copy" },
  not_set: { label: "No review date", tone: "text-muted" },
};
export const readMeta: Record<DocumentReadState, { label: string; pill: string }> = {
  overdue: { label: "Overdue", pill: "bg-[#fbe6ea] text-[#a3324a]" },
  to_read: { label: "To read", pill: "bg-[#fdf0e6] text-[#a24508]" },
  acknowledged: { label: "Read", pill: "bg-[#e7f4ee] text-[#16674b]" },
  not_needed: { label: "For reference", pill: "bg-[#f1f3f2] text-[#5b6460]" },
};

export const Pill = ({ className, children }: { className: string; children: React.ReactNode }) => <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${className}`}>{children}</span>;

const dayFormat = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const dayFormatThisYear = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
const stampFormat = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
/** A calendar date (YYYY-MM-DD), with the year only when it is not this year. */
export function showDay(day?: string, today = new Date().toISOString().slice(0, 10)) {
  if (!day) return "—";
  const date = new Date(`${day.slice(0, 10)}T00:00:00Z`);
  return day.slice(0, 4) === today.slice(0, 4) ? dayFormatThisYear.format(date) : dayFormat.format(date);
}
/** An instant, as a date in the viewer's own calendar. */
export const showDate = (value?: string, today?: string) => (value ? showDay(new Intl.DateTimeFormat("en-CA").format(new Date(value)), today) : "—");
export const showStamp = (value?: string) => (value ? stampFormat.format(new Date(value)) : "—");
export const fileSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`);
/** `day` plus whole months, kept to the end of a short month. */
export function addMonths(day: string, months: number) {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(date, last));
  return target.toISOString().slice(0, 10);
}
export const todayHere = () => new Intl.DateTimeFormat("en-CA").format(new Date());

export const problem = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);

/**
 * Opens a version. A PDF or picture opens in a new tab (the tab is opened straight away, inside the click, so the
 * browser does not block it); anything else is saved. Opening the version in use is what lets a person acknowledge it.
 */
export async function openVersion(documentId: string, versionId: string, fileName: string) {
  const viewable = /\.(pdf|png|jpe?g|webp|txt)$/i.test(fileName);
  const tab = viewable ? window.open("", "_blank") : null;
  try {
    const blob = await documentsApi.download(documentId, versionId);
    const url = URL.createObjectURL(blob);
    if (tab) tab.location.href = url;
    else {
      const link = document.createElement("a"); link.href = url; link.download = fileName; link.rel = "noopener";
      document.body.appendChild(link); link.click(); link.remove();
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
  } catch (cause) {
    tab?.close();
    throw cause;
  }
}

/** Saves a file the browser fetched (the acknowledgement evidence). */
export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a"); link.href = url; link.download = fileName; link.rel = "noopener";
  document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** "18 of 22 have read it" as a small bar. */
export function ReadBar({ done, required, overdue }: { done: number; required: number; overdue: number }) {
  const share = required ? done / required : 1;
  const late = required ? overdue / required : 0;
  return (
    <span className="relative block h-2 overflow-hidden rounded-full bg-[#eef1ef]" aria-hidden>
      <span className="absolute inset-y-0 left-0 rounded-full bg-[#1f7a5a]" style={{ width: `${Math.round(share * 100)}%` }} />
      {late > 0 && <span className="absolute inset-y-0 right-0 rounded-full bg-[#e2560b]/70" style={{ width: `${Math.round(late * 100)}%` }} />}
    </span>
  );
}
