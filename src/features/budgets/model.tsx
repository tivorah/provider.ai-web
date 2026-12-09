/** Plan budgets on screen: what each status means, the spending bar, and the words for dates and money. */
import type { BudgetFigures, BudgetGroup, BudgetKey, BudgetStatus } from "../../liveApi";

export const money = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });
export const cents = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" });
const shortDay = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
const shortDayYear = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
/** "17 Jan", or "17 Jan 2028" when it is not the same year as `today`. */
export const showDay = (iso: string, today?: string) => (today && iso.slice(0, 4) === today.slice(0, 4) ? shortDay : shortDayYear).format(new Date(`${iso}T00:00:00Z`));

export const statusMeta: Record<BudgetStatus, { label: string; pill: string; hint: string }> = {
  over: { label: "Over budget", pill: "bg-[#fbe6ea] text-[#b23a52]", hint: "More is spent or booked than the money left." },
  at_risk: { label: "Running out", pill: "bg-[#fdeee2] text-[#b4480c]", hint: "At the pace so far, the money runs out before the plan ends." },
  underused: { label: "Underused", pill: "bg-[#e8f0f8] text-[#1d5f92]", hint: "Past halfway with under half the expected spend. Unused funding may be lost at the plan review." },
  on_track: { label: "On track", pill: "bg-[#e7f3ee] text-[#16674c]", hint: "Spending is in step with the plan's dates." },
  not_started: { label: "Not started", pill: "bg-[#f1f3f2] text-copy", hint: "The plan has not started yet." },
  ended: { label: "Ended", pill: "bg-[#f1f3f2] text-copy", hint: "The plan's dates have passed." },
  no_budget: { label: "No amount", pill: "bg-[#f1f3f2] text-copy", hint: "No money is set for this." },
};
export const statusOrder: BudgetStatus[] = ["over", "at_risk", "underused", "on_track", "not_started", "no_budget", "ended"];

export function StatusPill({ status }: { status: BudgetStatus }) {
  return <span title={statusMeta[status].hint} className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${statusMeta[status].pill}`}>{statusMeta[status].label}</span>;
}

/** Purposes and categories a plan can be split into, in the order an NDIS plan lists them. */
export const groupLabels: Record<BudgetGroup, string> = { core: "Core supports", capacity: "Capacity building", capital: "Capital supports" };
export const categoryOptions: Array<{ key: BudgetKey; label: string; group: BudgetGroup; whole?: boolean }> = [
  { key: "core", label: "Core supports (flexible)", group: "core", whole: true },
  { key: "01", label: "Assistance with daily life (01)", group: "core" }, { key: "02", label: "Transport (02)", group: "core" }, { key: "03", label: "Consumables (03)", group: "core" }, { key: "04", label: "Social, economic and community participation (04)", group: "core" },
  { key: "capacity", label: "Capacity building (all)", group: "capacity", whole: true },
  { key: "07", label: "Support coordination (07)", group: "capacity" }, { key: "08", label: "Improved living arrangements (08)", group: "capacity" }, { key: "09", label: "Increased social and community participation (09)", group: "capacity" },
  { key: "10", label: "Finding and keeping a job (10)", group: "capacity" }, { key: "11", label: "Improved relationships (11)", group: "capacity" }, { key: "12", label: "Improved health and wellbeing (12)", group: "capacity" },
  { key: "13", label: "Improved learning (13)", group: "capacity" }, { key: "14", label: "Improved life choices (14)", group: "capacity" }, { key: "15", label: "Improved daily living skills (15)", group: "capacity" },
  { key: "capital", label: "Capital supports (all)", group: "capital", whole: true },
  { key: "05", label: "Assistive technology (05)", group: "capital" }, { key: "06", label: "Home modifications and SDA (06)", group: "capital" },
];

/**
 * Invoiced, then delivered but not invoiced, then booked, against the amount, with a mark for how far through the
 * plan's dates it is. Past the amount, the bar fills and turns red.
 */
export function BudgetBar({ figures, timeShare, size = "md" }: { figures: BudgetFigures; timeShare?: number; size?: "sm" | "md" }) {
  const scale = Math.max(figures.allocated, figures.used + figures.committed, 1);
  const width = (value: number) => `${Math.max(0, (value / scale) * 100)}%`;
  const overflow = figures.used + figures.committed > figures.allocated && figures.allocated > 0;
  const height = size === "sm" ? "h-1.5" : "h-2.5";
  return (
    <span className={`relative block ${height} overflow-hidden rounded-full bg-[#ebeeec]`} role="img" aria-label={`${money.format(figures.spent)} invoiced, ${money.format(figures.unbilled)} delivered not invoiced, ${money.format(figures.committed)} booked, of ${money.format(figures.allocated)}`}>
      <span className="bar-grow absolute inset-0 flex">
        <i className={`block h-full ${overflow ? "bg-[#b23a52]" : "bg-ink"}`} style={{ width: width(figures.spent) }} />
        <i className={`block h-full ${overflow ? "bg-[#d27186]" : "bg-[#7d8580]"}`} style={{ width: width(figures.unbilled) }} />
        <i className={`block h-full ${overflow ? "bg-[#efb9c5]" : "bg-[#c5ccc8]"}`} style={{ width: width(figures.committed) }} />
      </span>
      {overflow && <i className="absolute inset-y-0 w-px bg-white" style={{ left: width(figures.allocated) }} />}
      {timeShare !== undefined && timeShare > 0 && timeShare < 1 && <i title="Today, through the plan's dates" className="absolute -top-0.5 -bottom-0.5 w-0.5 rounded bg-[#e2560b]" style={{ left: `${(timeShare * figures.allocated / scale) * 100}%` }} />}
    </span>
  );
}

export const BarKey = () => (
  <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-muted">
    <span className="inline-flex items-center gap-1.5"><i className="h-2 w-3.5 rounded-sm bg-ink" />Invoiced</span>
    <span className="inline-flex items-center gap-1.5"><i className="h-2 w-3.5 rounded-sm bg-[#7d8580]" />Delivered, not invoiced</span>
    <span className="inline-flex items-center gap-1.5"><i className="h-2 w-3.5 rounded-sm bg-[#c5ccc8]" />Booked</span>
    <span className="inline-flex items-center gap-1.5"><i className="h-3 w-0.5 rounded bg-[#e2560b]" />Today</span>
  </span>
);

const DAY_MS = 86_400_000;
/** How far through its dates a plan is, 0 to 1. */
export function timeShareOf(plan: { startsOn: string; endsOn: string; today: string }) {
  const start = Date.parse(`${plan.startsOn}T00:00:00Z`), end = Date.parse(`${plan.endsOn}T00:00:00Z`), now = Date.parse(`${plan.today}T00:00:00Z`);
  const total = Math.max(1, Math.round((end - start) / DAY_MS) + 1);
  return Math.min(1, Math.max(0, (Math.round((now - start) / DAY_MS) + 1) / total));
}

/** "Core supports: runs out about 27 Jan", or the verdict alone for the whole plan. */
export const labelled = (label: string, text: string) => (label === "Whole plan" ? text : `${label}: ${text.charAt(0).toLowerCase()}${text.slice(1)}`);
/** One line on what the figures mean, for a person. */
export function verdict(figures: BudgetFigures, today: string) {
  if (figures.status === "over") return figures.remaining < 0 ? `${money.format(-figures.remaining)} over` : `${money.format(-figures.available)} more booked than is left`;
  if (figures.status === "at_risk") return figures.runOutOn ? `Runs out about ${showDay(figures.runOutOn, today)}` : `Heading for ${money.format(figures.projected)}`;
  if (figures.status === "underused") return `${figures.usedPercent}% used`;
  return `${money.format(Math.max(0, figures.available))} left after bookings`;
}
