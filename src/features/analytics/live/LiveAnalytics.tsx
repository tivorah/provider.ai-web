import { useQuery } from "@tanstack/react-query";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Minus, Table2, ChartColumn } from "lucide-react";
import { useState, type ReactNode } from "react";
import { CountUp } from "../../../components/CountUp";
import { PageHeader } from "../../../components/PageHeader";
import { Skeleton } from "../../../components/Skeleton";
import { analyticsApi, ApiError, type Analytics, type AnalyticsRanked } from "../../../liveApi";
import type { Page } from "../../../types";

/** Chart colours, checked for contrast and for colour-blind separation. Text never uses them: a swatch beside the words does. */
const colour = { completed: "#2a78d6", unfilled: "#e2560b", cancelled: "#6250d6", brand: "#2d3441" };
const periods = [4, 12, 26] as const;
const shortDay = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
const money = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });
const number = new Intl.NumberFormat("en-AU", { maximumFractionDigits: 1 });
const percent = (value: number | null) => (value === null ? "—" : `${Math.round(value * 100)}%`);
const stageName: Record<string, string> = { applied: "Applied", screening: "Screening", interview: "Interview", offer: "Offer" };
const planName: Record<string, string> = { agency: "NDIA-managed", plan: "Plan-managed", self: "Self-managed", none: "No current plan" };
const go = (page: Page) => window.dispatchEvent(new CustomEvent("provider-navigate", { detail: page }));

/** A round number at or above the largest value, so the axis reads 0 / 20 / 40 rather than 0 / 18.25 / 36.5. */
function niceTop(value: number) {
  if (value <= 0) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 5, 10].map((step) => step * power).find((candidate) => candidate >= value) ?? 10 * power;
}

/** How this period compares with the one before, in words with an arrow (never colour alone). */
function Change({ now, before, weeks, lowerIsBetter = false }: { now: number; before: number; weeks: number; lowerIsBetter?: boolean }) {
  if (!before) return <span className="text-muted">Nothing in the {weeks} weeks before to compare</span>;
  const change = (now - before) / before;
  if (Math.abs(change) < 0.005) return <span className="inline-flex items-center gap-1 text-muted"><Minus className="size-3.5" />Same as the previous {weeks} weeks</span>;
  const Icon = change > 0 ? ArrowUpRight : ArrowDownRight;
  const good = change > 0 !== lowerIsBetter;
  return <span className="inline-flex items-center gap-1 text-copy"><Icon className={`size-3.5 ${good ? "text-[#16815e]" : "text-[#c44d63]"}`} />{change > 0 ? "Up" : "Down"} {Math.abs(Math.round(change * 100))}% on the previous {weeks} weeks</span>;
}

function Tile({ label, value, children }: { label: string; value: string; children?: ReactNode }) {
  return <div className="summary-card"><p className="text-[13px] font-medium text-muted">{label}</p><strong className="mb-1.5 mt-3 block text-[26px] font-semibold leading-none tracking-[-.03em] text-ink"><CountUp value={value} /></strong><p className="text-xs leading-5">{children}</p></div>;
}

/** A chart with its title, and a switch to read the same numbers as a table. */
function ChartCard({ title, subtitle, table, legend, children, className = "" }: { title: string; subtitle: string; table: { head: string[]; rows: Array<Array<string | number>> }; legend?: Array<{ name: string; colour: string }>; children: ReactNode; className?: string }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <article className={`rounded-xl border border-line bg-white p-5 ${className}`}>
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0"><h2 className="m-0 text-[15px]! font-semibold!">{title}</h2><p className="m-0 mt-0.5 text-[12.5px] leading-5 text-muted">{subtitle}</p></div>
        <button type="button" className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 py-1.5 text-[12px] font-semibold text-copy transition-colors hover:border-[#c3ccc7]" aria-pressed={asTable} onClick={() => setAsTable((value) => !value)}>{asTable ? <ChartColumn className="size-3.5" /> : <Table2 className="size-3.5" />}{asTable ? "Chart" : "Table"}</button>
      </header>
      {legend && !asTable && <ul className="m-0 mb-3 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[12px] text-copy">{legend.map((entry) => <li key={entry.name} className="flex items-center gap-1.5"><i aria-hidden className="keep-colours size-2.5 rounded-[3px]" style={{ background: entry.colour }} />{entry.name}</li>)}</ul>}
      {asTable ? (
        <div className="max-h-72 overflow-auto rounded-lg border border-line"><table className="w-full border-collapse text-left text-[12.5px]"><thead><tr className="sticky top-0 bg-[#fbfcfb] text-[11.5px] uppercase tracking-[.04em] text-muted">{table.head.map((cell) => <th key={cell} className="border-b border-line px-3 py-2 font-semibold">{cell}</th>)}</tr></thead><tbody>{table.rows.map((row, index) => <tr key={index} className="border-b border-[#eef2f0] last:border-0">{row.map((cell, at) => <td key={at} className={`px-3 py-2 ${at ? "tabular-nums text-copy" : "text-ink"}`}>{cell}</td>)}</tr>)}</tbody></table></div>
      ) : children}
    </article>
  );
}

/** Columns over time, one per week; several series stack. Hover or tab to a week for its numbers. */
function Columns({ rows, series, format }: { rows: Array<{ key: string; label: string; title: string; values: number[] }>; series: Array<{ name: string; colour: string }>; format: (value: number) => string }) {
  const [active, setActive] = useState<number | null>(null);
  const top = niceTop(Math.max(0, ...rows.map((row) => row.values.reduce((sum, value) => sum + value, 0))));
  const every = Math.ceil(rows.length / 7);
  const focus = active === null ? null : rows[active]!;
  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-3" onMouseLeave={() => setActive(null)}>
      <div className="flex h-[200px] flex-col justify-between text-right text-[11px] tabular-nums text-muted" aria-hidden><span>{format(top)}</span><span>{format(top / 2)}</span><span>0</span></div>
      <div className="relative h-[200px]">
        {[0, 50, 100].map((line) => <i key={line} aria-hidden className="absolute inset-x-0 block h-px bg-[#e8ecea]" style={{ top: `${line}%` }} />)}
        <div className="relative flex h-full items-end">
          {rows.map((row, index) => {
            const last = row.values.reduce((found, value, at) => (value > 0 ? at : found), -1);
            return (
              <div key={row.key} tabIndex={0} role="img" aria-label={`${row.title}: ${series.map((entry, at) => `${entry.name} ${format(row.values[at] ?? 0)}`).join(", ")}`} onMouseEnter={() => setActive(index)} onFocus={() => setActive(index)} onBlur={() => setActive(null)}
                className={`flex h-full min-w-0 flex-1 items-end justify-center rounded-[4px] outline-none transition-colors ${active === index ? "bg-[#f4f7f5]" : ""}`}>
                <div className="chart-col keep-colours flex h-full w-[min(24px,62%)] flex-col-reverse gap-[2px]" style={{ animationDelay: `${index * 28}ms` }}>
                  {row.values.map((value, at) => value > 0 && <span key={at} className={`block w-full ${at === last ? "rounded-t-[4px]" : ""}`} style={{ height: `${(value / top) * 100}%`, background: series[at]!.colour }} />)}
                </div>
              </div>
            );
          })}
        </div>
        {focus && (
          <div role="status" className="pointer-events-none absolute top-1 z-10 min-w-[150px] rounded-lg border border-line bg-white px-3 py-2 text-[12px] shadow-[0_10px_24px_-14px_rgba(20,22,26,.5)]" style={active! < rows.length / 2 ? { left: `calc(${((active! + 1) / rows.length) * 100}% + 4px)` } : { right: `calc(${((rows.length - active!) / rows.length) * 100}% + 4px)` }}>
            <strong className="block font-semibold text-ink">{focus.title}</strong>
            {series.map((entry, at) => <span key={entry.name} className="mt-1 flex items-center justify-between gap-4 text-copy"><span className="flex items-center gap-1.5"><i aria-hidden className="keep-colours size-2 rounded-[2px]" style={{ background: entry.colour }} />{entry.name}</span><span className="font-semibold tabular-nums text-ink">{format(focus.values[at] ?? 0)}</span></span>)}
          </div>
        )}
      </div>
      <span />
      <div className="mt-2 flex text-[11px] text-muted" aria-hidden>{rows.map((row, index) => <span key={row.key} className="min-w-0 flex-1 whitespace-nowrap text-center">{index % every === 0 ? row.label : ""}</span>)}</div>
    </div>
  );
}

/** Ranked horizontal bars with the value at the tip. */
function Bars({ rows, format }: { rows: Array<{ name: string; value: number; note?: string }>; format: (value: number) => string }) {
  const top = Math.max(1, ...rows.map((row) => row.value));
  return (
    <ul className="m-0 grid list-none gap-2.5 p-0">
      {rows.map((row, index) => (
        <li key={row.name} className="grid grid-cols-[minmax(92px,34%)_1fr] items-center gap-3 text-[13px]" title={row.note ? `${row.name}: ${format(row.value)} · ${row.note}` : undefined}>
          <span className="truncate text-ink">{row.name}</span>
          <span className="flex min-w-0 items-center gap-2"><i aria-hidden className="chart-bar keep-colours block h-3.5 rounded-r-[4px]" style={{ width: `${Math.max(row.value ? 1.5 : 0, (row.value / top) * 78)}%`, background: colour.brand, animationDelay: `${index * 45}ms` }} /><span className="whitespace-nowrap text-[12.5px] font-semibold tabular-nums text-ink">{format(row.value)}{row.note && <span className="ml-1.5 font-normal text-muted">{row.note}</span>}</span></span>
        </li>
      ))}
    </ul>
  );
}
const Nothing = ({ children }: { children: ReactNode }) => <p className="m-0 grid min-h-32 place-items-center rounded-lg bg-[#fbfcfb] px-4 text-center text-[13px] leading-6 text-muted">{children}</p>;
const hours = (value: number) => `${number.format(value)} h`;
const rankedRows = (list: AnalyticsRanked[]) => list.map((row) => ({ name: row.name, value: row.hours, note: `${row.shifts} ${row.shifts === 1 ? "shift" : "shifts"}` }));

function Body({ data }: { data: Analytics }) {
  const { totals, previous, period, weekly } = data;
  const weeks = period.weeks;
  const weekRows = weekly.map((week) => ({ key: week.weekStart, label: shortDay.format(new Date(week.weekStart)), title: `Week of ${shortDay.format(new Date(week.weekStart))}`, week }));
  const outcomes = [{ name: "Completed", colour: colour.completed }, { name: "No worker", colour: colour.unfilled }, { name: "Cancelled", colour: colour.cancelled }];
  const allShifts = totals.completed + totals.cancelled + totals.unfilled;
  const stages = ["applied", "screening", "interview", "offer"].map((stage) => ({ name: stageName[stage]!, value: data.pipeline?.find((entry) => entry.stage === stage)?.count ?? 0 }));
  const plans = ["agency", "plan", "self", "none"].map((management) => ({ name: planName[management]!, value: data.planManagement?.find((entry) => entry.management === management)?.count ?? 0 })).filter((row) => row.value > 0);
  return (
    <>
      <div className="summary-grid">
        <Tile label="Support hours delivered" value={number.format(totals.hours)}><Change now={totals.hours} before={previous.hours} weeks={weeks} /></Tile>
        <Tile label="Shifts completed" value={String(totals.completed)}><Change now={totals.completed} before={previous.completed} weeks={weeks} /></Tile>
        <Tile label="Shifts with a worker" value={percent(totals.fillRate)}><span className="text-muted">{totals.unfilled ? `${totals.unfilled} went ahead without anyone assigned` : "Every shift had someone assigned"}</span></Tile>
        <Tile label="Cancelled" value={String(totals.cancelled)}>{allShifts ? <span className="text-muted">{Math.round((totals.cancelled / allShifts) * 100)}% of shifts in this period</span> : <span className="text-muted">No shifts in this period</span>}</Tile>
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <ChartCard className="xl:col-span-2" title="Support hours each week" subtitle="Hours from completed shifts, by the week the shift started."
          table={{ head: ["Week of", "Hours", "Shifts completed"], rows: weekRows.map((row) => [row.label, number.format(row.week.hours), row.week.completed]) }}>
          {totals.hours ? <Columns rows={weekRows.map((row) => ({ key: row.key, label: row.label, title: row.title, values: [row.week.hours] }))} series={[{ name: "Hours", colour: colour.brand }]} format={(value) => number.format(value)} /> : <Nothing>No completed shifts in the last {weeks} weeks yet. Hours appear here as shifts are completed.</Nothing>}
        </ChartCard>
        <article className="grid content-start gap-4 rounded-xl border border-line bg-white p-5">
          <div><h2 className="m-0 text-[15px]! font-semibold!">Coming up</h2><p className="m-0 mt-0.5 text-[12.5px] text-muted">The next 14 days on the roster.</p></div>
          <dl className="m-0 grid gap-3">
            <div className="flex items-baseline justify-between gap-3 border-b border-[#eef2f0] pb-3"><dt className="text-[13px] text-copy">Shifts booked</dt><dd className="m-0 text-[20px] font-semibold tabular-nums text-ink">{data.upcoming.shifts}</dd></div>
            <div className="flex items-baseline justify-between gap-3 border-b border-[#eef2f0] pb-3"><dt className="text-[13px] text-copy">Still need a worker</dt><dd className="m-0 text-[20px] font-semibold tabular-nums text-ink">{data.upcoming.unfilled}</dd></div>
            <div className="flex items-baseline justify-between gap-3 border-b border-[#eef2f0] pb-3"><dt className="text-[13px] text-copy">Completed shifts with a note</dt><dd className="m-0 text-[20px] font-semibold tabular-nums text-ink">{percent(totals.notesRate)}</dd></div>
            <div className="flex items-baseline justify-between gap-3"><dt className="text-[13px] text-copy">Active participants · workers</dt><dd className="m-0 text-[20px] font-semibold tabular-nums text-ink">{data.people.activeParticipants} · {data.people.activeWorkers}</dd></div>
          </dl>
          {data.upcoming.unfilled > 0 && <button type="button" className="secondary-button justify-self-start" onClick={() => go("roster")}>Open the roster<ArrowRight className="size-4" /></button>}
        </article>
      </div>

      <ChartCard className="mt-3" title="How shifts turned out each week" subtitle="Completed, cancelled, or left without a worker." legend={outcomes}
        table={{ head: ["Week of", "Completed", "No worker", "Cancelled"], rows: weekRows.map((row) => [row.label, row.week.completed, row.week.unfilled, row.week.cancelled]) }}>
        {allShifts ? <Columns rows={weekRows.map((row) => ({ key: row.key, label: row.label, title: row.title, values: [row.week.completed, row.week.unfilled, row.week.cancelled] }))} series={outcomes} format={(value) => String(Math.round(value * 10) / 10)} /> : <Nothing>No past shifts in the last {weeks} weeks.</Nothing>}
      </ChartCard>

      {(data.workers || data.participants) && (
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          {data.workers && <ChartCard title="Hours by worker" subtitle={`The eight people who delivered the most support in the last ${weeks} weeks.`} table={{ head: ["Worker", "Hours", "Shifts"], rows: data.workers.map((row) => [row.name, number.format(row.hours), row.shifts]) }}>{data.workers.length ? <Bars rows={rankedRows(data.workers)} format={hours} /> : <Nothing>No completed shifts yet.</Nothing>}</ChartCard>}
          {data.participants && <ChartCard title="Hours by participant" subtitle={`The eight participants who received the most support in the last ${weeks} weeks.`} table={{ head: ["Participant", "Hours", "Shifts"], rows: data.participants.map((row) => [row.name, number.format(row.hours), row.shifts]) }}>{data.participants.length ? <Bars rows={rankedRows(data.participants)} format={hours} /> : <Nothing>No completed shifts yet.</Nothing>}</ChartCard>}
        </div>
      )}

      {(data.pipeline || data.planManagement) && (
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          {data.pipeline && <ChartCard title="Recruitment pipeline" subtitle="Candidates at each stage right now." table={{ head: ["Stage", "Candidates"], rows: stages.map((row) => [row.name, row.value]) }}>{stages.some((row) => row.value) ? <Bars rows={stages} format={(value) => String(value)} /> : <Nothing>Nobody is in the pipeline at the moment.</Nothing>}</ChartCard>}
          {data.planManagement && <ChartCard title="How plans are managed" subtitle="Active participants, by the plan that covers today." table={{ head: ["Plan", "Participants"], rows: plans.map((row) => [row.name, row.value]) }}>{plans.length ? <Bars rows={plans} format={(value) => String(value)} /> : <Nothing>No active participants yet.</Nothing>}</ChartCard>}
        </div>
      )}

      {data.finance && (
        <section className="mt-6">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3"><div><h2 className="m-0 text-[17px]! font-semibold!">Money</h2><p className="m-0 mt-0.5 text-[12.5px] text-muted">From invoices raised in VivaWorkbench. Voided invoices are left out.</p></div><button type="button" className="secondary-button" onClick={() => go("finance")}>Open accounting<ArrowRight className="size-4" /></button></div>
          <div className="summary-grid">
            <Tile label={`Invoiced, last ${weeks} weeks`} value={money.format(data.finance.invoiced)}><Change now={data.finance.invoiced} before={data.finance.previousInvoiced} weeks={weeks} /></Tile>
            <Tile label={`Paid, last ${weeks} weeks`} value={money.format(data.finance.paid)}><span className="text-muted">Payments recorded in this period</span></Tile>
            <Tile label="Waiting to be paid" value={money.format(data.finance.outstanding)}><span className="text-muted">Approved or sent, not yet paid</span></Tile>
            <Tile label="Still in draft" value={money.format(data.finance.drafts)}><span className="text-muted">Not approved yet</span></Tile>
          </div>
        </section>
      )}
    </>
  );
}

export function LiveAnalytics() {
  const [weeks, setWeeks] = useState<(typeof periods)[number]>(12);
  const analytics = useQuery({ queryKey: ["analytics", weeks], queryFn: () => analyticsApi.read(weeks), placeholderData: (before) => before });
  return (
    <section className="page w-full max-w-none px-[clamp(12px,1.5vw,24px)] pb-14 pt-8 text-[13px]">
      <PageHeader category="Operations" title="Analytics" description="How the business is going: support delivered, how shifts turned out, your team, recruitment and money.">
        <div role="radiogroup" aria-label="Period" className="workspace-tabs mb-0!">
          {periods.map((option) => <button key={option} type="button" role="radio" aria-checked={weeks === option} className={weeks === option ? "active" : ""} onClick={() => setWeeks(option)}>{option} weeks</button>)}
        </div>
      </PageHeader>
      {analytics.data ? <div className={`transition-opacity ${analytics.isPlaceholderData ? "opacity-60" : ""}`}><p className="mb-4 mt-0 text-[12.5px] text-muted">{shortDay.format(new Date(analytics.data.period.from))} to {shortDay.format(new Date(analytics.data.period.to))} · weeks run Monday to Sunday</p><Body key={analytics.data.period.weeks} data={analytics.data} /></div>
        : analytics.isError ? <div role="alert" className="rounded-2xl border border-warning/30 bg-warning/5 p-6 text-[14px] leading-6 text-copy"><strong className="font-semibold text-ink">Analytics could not be loaded.</strong> {analytics.error instanceof ApiError ? analytics.error.message : "Check your connection."} <button className="border-0 bg-transparent p-0 font-semibold text-ink underline" onClick={() => analytics.refetch()}>Try again</button></div>
        : <div role="status" aria-label="Loading analytics" className="grid gap-3"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-28 rounded-xl" />)}</div><div className="grid gap-3 xl:grid-cols-3"><Skeleton className="h-72 rounded-xl xl:col-span-2" /><Skeleton className="h-72 rounded-xl" /></div><Skeleton className="h-72 rounded-xl" /></div>}
    </section>
  );
}
