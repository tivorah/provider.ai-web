import type { HomeDocumentCategory, HomeKind, HomeNoteCategory, LeaseState, RoomState, SdaCategory } from "../../liveApi";

export const kinds: Array<{ value: HomeKind; label: string; short: string }> = [
  { value: "sil", label: "Supported independent living (SIL)", short: "SIL" },
  { value: "sda", label: "Specialist disability accommodation (SDA)", short: "SDA" },
  { value: "sil_sda", label: "SIL in an SDA home", short: "SIL · SDA" },
  { value: "respite", label: "Short-term accommodation (respite)", short: "Respite" },
  { value: "other", label: "Other accommodation", short: "Other" },
];
export const kindShort = Object.fromEntries(kinds.map((kind) => [kind.value, kind.short])) as Record<HomeKind, string>;

export const sdaCategories: Array<{ value: SdaCategory; label: string }> = [
  { value: "basic", label: "Basic" },
  { value: "improved_liveability", label: "Improved liveability" },
  { value: "fully_accessible", label: "Fully accessible" },
  { value: "robust", label: "Robust" },
  { value: "high_physical_support", label: "High physical support" },
];
export const sdaLabel = Object.fromEntries(sdaCategories.map((item) => [item.value, item.label])) as Record<SdaCategory, string>;

/** How each room state looks. Filled rooms are quiet (charcoal); only what needs action carries colour. */
export const roomStates: Record<RoomState, { label: string; hint: string; dot: string; text: string; chip: string }> = {
  occupied: { label: "Lived in", hint: "Someone lives here", dot: "bg-[#343b30]", text: "text-ink", chip: "bg-[#eceeed] text-ink" },
  moving_out: { label: "Moving out", hint: "Someone moves out soon and nobody is booked after them", dot: "bg-[#d99a1e]", text: "text-[#8a6a12]", chip: "bg-[#fbf3d9] text-[#8a6a12]" },
  moving_in: { label: "Booked", hint: "Empty now, someone is booked to move in", dot: "bg-[#4682c6]", text: "text-[#2f6aa8]", chip: "bg-[#e8f1fa] text-[#2f6aa8]" },
  vacant: { label: "Empty", hint: "Nobody lives here and nobody is booked", dot: "bg-white ring-[1.5px] ring-inset ring-[#e2560b]", text: "text-[#c2440c]", chip: "bg-[#fff1e6] text-[#c2440c]" },
  unavailable: { label: "Not offered", hint: "Empty and taken off offer (repairs, kept for someone)", dot: "bg-[repeating-linear-gradient(45deg,#d5dbd8_0_2px,#f3f5f4_2px_4px)]", text: "text-muted", chip: "bg-[#f1f3f2] text-muted" },
};

export const leaseLabel: Record<LeaseState, string> = { none: "No lease recorded", active: "Lease current", ending: "Lease ends soon", ended: "Lease ended", not_started: "Lease not started" };

export const noteCategories: Array<{ value: HomeNoteCategory; label: string; hint: string }> = [
  { value: "general", label: "General", hint: "Anything the house team should know" },
  { value: "handover", label: "Handover", hint: "For the next shift" },
  { value: "maintenance", label: "Maintenance", hint: "Something to fix; stays open until done" },
  { value: "safety", label: "Safety", hint: "A risk or a check; stays open until done" },
];
export const noteLabel = Object.fromEntries(noteCategories.map((item) => [item.value, item.label])) as Record<HomeNoteCategory, string>;

export const documentCategories: Array<{ value: HomeDocumentCategory; label: string }> = [
  { value: "lease", label: "Lease or tenancy" }, { value: "sda", label: "SDA enrolment" }, { value: "safety", label: "Fire and safety" },
  { value: "inspection", label: "Inspection" }, { value: "insurance", label: "Insurance" }, { value: "floor_plan", label: "Floor plan" }, { value: "other", label: "Other" },
];
export const documentLabel = Object.fromEntries(documentCategories.map((item) => [item.value, item.label])) as Record<HomeDocumentCategory, string>;

/** Features people pick often, offered as one-tap suggestions. */
export const homeFeatureIdeas = ["Step-free entry", "Accessible bathroom", "Ceiling hoists", "Fire sprinklers", "Emergency power", "Backyard", "Off-street parking", "Close to transport", "Wi-Fi", "Sensory room"];
export const roomFeatureIdeas = ["Ensuite", "Built-in wardrobe", "Ceiling hoist", "Air conditioning", "Garden view", "Smart home controls", "Twin beds"];

const dateFormat = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const shortDateFormat = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
/** A calendar date ("2026-11-25") as "25 Nov 2026"; the short form drops the year when it is this year. */
export const showDate = (date: string | undefined, today?: string) => {
  if (!date) return "";
  const value = new Date(`${date}T00:00:00Z`);
  return today && date.slice(0, 4) === today.slice(0, 4) ? shortDateFormat.format(value) : dateFormat.format(value);
};
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
/** "in 12 days", "today", "3 days ago". */
export function relative(date: string, today: string) {
  const days = daysBetween(today, date);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  const span = Math.abs(days) >= 60 ? `${Math.round(Math.abs(days) / 30)} months` : `${Math.abs(days)} days`;
  return days > 0 ? `in ${span}` : `${span} ago`;
}
/** How long someone has lived somewhere, in words: "2 years 3 months", "5 months", "12 days". */
export function tenure(from: string, to: string) {
  const days = Math.max(0, daysBetween(from, to));
  if (days < 45) return `${days} ${days === 1 ? "day" : "days"}`;
  const months = Math.round(days / 30.44);
  if (months < 12) return `${months} months`;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return `${years} ${years === 1 ? "year" : "years"}${rest ? ` ${rest} ${rest === 1 ? "month" : "months"}` : ""}`;
}
export const money = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });
export const moneyCents = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", minimumFractionDigits: 0, maximumFractionDigits: 2 });
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
export const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
export const todayLocal = () => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
export const fileSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`);
