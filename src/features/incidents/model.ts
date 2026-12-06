import type { IncidentCategory, IncidentSeverity, IncidentStatus, IncidentSummary, ReportableKind } from "../../liveApi";

/** The kinds of incident, in the order people look for them. */
export const categories: Array<{ value: IncidentCategory; label: string }> = [
  { value: "injury", label: "Injury or fall" }, { value: "health", label: "Health or medical" }, { value: "medication", label: "Medication" },
  { value: "behaviour", label: "Behaviour of concern" }, { value: "abuse_neglect", label: "Abuse or neglect concern" }, { value: "missing_person", label: "Missing person" },
  { value: "property", label: "Property damage or loss" }, { value: "vehicle", label: "Vehicle or transport" }, { value: "near_miss", label: "Near miss" },
  { value: "complaint", label: "Complaint" }, { value: "other", label: "Something else" },
];
export const categoryLabel = Object.fromEntries(categories.map((item) => [item.value, item.label])) as Record<IncidentCategory, string>;

export const severities: Array<{ value: IncidentSeverity; label: string; hint: string; colour: string }> = [
  { value: "low", label: "Low", hint: "No harm, or something nearly happened", colour: "#5d6b64" },
  { value: "medium", label: "Medium", hint: "Minor harm or upset; first aid at most", colour: "#b86e00" },
  { value: "high", label: "High", hint: "Harm needing medical care, or a serious risk", colour: "#c44d63" },
  { value: "critical", label: "Critical", hint: "Serious harm, police, or a life at risk", colour: "#9f1d35" },
];
export const severityOf = (value: IncidentSeverity) => severities.find((item) => item.value === value)!;

export const statuses: Record<IncidentStatus, { label: string; colour: string; step: number }> = {
  submitted: { label: "New", colour: "var(--color-brand-700)", step: 0 },
  reviewing: { label: "Being looked into", colour: "#1a6fb0", step: 1 },
  actions: { label: "Actions under way", colour: "#b86e00", step: 2 },
  closed: { label: "Closed", colour: "#16815e", step: 3 },
};
export const statusOrder: IncidentStatus[] = ["submitted", "reviewing", "actions", "closed"];

/** The kinds of incident a registered NDIS provider must tell the NDIS Commission about, in plain words. */
export const reportableKinds: Array<{ value: ReportableKind; label: string; hint: string }> = [
  { value: "death", label: "Death", hint: "The death of a person with disability" },
  { value: "serious_injury", label: "Serious injury", hint: "e.g. a fracture, burns, deep cuts, or any injury needing a hospital" },
  { value: "abuse_neglect", label: "Abuse or neglect", hint: "Physical, sexual, emotional or financial abuse, or neglect" },
  { value: "unlawful_contact", label: "Unlawful contact or assault", hint: "Unlawful physical or sexual contact with, or assault of, the person" },
  { value: "sexual_misconduct", label: "Sexual misconduct", hint: "Committed against, or in the presence of, the person" },
  { value: "restrictive_practice", label: "Unauthorised restrictive practice", hint: "A restraint, seclusion or similar used without authorisation" },
];
export const reportableLabel = Object.fromEntries(reportableKinds.map((item) => [item.value, item.label])) as Record<ReportableKind, string>;

export const dayTime = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const shortDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric" });
export const timeOnly = new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit" });

/** "2026-11-22T14:05" for a datetime-local field, in the viewer's time. */
export const toLocalInput = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** How long, in words: "45 minutes", "18 hours", "3 days". */
export function span(ms: number) {
  const minutes = Math.max(1, Math.round(Math.abs(ms) / 60_000));
  if (minutes < 90) return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} hours`;
  return `${Math.round(hours / 24)} days`;
}

/** Where an incident stands with the NDIS Commission, or undefined when it is not (possibly) reportable. */
export function commissionState(incident: Pick<IncidentSummary, "reportableKind" | "reportable" | "commissionNotifiedAt" | "commissionDueAt">, now = Date.now()) {
  if (!incident.reportableKind || incident.reportable === "no") return undefined;
  if (incident.commissionNotifiedAt) return { tone: "done" as const, text: "Commission told", left: 0 };
  const left = incident.commissionDueAt ? new Date(incident.commissionDueAt).getTime() - now : 0;
  if (left <= 0) return { tone: "overdue" as const, text: `Commission overdue by ${span(left)}`, left };
  return { tone: left < 6 * 3_600_000 ? ("urgent" as const) : ("due" as const), text: `Tell the Commission within ${span(left)}`, left };
}
export const commissionColour = { done: "#16815e", due: "#b86e00", urgent: "#c44d63", overdue: "#9f1d35" } as const;

/** Open one incident report from anywhere (a shift note, a notification): the address carries its id. */
export function openIncident(id: string) { window.location.hash = `/incidents?id=${encodeURIComponent(id)}`; }
