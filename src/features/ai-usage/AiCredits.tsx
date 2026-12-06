/**
 * AI credits: how much AI the business has used this month and on what, what it will likely come to, the limits it
 * has set, and buying more. Shown in Settings (full) and on the dashboard (the meter). Only usage numbers are shown,
 * never what anyone asked or what the AI wrote.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, BellRing, Bot, CalendarClock, Check, CreditCard, Gauge, ShieldCheck, Sparkles, Table2, TrendingUp, TriangleAlert, Zap, type LucideIcon } from "lucide-react";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { CountUp } from "../../components/CountUp";
import { Select } from "../../components/Select";
import { Skeleton } from "../../components/Skeleton";
import { ApiError, aiUsageApi, type AiCreditSettings, type AiCreditSettingsInput, type AiCreditsBrief, type AiCreditsOverview, type AiFeature } from "../../liveApi";

const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
const credits = (value: number) => Math.round(value).toLocaleString("en-AU");
const precise = (value: number) => (value < 10 ? value.toLocaleString("en-AU", { maximumFractionDigits: 2 }) : credits(value));
const aud = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });
const dayMonth = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short" });
const longDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long" });
const fullDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric" });
const timeAgo = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const problem = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);
export const AI_CREDITS_KEY = ["ai-usage"] as const;

export { openAiCredits } from "./open";
import { openAiCredits } from "./open";
import { poll } from "../../realtime/liveUpdates";

/** The month's meter: a bar that fills from the left, orange while there is room, amber when low, red when used up. */
function Meter({ percent, status, label }: { percent: number; status: AiCreditsBrief["status"]; label: string }) {
  const [shown, setShown] = useState(0);
  useEffect(() => { const frame = requestAnimationFrame(() => setShown(Math.min(100, percent))); return () => cancelAnimationFrame(frame); }, [percent]);
  const fill = status === "used_up" ? "bg-danger" : status === "low" ? "bg-[#d98a14]" : "bg-brand-600";
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(100, percent))} className="relative h-2.5 overflow-hidden rounded-full bg-[#edf0ee]">
      <span className={`absolute inset-y-0 left-0 rounded-full ${fill} transition-[width] duration-[1100ms] ease-[cubic-bezier(.22,1,.36,1)]`} style={{ width: `${shown}%` }} />
      {[75, 90].map((mark) => <i key={mark} aria-hidden className="absolute inset-y-0 w-px bg-white/80" style={{ left: `${mark}%` }} />)}
    </div>
  );
}

function StatusBadge({ status }: { status: AiCreditsBrief["status"] }) {
  const look = status === "used_up" ? "bg-danger/10 text-danger" : status === "low" ? "bg-[#fdf3e1] text-[#8a5a0b]" : "bg-[#e3f5ec] text-[#16815e]";
  const words = status === "used_up" ? "Used up" : status === "low" ? "Running low" : "Plenty left";
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${look}`}><i className="size-1.5 rounded-full bg-current" />{words}</span>;
}

/** A switch that moves the moment it is pressed; the caller rolls it back if the save is refused. */
function Switch({ on, label, onChange, disabled = false }: { on: boolean; label: string; onChange: (next: boolean) => void; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
      className={`relative h-5 w-9 shrink-0 rounded-full border-0 transition-colors duration-200 disabled:opacity-50 ${on ? "bg-brand-600" : "bg-[#d5dbd8]"}`}>
      <span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left] duration-200 ${on ? "left-[18px]" : "left-0.5"}`} />
    </button>
  );
}

/** A number box that saves when it loses focus or Enter is pressed. Empty means "no limit". */
function LimitField({ value, label, onSave, disabled, suffix = "credits" }: { value: number | null; label: string; onSave: (next: number | null) => void; disabled?: boolean; suffix?: string }) {
  const [text, setText] = useState(value === null ? "" : String(value));
  useEffect(() => { setText(value === null ? "" : String(value)); }, [value]);
  const commit = () => {
    const trimmed = text.trim();
    const next = trimmed === "" ? null : Math.max(0, Math.round(Number(trimmed)));
    if (trimmed !== "" && !Number.isFinite(Number(trimmed))) { setText(value === null ? "" : String(value)); return; }
    if (next !== value) onSave(next);
  };
  return (
    <label className="flex items-center gap-2 text-[12.5px] text-muted">
      <span className="sr-only">{label}</span>
      <input inputMode="numeric" aria-label={label} disabled={disabled} value={text} placeholder="No limit" onChange={(event) => setText(event.target.value.replace(/[^\d]/g, ""))} onBlur={commit}
        onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); (event.target as HTMLInputElement).blur(); } }}
        className="workspace-field h-9! min-h-9! w-28! px-3! text-right tabular-nums" />
      <span>{suffix}</span>
    </label>
  );
}

/**
 * Credits used each day this month: one series, so no legend. Thin bars with rounded tops on a quiet baseline,
 * a tooltip on hover or focus, and a table view for screen readers and anyone who prefers numbers.
 */
export function DailyChart({ days, resetsAt }: { days: AiCreditsOverview["daily"]; resetsAt: string }) {
  const [table, setTable] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const titleId = useId();
  const max = Math.max(1, ...days.map((day) => day.credits));
  const nice = (() => { const step = 10 ** Math.floor(Math.log10(max)); return Math.ceil(max / step) * step; })();
  const total = days.reduce((sum, day) => sum + day.credits, 0);
  const lastDay = new Date(new Date(resetsAt).getTime() - 1);
  const daysInMonth = Number(new Intl.DateTimeFormat("en-AU", { day: "numeric", timeZone: "Australia/Sydney" }).format(lastDay)) || days.length;
  const width = 640; const height = 150; const left = 34; const bottom = 22; const top = 10;
  const slot = (width - left) / Math.max(daysInMonth, days.length, 1);
  const bar = Math.max(3, Math.min(14, slot - 2));
  const y = (value: number) => top + (height - top - bottom) * (1 - value / nice);
  const focus = hover === null ? undefined : days[hover];
  return (
    <figure className="m-0">
      <figcaption className="mb-2 flex items-center justify-between gap-3">
        <span id={titleId} className="text-[13px] font-semibold text-ink">Credits used each day <span className="font-normal text-muted">· {precise(total)} this month</span></span>
        <button type="button" onClick={() => setTable((value) => !value)} aria-pressed={table} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 text-[12px] font-medium text-copy hover:border-[#cfd6d2]">
          <Table2 className="size-3.5" />{table ? "Show chart" : "Show as table"}
        </button>
      </figcaption>
      {table ? (
        <div className="max-h-56 overflow-auto rounded-xl border border-line">
          <table className="w-full border-collapse text-[12.5px]">
            <thead className="sticky top-0 bg-[#f7f8f7] text-left text-muted"><tr><th className="px-3 py-2 font-medium">Day</th><th className="px-3 py-2 text-right font-medium">Credits</th></tr></thead>
            <tbody>{days.map((day) => <tr key={day.date} className="border-t border-[#eef1ef]"><td className="px-3 py-1.5 text-copy">{dayMonth.format(new Date(`${day.date}T12:00:00`))}</td><td className="px-3 py-1.5 text-right tabular-nums text-ink">{precise(day.credits)}</td></tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full overflow-visible" role="img" aria-labelledby={titleId} onMouseLeave={() => setHover(null)}>
            {[0, 0.5, 1].map((share) => (
              <g key={share}>
                <line x1={left} x2={width} y1={y(nice * share)} y2={y(nice * share)} stroke="#eef1ef" strokeWidth={1} />
                <text x={left - 6} y={y(nice * share) + 3.5} textAnchor="end" className="fill-[#8b938e] text-[10px] tabular-nums">{credits(nice * share)}</text>
              </g>
            ))}
            {days.map((day, index) => {
              const x = left + index * slot + (slot - bar) / 2;
              const h = Math.max(day.credits > 0 ? 2 : 0, height - bottom - y(day.credits));
              const label = `${dayMonth.format(new Date(`${day.date}T12:00:00`))}: ${precise(day.credits)} credits`;
              return (
                <g key={day.date}>
                  {/* The hover target is the whole day's column, wider and taller than the bar. */}
                  <rect x={left + index * slot} y={top} width={slot} height={height - top - bottom} fill="transparent" tabIndex={0} aria-label={label} onMouseEnter={() => setHover(index)} onFocus={() => setHover(index)} onBlur={() => setHover(null)} />
                  {h > 0 && <path d={`M${x},${height - bottom} v${-(h - Math.min(4, h))} q0,${-Math.min(4, h)} ${Math.min(4, bar / 2)},${-Math.min(4, h)} h${bar - 2 * Math.min(4, bar / 2)} q${Math.min(4, bar / 2)},0 ${Math.min(4, bar / 2)},${Math.min(4, h)} v${h - Math.min(4, h)} z`}
                    className={`bar-rise pointer-events-none transition-opacity ${hover === null || hover === index ? "fill-brand-600" : "fill-brand-600 opacity-35"}`} style={{ animationDelay: `${index * 18}ms`, transformBox: "fill-box" }} />}
                  {(index === 0 || (index + 1) % 7 === 0) && <text x={left + index * slot + slot / 2} y={height - 6} textAnchor="middle" className="fill-[#8b938e] text-[10px]">{dayMonth.format(new Date(`${day.date}T12:00:00`))}</text>}
                </g>
              );
            })}
            <line x1={left} x2={width} y1={height - bottom} y2={height - bottom} stroke="#dfe4e1" strokeWidth={1} />
          </svg>
          {focus && hover !== null && (
            <div role="status" className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-[12px] shadow-[0_10px_24px_-14px_rgba(20,24,32,.45)]"
              style={{ left: `${((left + hover * slot + slot / 2) / width) * 100}%` }}>
              <span className="block font-semibold text-ink tabular-nums">{precise(focus.credits)} credits</span>
              <span className="block text-muted">{longDate.format(new Date(`${focus.date}T12:00:00`))}</span>
            </div>
          )}
        </div>
      )}
    </figure>
  );
}

function Breakdown({ title, icon: Icon, rows, empty }: { title: string; icon: LucideIcon; rows: Array<{ key: string; label: string; sub?: string; value: number }>; empty: string }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <section className="rounded-xl border border-line p-4">
      <h3 className="m-0 mb-3 flex items-center gap-2 text-[13px]! font-semibold! text-ink"><Icon className="size-4 text-muted" />{title}</h3>
      {rows.length ? (
        <ul className="stagger m-0 grid list-none gap-2.5 p-0">
          {rows.map((row) => (
            <li key={row.key} className="grid gap-1">
              <span className="flex items-baseline justify-between gap-3 text-[12.5px]"><span className="min-w-0 truncate text-copy" title={row.label}>{row.label}{row.sub ? <span className="text-muted"> · {row.sub}</span> : null}</span><strong className="shrink-0 font-semibold tabular-nums text-ink">{precise(row.value)}</strong></span>
              <span className="h-1.5 overflow-hidden rounded-full bg-[#f0f2f1]"><span className="block h-full rounded-full bg-brand-500/80 transition-[width] duration-700" style={{ width: `${(row.value / max) * 100}%` }} /></span>
            </li>
          ))}
        </ul>
      ) : <p className="m-0 text-[12.5px] text-muted">{empty}</p>}
    </section>
  );
}

function Row({ icon: Icon, title, copy, children }: { icon?: LucideIcon; title: string; copy?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eef1ef] py-3 first:border-t-0 first:pt-0">
      <div className="flex min-w-0 flex-1 items-start gap-2.5">
        {Icon && <Icon className="mt-0.5 size-4 shrink-0 text-muted" />}
        <div className="min-w-0"><strong className="block text-[13px] font-semibold text-ink">{title}</strong>{copy && <span className="block text-[12.5px] leading-5 text-muted">{copy}</span>}</div>
      </div>
      <div className="flex shrink-0 items-center gap-3">{children}</div>
    </div>
  );
}

/** The full AI credits section in Settings. */
export function AiCreditsSection() {
  const queryClient = useQueryClient();
  const overview = useQuery({ queryKey: AI_CREDITS_KEY, queryFn: aiUsageApi.overview, refetchInterval: poll(60_000), retry: false });
  const data = overview.data;
  const [justBought, setJustBought] = useState<string | null>(null);

  // Back from Stripe: say what happened, and keep checking until the webhook has added the credits.
  useEffect(() => {
    const outcome = new URLSearchParams(window.location.hash.split("?")[1] ?? "").get("credits");
    if (!outcome) return;
    setJustBought(outcome);
    if (outcome === "bought") notify("Thanks. Your credits will appear here as soon as the payment is confirmed.");
    window.history.replaceState(null, "", `${window.location.pathname}#/settings`);
    window.setTimeout(() => document.getElementById("ai-credits")?.scrollIntoView({ behavior: "smooth", block: "start" }), 200);
    const timer = window.setInterval(() => void queryClient.invalidateQueries({ queryKey: AI_CREDITS_KEY }), 4000);
    const stop = window.setTimeout(() => window.clearInterval(timer), 40_000);
    return () => { window.clearInterval(timer); window.clearTimeout(stop); };
  }, [queryClient]);

  const save = useMutation({
    mutationFn: (input: AiCreditSettingsInput) => aiUsageApi.saveSettings(input),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: AI_CREDITS_KEY });
      const previous = queryClient.getQueryData<AiCreditsOverview>(AI_CREDITS_KEY);
      if (previous?.settings) {
        const features = { ...previous.settings.features, ...(input.features ?? {}) } as AiCreditSettings["features"];
        const botLimits = Object.fromEntries(Object.entries({ ...previous.settings.botLimits, ...(input.botLimits ?? {}) }).filter(([, value]) => value !== null)) as Record<string, number>;
        queryClient.setQueryData<AiCreditsOverview>(AI_CREDITS_KEY, { ...previous, ...(input.hardStop !== undefined ? { hardStop: input.hardStop } : {}), settings: { ...previous.settings, ...input, features, botLimits } as AiCreditSettings });
      }
      return { previous };
    },
    onSuccess: (next) => { queryClient.setQueryData(AI_CREDITS_KEY, next); void queryClient.invalidateQueries({ queryKey: ["ai-usage-summary"] }); },
    onError: (cause, _input, context) => { if (context?.previous) queryClient.setQueryData(AI_CREDITS_KEY, context.previous); notify(problem(cause, "That change could not be saved. It has been put back.")); },
  });
  const buy = useMutation({
    mutationFn: aiUsageApi.purchase,
    onSuccess: (result) => {
      if (result.mode === "stripe") { window.location.assign(result.url); return; }
      notify(`${credits(result.credits)} test credits added.`);
      void queryClient.invalidateQueries({ queryKey: AI_CREDITS_KEY });
      void queryClient.invalidateQueries({ queryKey: ["ai-usage-summary"] });
    },
    onError: (cause) => notify(problem(cause, "Buying credits didn't work. Nothing was charged.")),
  });

  if (overview.isLoading) return <div className="grid gap-3" aria-label="Loading AI credits"><Skeleton className="h-24 w-full rounded-xl" /><div className="grid gap-3 md:grid-cols-3"><Skeleton className="h-20 rounded-xl" /><Skeleton className="h-20 rounded-xl" /><Skeleton className="h-20 rounded-xl" /></div><Skeleton className="h-40 w-full rounded-xl" /></div>;
  if (overview.isError || !data) {
    const update = overview.error instanceof ApiError && overview.error.code === "DATABASE_UPDATE_NEEDED";
    return <p role="alert" className="m-0 rounded-xl border border-danger/20 bg-danger/5 p-4 text-[13px] text-danger">{update ? "AI credits need a database update before they can be shown. Ask whoever runs your VivaWorkbench to apply it." : problem(overview.error, "AI credits could not be loaded.")} <button type="button" className="border-0 bg-transparent p-0 font-semibold underline" onClick={() => void overview.refetch()}>Try again</button></p>;
  }

  const settings = data.settings;
  const manage = data.canManage && Boolean(settings);
  const resets = longDate.format(new Date(`${data.month.resetsOn}T12:00:00`));
  const runsOut = data.forecast.runsOutOn ? longDate.format(new Date(data.forecast.runsOutOn)) : undefined;
  const features = data.byFeature.filter((row) => row.credits > 0).sort((a, b) => b.credits - a.credits).map((row) => ({ key: row.feature, label: row.label, sub: `${row.uses} ${row.uses === 1 ? "use" : "uses"}`, value: row.credits }));
  const bots = data.byBot.filter((bot) => bot.credits > 0).sort((a, b) => b.credits - a.credits).map((bot) => ({ key: bot.id, label: bot.name, sub: `${bot.runs} ${bot.runs === 1 ? "run" : "runs"}`, value: bot.credits }));
  const people = data.byPerson.map((person) => ({ key: person.userId, label: person.name, sub: `${person.uses} ${person.uses === 1 ? "question" : "questions"}`, value: person.credits }));
  const change = (input: AiCreditSettingsInput) => save.mutate(input);

  return (
    <div className="grid gap-5">
      {justBought === "cancelled" && <p className="pop-in m-0 rounded-xl border border-line bg-[#f7f8f7] p-3 text-[12.5px] text-copy">The purchase was cancelled. Nothing was charged.</p>}

      {/* The meter */}
      <section className="grid gap-4 rounded-2xl border border-[#f0e6dd] bg-[linear-gradient(135deg,#fffaf5,#ffffff_60%)] p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="m-0 flex items-center gap-2 text-[12px] font-medium text-muted">{data.plan.name} plan · {credits(data.plan.credits)} credits a month <StatusBadge status={data.status} /></p>
            <p className="m-0 mt-1.5 text-[30px] font-semibold leading-none tracking-[-.04em] text-ink tabular-nums"><CountUp value={credits(data.used)} /> <span className="text-[15px] font-medium tracking-normal text-muted">of {credits(data.plan.credits)} used</span></p>
          </div>
          <div className="grid gap-1 text-right text-[12.5px] text-muted">
            <span className="inline-flex items-center justify-end gap-1.5"><CalendarClock className="size-3.5" />Resets on {resets} · {data.month.daysLeft} {data.month.daysLeft === 1 ? "day" : "days"} to go</span>
            {data.topUpsLeft > 0 && <span className="inline-flex items-center justify-end gap-1.5 font-medium text-ink"><Zap className="size-3.5 text-brand-600" />{credits(data.topUpsLeft)} bought credits left</span>}
          </div>
        </div>
        <Meter percent={data.percent} status={data.status} label="Share of this month's AI credits used" />
        <dl className="m-0 grid gap-2.5 sm:grid-cols-3">
          <div className="rounded-xl bg-white/80 px-4 py-3 ring-1 ring-[#eef1ef]"><dt className="text-[11.5px] text-muted">Left to use{data.topUpsLeft > 0 ? ", with bought credits" : ""}</dt><dd className="m-0 mt-1 text-lg font-semibold tabular-nums text-ink">{credits(data.available)}</dd></div>
          <div className="rounded-xl bg-white/80 px-4 py-3 ring-1 ring-[#eef1ef]"><dt className="flex items-center gap-1 text-[11.5px] text-muted"><TrendingUp className="size-3.5" />Likely by month end</dt><dd className="m-0 mt-1 text-lg font-semibold tabular-nums text-ink">{credits(data.forecast.projected)}</dd></div>
          <div className="rounded-xl bg-white/80 px-4 py-3 ring-1 ring-[#eef1ef]"><dt className="flex items-center gap-1 text-[11.5px] text-muted"><Bot className="size-3.5" />Bots, a month</dt><dd className="m-0 mt-1 text-lg font-semibold tabular-nums text-ink">≈ {credits(data.forecast.botsPerMonth)}</dd></div>
        </dl>
        {runsOut ? (
          <p className="pop-in m-0 flex gap-2 rounded-xl border border-[#ecdcae] bg-[#fdf8e7] p-3 text-[12.5px] font-medium leading-5 text-[#6f5510]"><TriangleAlert className="mt-0.5 size-4 shrink-0" />At this rate you'll run out around {runsOut}. {data.hardStop ? "AI features would then pause until the 1st." : "The hard stop is off, so AI would keep going past your credits."} Lower a limit, pause a bot, or add credits below.</p>
        ) : data.used > 0 ? <p className="m-0 flex items-center gap-2 text-[12.5px] text-muted"><Check className="size-4 text-[#16815e]" />At this rate your credits will last the month.</p> : null}
      </section>

      <DailyChart days={data.daily} resetsAt={data.month.resetsAt} />

      <div className="grid gap-3 lg:grid-cols-3">
        <Breakdown title="By feature" icon={Sparkles} rows={features} empty="Nothing has used AI this month yet." />
        <Breakdown title="By bot" icon={Bot} rows={bots} empty="No bot has used AI this month." />
        <Breakdown title="Sage, by person" icon={Gauge} rows={people} empty="Nobody has asked Sage this month." />
      </div>

      {/* What the bots are expected to use */}
      {data.byBot.length > 0 && (
        <section className="rounded-xl border border-line p-4">
          <h3 className="m-0 mb-1 flex items-center gap-2 text-[13px]! font-semibold! text-ink"><Bot className="size-4 text-muted" />What each bot is expected to use</h3>
          <p className="m-0 mb-3 text-[12.5px] text-muted">From its schedule and what its runs have used. Bots that follow rules use no credits and aren't listed.</p>
          <ul className="m-0 grid list-none gap-0 p-0">
            {data.byBot.map((bot) => (
              <li key={bot.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-[#eef1ef] py-2.5 first:border-t-0">
                <span className="min-w-0 text-[13px]"><strong className="font-semibold text-ink">{bot.name}</strong> <span className="text-muted">· {bot.enabled ? "on" : "paused"} · about {bot.perRun.toLocaleString("en-AU", { maximumFractionDigits: 1 })} a run{bot.measured ? "" : " (estimate)"}</span></span>
                <span className="flex items-center gap-3">
                  <span className="text-[12.5px] tabular-nums text-copy">≈ {credits(bot.perMonth)} a month</span>
                  {manage && <LimitField label={`Monthly limit for ${bot.name}`} value={bot.limit} onSave={(next) => change({ botLimits: { [bot.id]: next } })} disabled={save.isPending} />}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Controls */}
      {manage && settings && (
        <section className="rounded-xl border border-line p-4">
          <h3 className="m-0 mb-3 flex items-center gap-2 text-[13px]! font-semibold! text-ink"><ShieldCheck className="size-4 text-muted" />Limits and alerts</h3>
          <Row title="Stop AI when credits run out" copy="Recommended. AI features pause, and everything else keeps working with standard wording. Turn off to keep AI going past your credits.">
            <Switch on={settings.hardStop} label="Stop AI when credits run out" onChange={(next) => change({ hardStop: next })} />
          </Row>
          <Row title="Monthly limit" copy="Never use more than this in a month, even with credits left.">
            <LimitField label="Monthly limit" value={settings.monthlyCap} onSave={(next) => change({ monthlyCap: next })} disabled={save.isPending} />
          </Row>
          <Row title="Sage, per person per day" copy="Stops one person using most of the month's credits.">
            <LimitField label="Sage credits per person per day" value={settings.sageDailyPerPerson} onSave={(next) => change({ sageDailyPerPerson: next })} disabled={save.isPending} />
          </Row>
          <Row icon={BellRing} title="Email me at 75%, 90% and 100%" copy="Sent to everyone who can manage AI credits. The bell shows them either way.">
            <Switch on={settings.alertEmails} label="Email alerts" onChange={(next) => change({ alertEmails: next })} />
          </Row>
          <h4 className="m-0 mb-1 mt-4 text-[12px]! font-semibold! uppercase tracking-[.06em] text-muted">Each feature</h4>
          {data.byFeature.map((row) => (
            <Row key={row.feature} title={row.label} copy={`${row.detail}. ${row.credits > 0 ? `${precise(row.credits)} credits this month.` : "Nothing used this month."}`}>
              <LimitField label={`Monthly limit for ${row.label}`} value={settings.features[row.feature as AiFeature]?.limit ?? null} onSave={(next) => change({ features: { [row.feature]: { on: settings.features[row.feature as AiFeature]?.on ?? true, limit: next } } })} disabled={save.isPending} />
              <Switch on={settings.features[row.feature as AiFeature]?.on ?? true} label={`AI for ${row.label}`} onChange={(next) => change({ features: { [row.feature]: { on: next, limit: settings.features[row.feature as AiFeature]?.limit ?? null } } })} />
            </Row>
          ))}
        </section>
      )}

      {/* Buying more */}
      <section className="rounded-xl border border-line p-4">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="m-0 flex items-center gap-2 text-[13px]! font-semibold! text-ink"><CreditCard className="size-4 text-muted" />Add more credits</h3>
            <p className="m-0 mt-0.5 text-[12.5px] text-muted">Used after your plan's monthly credits. They last 12 months. Prices include GST.</p>
          </div>
          {data.buying === "test" && <span className="rounded-full bg-[#eef2ff] px-2.5 py-1 text-[11.5px] font-semibold text-[#3949a8]">Development: test purchases only</span>}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {data.packs.map((pack, index) => (
            <article key={pack.id} className={`relative grid gap-2 rounded-xl border p-4 transition-shadow hover:shadow-[0_10px_30px_-20px_rgba(20,24,32,.45)] ${index === 1 ? "border-brand-300 bg-brand-25" : "border-line bg-white"}`}>
              {index === 1 && <span className="absolute -top-2.5 left-4 rounded-full bg-brand-600 px-2 py-0.5 text-[10.5px] font-semibold text-white">Best value for most</span>}
              <strong className="text-[20px] font-semibold tracking-[-.03em] text-ink tabular-nums">{credits(pack.credits)} <span className="text-[13px] font-medium tracking-normal text-muted">credits</span></strong>
              <span className="text-[13px] text-copy">{aud.format(pack.priceAud)} <span className="text-muted">· {(pack.priceAud / pack.credits * 100).toLocaleString("en-AU", { maximumFractionDigits: 1 })}¢ a credit</span></span>
              {manage ? (
                <button type="button" disabled={buy.isPending || data.buying === "off"} onClick={() => buy.mutate(pack.id)} className={`${index === 1 ? "primary-button" : "secondary-button"} mt-1 min-h-9!`}>
                  {buy.isPending && buy.variables === pack.id ? "Opening…" : data.buying === "stripe" ? "Buy" : data.buying === "test" ? "Test purchase (development only)" : "Not available yet"}
                </button>
              ) : null}
            </article>
          ))}
        </div>
        {!manage && <p className="m-0 mt-3 text-[12.5px] text-muted">Ask an administrator to add credits or change limits.</p>}
        {data.buying === "off" && manage && <p className="m-0 mt-3 text-[12.5px] text-muted">Buying credits isn't switched on yet.</p>}
        {manage && settings && (
          <div className="mt-4 border-t border-[#eef1ef] pt-3">
            <Row title="Top up automatically" copy={data.buying === "stripe" && !settings.cardSaved ? "Buy a pack once with a card to turn this on. That card is then used when credits run low." : "Buys the pack you choose when less than 10% of a month's credits are left, at most once every 6 hours."}>
              <div className="w-44"><Select size="sm" ariaLabel="Pack to buy automatically" value={settings.autoTopUpPack} onChange={(value) => change({ autoTopUpPack: value as AiCreditSettings["autoTopUpPack"] })} options={data.packs.map((pack) => ({ value: pack.id, label: `${credits(pack.credits)} for ${aud.format(pack.priceAud)}` }))} /></div>
              <Switch on={settings.autoTopUp} label="Top up automatically" disabled={data.buying === "off" || (data.buying === "stripe" && !settings.cardSaved)} onChange={(next) => change({ autoTopUp: next })} />
            </Row>
          </div>
        )}
        {data.purchases.length > 0 && (
          <div className="mt-4 overflow-x-auto rounded-xl border border-line">
            <table className="w-full min-w-[520px] border-collapse text-[12.5px]">
              <caption className="sr-only">Credits bought</caption>
              <thead className="bg-[#f7f8f7] text-left text-muted"><tr><th className="px-3 py-2 font-medium">Bought</th><th className="px-3 py-2 font-medium">Credits</th><th className="px-3 py-2 font-medium">Left</th><th className="px-3 py-2 font-medium">Price</th><th className="px-3 py-2 font-medium">Lasts until</th></tr></thead>
              <tbody>
                {data.purchases.map((purchase) => (
                  <tr key={purchase.id} className={`border-t border-[#eef1ef] ${purchase.expired ? "text-muted" : "text-copy"}`}>
                    <td className="px-3 py-2">{fullDate.format(new Date(purchase.createdAt))}{purchase.source === "test" ? " · test" : purchase.source === "auto" ? " · automatic" : ""}{purchase.purchasedBy && purchase.source !== "auto" ? <span className="text-muted"> · {purchase.purchasedBy}</span> : null}</td>
                    <td className="px-3 py-2 tabular-nums">{credits(purchase.credits)}</td>
                    <td className="px-3 py-2 tabular-nums">{purchase.expired ? "Expired" : credits(purchase.left)}</td>
                    <td className="px-3 py-2 tabular-nums">{purchase.source === "test" ? "—" : aud.format(purchase.priceAud)}</td>
                    <td className="px-3 py-2">{fullDate.format(new Date(purchase.expiresAt))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recent activity */}
      <section className="rounded-xl border border-line p-4">
        <h3 className="m-0 mb-1 text-[13px]! font-semibold! text-ink">Recent AI use</h3>
        <p className="m-0 mb-3 text-[12.5px] text-muted">When, what for, and how many credits. What was asked or written is never kept.</p>
        {data.recent.length ? (
          <ul className="m-0 grid list-none gap-0 p-0">
            {data.recent.slice(0, 12).map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 border-t border-[#eef1ef] py-2 text-[12.5px] first:border-t-0">
                <span className="min-w-0 truncate text-copy">{item.label}{item.who ? <span className="text-muted"> · {item.who}</span> : null}</span>
                <span className="flex shrink-0 items-center gap-3"><span className="text-muted">{timeAgo.format(new Date(item.at))}</span><strong className="w-14 text-right font-semibold tabular-nums text-ink">{precise(item.credits)}</strong></span>
              </li>
            ))}
          </ul>
        ) : <p className="m-0 text-[12.5px] text-muted">Nothing yet this month.</p>}
      </section>
    </div>
  );
}

/** The dashboard card: the meter, days to the reset, the forecast, and a way in to Settings. */
export function AiCreditsWidget() {
  const summary = useQuery({ queryKey: ["ai-usage-summary"], queryFn: aiUsageApi.summary, refetchInterval: poll(120_000), retry: false });
  const data = summary.data;
  const runsOut = data?.forecast?.runsOutOn ? dayMonth.format(new Date(data.forecast.runsOutOn)) : undefined;
  const body = useMemo(() => {
    if (summary.isLoading) return <div className="grid gap-3 px-6 pb-6"><Skeleton className="h-8 w-40" /><Skeleton className="h-2.5 w-full rounded-full" /><div className="grid grid-cols-2 gap-2.5"><Skeleton className="h-14 rounded-xl" /><Skeleton className="h-14 rounded-xl" /></div></div>;
    if (!data) return <p className="m-0 px-6 pb-6 text-[13px] text-muted">{problem(summary.error, "AI credits could not be loaded.")}</p>;
    return (
      <div className="grid gap-3 px-6 pb-6">
        <div className="flex items-end justify-between gap-3">
          <p className="m-0 text-[26px] font-semibold leading-none tracking-[-.04em] text-ink tabular-nums"><CountUp value={credits(data.used)} /> <span className="text-[13px] font-medium tracking-normal text-muted">of {credits(data.plan.credits)}</span></p>
          <StatusBadge status={data.status} />
        </div>
        <Meter percent={data.percent} status={data.status} label="Share of this month's AI credits used" />
        <dl className="m-0 grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-[#f4f7f5] px-3.5 py-2.5"><dt className="text-[11px] text-muted">Resets in</dt><dd className="m-0 mt-0.5 text-[15px] font-semibold text-ink">{data.month.daysLeft} {data.month.daysLeft === 1 ? "day" : "days"}</dd></div>
          <div className="rounded-xl bg-[#f4f7f5] px-3.5 py-2.5"><dt className="text-[11px] text-muted">Likely by month end</dt><dd className="m-0 mt-0.5 text-[15px] font-semibold tabular-nums text-ink">{data.forecast ? credits(data.forecast.projected) : "—"}</dd></div>
        </dl>
        {runsOut ? <p className="m-0 flex items-center gap-1.5 text-[12.5px] font-medium text-[#8a5a0b]"><TriangleAlert className="size-3.5" />Likely to run out around {runsOut}</p>
          : data.topUpsLeft > 0 ? <p className="m-0 flex items-center gap-1.5 text-[12.5px] text-muted"><Zap className="size-3.5 text-brand-600" />Plus {credits(data.topUpsLeft)} bought credits</p> : null}
      </div>
    );
  }, [summary.isLoading, summary.error, data, runsOut]);
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white">
      <header className="flex items-start justify-between gap-3 px-6 pb-3 pt-5">
        <div className="min-w-0"><h2 className="text-base font-semibold tracking-[-.02em]">AI credits</h2><p className="mt-1 text-xs text-muted">This month's AI use across the business</p></div>
        <button onClick={openAiCredits} className="secondary-button min-h-8! shrink-0 px-2.5! py-1! text-xs!">Details<ArrowUpRight className="size-3.5" /></button>
      </header>
      {body}
    </article>
  );
}
