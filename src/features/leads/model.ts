import type { LeadChannel, LeadFunding, LeadRelationship, LeadSourceKind, LeadStage, LeadStart, LeadTemperature } from "../../liveApi";

/** The pipeline, in order. Waitlist, won and lost are where a lead ends up; the first four are being worked. */
export const stages: Array<{ value: LeadStage; label: string; hint: string }> = [
  { value: "new", label: "New", hint: "Nobody has answered yet" },
  { value: "contacted", label: "Contacted", hint: "We've replied or called" },
  { value: "qualified", label: "Qualified", hint: "Funding, area and supports check out" },
  { value: "intake", label: "Intake", hint: "Meet and greet, assessment or service agreement" },
  { value: "waitlist", label: "Waitlist", hint: "A good fit, waiting for a place or worker" },
  { value: "won", label: "Won", hint: "Became a participant" },
  { value: "lost", label: "Lost", hint: "Didn't go ahead" },
];
export const stageLabel = Object.fromEntries(stages.map((stage) => [stage.value, stage.label])) as Record<LeadStage, string>;
export const boardStages: LeadStage[] = ["new", "contacted", "qualified", "intake", "waitlist"];
export const openStages: LeadStage[] = ["new", "contacted", "qualified", "intake"];

export const channelLabel: Record<LeadChannel, string> = { email: "Email", web_form: "Website form", meta: "Facebook / Instagram", google_ads: "Google Ads", phone: "Phone call", referral: "Referral", walk_in: "Walk-in", other: "Other" };
export const relationshipLabel: Record<LeadRelationship, string> = { self: "The participant", family: "Family or carer", support_coordinator: "Support coordinator", plan_manager: "Plan manager", health_professional: "Health professional", other: "Someone else", unknown: "Not known" };
export const fundingLabel: Record<LeadFunding, string> = { ndia: "NDIA-managed", plan: "Plan-managed", self: "Self-managed", private: "Paying privately", unknown: "Not known" };
export const startLabel: Record<LeadStart, string> = { now: "As soon as possible", month: "Within weeks", later: "Later on", unknown: "Not known" };
export const sourceKindLabel: Record<LeadSourceKind, string> = { mailbox: "Email inbox", web_form: "Website form", meta: "Facebook & Instagram lead ads", google_ads: "Google Ads lead forms", webhook: "Zapier or webhook" };

/** The score chip stays neutral; only its dot says hot (the accent), warm or cold. */
export const temperatureLook: Record<LeadTemperature, { label: string; chip: string; dot: string }> = {
  hot: { label: "Hot", chip: "bg-[#f4f6f5] text-ink", dot: "bg-[#e2560b]" },
  warm: { label: "Warm", chip: "bg-[#f4f6f5] text-ink", dot: "bg-[#d99a1e]" },
  cold: { label: "Cold", chip: "bg-[#f4f6f5] text-muted", dot: "bg-[#b9c1bd]" },
};

export const initials = (name: string) => name.split(/\s+/).filter(Boolean).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "?";
export const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
export const leadName = (lead: { participantName: string; contactName: string; contactEmail?: string; contactPhone?: string }) => lead.participantName || lead.contactName || lead.contactEmail || lead.contactPhone || "Unnamed enquiry";

/** "5 min", "3 h", "2 d" since or until a moment. */
export function ago(iso: string, now = Date.now()) {
  const minutes = Math.round((now - new Date(iso).getTime()) / 60_000);
  const span = Math.abs(minutes);
  const text = span < 1 ? "just now" : span < 60 ? `${span} min` : span < 48 * 60 ? `${Math.round(span / 60)} h` : `${Math.round(span / 1440)} d`;
  return span < 1 ? text : minutes >= 0 ? `${text} ago` : `in ${text}`;
}
/** A number of minutes, as people say it. */
export function duration(minutes?: number) {
  if (minutes === undefined || minutes === null) return "–";
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))} min`;
  if (minutes < 48 * 60) return `${Math.round((minutes / 60) * 10) / 10} h`;
  return `${Math.round(minutes / 1440)} days`;
}
export const when = (iso: string) => new Date(iso).toLocaleString("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const day = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString("en-AU", { day: "numeric", month: "short" });
export const todayLocal = () => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
