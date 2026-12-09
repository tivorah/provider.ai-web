import { ArrowUpRight, Check, Gift, HeartHandshake, ShieldCheck, Sparkles, Upload, UsersRound } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { marketingWidth } from "../components/PublicShell";
import { BotFace } from "../features/bots/BotFace";

/**
 * The prices, in one place. Like most NDIS software, the price is per staff member a month: anyone with a sign-in to
 * the business (support workers, coordinators, office staff, casuals). Participants are unlimited on every plan.
 * Each plan also includes AI credits for every staff member, pooled across the business.
 */
export type PlanKey = "starter" | "growth" | "scale";
export const pricing = {
  plans: {
    starter: { name: "Starter", monthly: 9, credits: 25, blurb: "For small teams who want rostering, notes and invoicing done properly." },
    growth: { name: "Growth", monthly: 15, credits: 100, blurb: "For growing teams who want the busywork handled by bots." },
    scale: { name: "Scale", monthly: 24, credits: 250, blurb: "For larger providers, several sites and a heavier audit load." },
  } satisfies Record<PlanKey, { name: string; monthly: number; credits: number; blurb: string }>,
  /** Every business pays for at least this many staff. */
  minimumStaff: 3,
  /** Two months free when paid for a year. */
  yearlyMonths: 10,
  trialDays: 30,
} as const;
const planKeys: PlanKey[] = ["starter", "growth", "scale"];

const money = (amount: number, cents = false) => amount.toLocaleString("en-AU", { style: "currency", currency: "AUD", minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
const perMonth = (monthly: number, yearly: boolean) => (yearly ? (monthly * pricing.yearlyMonths) / 12 : monthly);
const billable = (staff: number) => Math.max(staff, pricing.minimumStaff);

/** A number that glides to its new value instead of jumping, so moving the slider feels alive. */
function useGlide(target: number) {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(target); from.current = target; return; }
    const start = performance.now(), begin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 420), eased = 1 - Math.pow(1 - progress, 3);
      const value = begin + (target - begin) * eased;
      setShown(value); from.current = value;
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return shown;
}

function Slider({ label, value, min, max, onChange, hint }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void; hint: string }) {
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <label className="grid gap-2.5">
      <span className="flex items-baseline justify-between gap-3"><span className="text-[14px] font-semibold text-ink">{label}</span><span className="text-[22px] font-semibold tabular-nums tracking-[-.02em] text-ink">{value}{value === max ? "+" : ""}</span></span>
      <input type="range" className="price-range" min={min} max={max} value={value} onChange={(event) => onChange(Number(event.target.value))} style={{ "--fill": `${fill}%` } as CSSProperties} aria-valuetext={`${value}${value === max ? " or more" : ""}`} />
      <span className="text-[12px] leading-5 text-muted">{hint}</span>
    </label>
  );
}

const gets: Record<PlanKey, string[]> = {
  starter: ["Unlimited participants", "Roster, and the phone app for every staff member", "Shift notes, incident reports and timesheets", "Invoices and NDIS claim files from the work delivered", "A record of every change, and Trash with 30 days to undo", "Two bots: Rosie fills shifts, Scribe checks notes", `Sage and AI writing help, ${pricing.plans.starter.credits} AI credits per staff member a month`],
  growth: ["All seven bots, plus three of your own", "Repeating schedules that build the roster for you", "Travel, kilometres and expenses into invoices and pay", "Recruitment, your careers page and applicant emails", "Your email inside the workspace, plus Xero and spreadsheet imports", `${pricing.plans.growth.credits} AI credits per staff member a month`],
  scale: ["As many bots of your own as you need", "Custom roles: choose what each role can see and do", "Several businesses under one sign-in", "Analytics across the business, readable as tables", "Priority help, same business day, and a setup call", `${pricing.plans.scale.credits} AI credits per staff member a month`],
};

const promises: [typeof ShieldCheck, string, string][] = [
  [UsersRound, "Participants are never a line item", "Add every person you support, at no extra cost. You pay for the staff who use VivaWorkbench, nothing else."],
  [ShieldCheck, "Safety is in every plan", "Incident reports, NDIS Commission deadlines, shift note review and the record of every change are never kept for a higher plan."],
  [Gift, `Try everything for ${pricing.trialDays} days`, "Start with every Scale feature switched on. No card. Pick a plan when the trial ends; your records stay yours either way."],
  [Upload, "Move in an afternoon", "Bring participants, staff and your price list across from a spreadsheet or Xero, then invite your team."],
];

/**
 * Home page pricing: a price per staff member, three plans, and a calculator that shows what your team would pay on
 * each plan, monthly or yearly.
 */
export function Pricing({ onGetStarted, onContact }: { onGetStarted: () => void; onContact: () => void }) {
  const [yearly, setYearly] = useState(false);
  const [staff, setStaff] = useState(12);
  const [chosen, setChosen] = useState<PlanKey>("growth");
  const seats = billable(staff);
  const plan = pricing.plans[chosen];
  const monthlyTotal = seats * perMonth(plan.monthly, yearly);
  const yearSaving = seats * plan.monthly * (12 - pricing.yearlyMonths);
  const shownTotal = useGlide(monthlyTotal), shownCredits = useGlide(seats * plan.credits);
  const dearest = seats * pricing.plans.scale.monthly;

  const price = (monthly: number) => perMonth(monthly, yearly);
  const cardBase = "relative flex flex-col rounded-[26px] border p-5 sm:p-7";
  return (
    <section id="pricing" aria-labelledby="pricing-heading" className="scroll-mt-20 py-20 sm:py-28">
      <div className={marketingWidth}>
        <div className="mx-auto mb-10 max-w-[900px] text-center">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#dfe4e1] bg-[#f4f6f5] px-3 py-1 text-xs font-semibold text-ink"><HeartHandshake size={13} />Pricing</p>
          <h2 id="pricing-heading" className="m-0 text-[clamp(32px,4.4vw,58px)] font-semibold leading-[1.04] tracking-[-.045em] text-ink">Simple pricing per staff member. <span className="text-brand-600">Unlimited participants.</span></h2>
          <p className="mx-auto mt-5 max-w-[600px] text-[16px] leading-7 text-muted">One price for each person on your team who signs in, with AI credits included for each of them. Add as many participants as you support, on any plan.</p>
        </div>

        {/* Calculator */}
        <div className="price-calc mb-6 grid gap-6 overflow-hidden rounded-[28px] bg-[#ffeedd] p-4 sm:p-8 lg:grid-cols-[1fr_1.1fr] lg:gap-10">
          <div className="grid content-start gap-6">
            <h3 className="m-0 text-[20px] font-semibold tracking-[-.02em] text-ink">What would you pay?</h3>
            <Slider label="Staff, including casuals" value={staff} min={1} max={250} onChange={setStaff} hint={`Everyone with a sign-in: support workers, coordinators and office staff. Minimum ${pricing.minimumStaff}.`} />
            <div className="grid gap-2.5">
              <span className="text-[14px] font-semibold text-ink">Plan</span>
              <div role="radiogroup" aria-label="Plan" className="grid grid-cols-3 gap-1 rounded-2xl bg-white/70 p-1">
                {planKeys.map((key) => (
                  <button key={key} type="button" role="radio" aria-checked={chosen === key} onClick={() => setChosen(key)} className={`min-h-11 rounded-xl border-0 text-[13.5px] font-semibold transition-colors duration-200 ${chosen === key ? "bg-pine-900 text-[#fff]" : "bg-transparent text-copy hover:bg-white"}`}>{pricing.plans[key].name}</button>
                ))}
              </div>
            </div>
          </div>
          <div className="grid content-start gap-3 rounded-[22px] bg-white p-5 shadow-[0_30px_60px_-34px_rgba(124,47,18,.5)] sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="m-0 text-[12px] font-semibold uppercase tracking-[.12em] text-ink">{plan.name}{yearly ? " · paid yearly" : ""}</p>
                <p className="m-0 mt-1 text-[clamp(40px,5vw,58px)] font-semibold leading-none tracking-[-.045em] tabular-nums text-ink">{money(shownTotal)}<span className="ml-1 text-[16px] font-medium tracking-normal text-muted">/month</span></p>
              </div>
              <span className="shrink-0"><BotFace persona={chosen === "scale" ? "blob:violet" : "orange:orange"} mood="happy" size={54} follow={false} /></span>
            </div>
            <p className="m-0 text-[13px] leading-5 text-muted">{seats} staff × {money(price(plan.monthly), yearly)}{staff < pricing.minimumStaff ? ` (minimum ${pricing.minimumStaff})` : ""}. {yearly ? `${money(monthlyTotal * 12)} billed once a year.` : "Billed monthly, cancel any time."}</p>
            <div className="mt-2 grid gap-2.5" aria-hidden>
              {planKeys.map((key) => {
                const total = seats * price(pricing.plans[key].monthly);
                return <button key={key} type="button" tabIndex={-1} onClick={() => setChosen(key)} className="grid gap-1 border-0 bg-transparent p-0 text-left">
                  <span className={`flex justify-between text-[12px] font-medium ${key === chosen ? "text-ink" : "text-muted"}`}><span>{pricing.plans[key].name}</span><span className="tabular-nums">{money(total)}</span></span>
                  <span className={`h-3 overflow-hidden rounded-full ${key === chosen ? "bg-[#f6ede4]" : "bg-[#f1f3f2]"}`}><span className={`block h-full rounded-full transition-[width] duration-500 ease-out ${key === chosen ? "bg-brand-500" : "bg-[#c4cad1]"}`} style={{ width: `${Math.max(2, (total / (dearest * (yearly ? pricing.yearlyMonths / 12 : 1))) * 100)}%` }} /></span>
                </button>;
              })}
            </div>
            <p className="m-0 mt-1 rounded-xl bg-[#e3f5ec] px-3.5 py-2.5 text-[13.5px] font-medium text-[#0f5f45]" role="status">
              Includes <strong className="font-semibold tabular-nums">{Math.round(shownCredits).toLocaleString("en-AU")}</strong> AI credits a month and unlimited participants.{yearly ? <> You save <strong className="font-semibold tabular-nums">{money(yearSaving)}</strong> a year.</> : null}
            </p>
          </div>
        </div>

        {/* Billing period */}
        <div className="mb-6 flex justify-center">
          <div role="radiogroup" aria-label="How often to pay" className="relative inline-grid grid-cols-2 rounded-full border border-line bg-white p-1 text-[13.5px] font-semibold">
            <span aria-hidden className="absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-pine-900 transition-transform duration-300 ease-out" style={{ transform: yearly ? "translateX(100%)" : "none" }} />
            {([[false, "Monthly"], [true, "Yearly · 2 months free"]] as const).map(([value, label]) => (
              <button key={label} type="button" role="radio" aria-checked={yearly === value} onClick={() => setYearly(value)} className={`relative z-[1] min-h-10 whitespace-nowrap rounded-full border-0 bg-transparent px-4 transition-colors duration-300 ${yearly === value ? "text-[#fff]" : "text-copy"}`}>{label}</button>
            ))}
          </div>
        </div>

        {/* Plans */}
        <div className="grid gap-4 lg:grid-cols-3">
          {planKeys.map((key, index) => {
            const item = pricing.plans[key];
            const popular = key === "growth";
            return <article key={key} className={`${cardBase} bg-white ${popular ? "price-popular border-brand-500 shadow-[0_34px_70px_-36px_rgba(45,52,65,.6)] lg:-translate-y-3" : "border-line"}`}>
              {popular ? <span className="absolute -top-3.5 left-6 inline-flex items-center gap-1.5 rounded-full bg-brand-600 px-3 py-1 text-[11.5px] font-semibold text-[#fff]"><Sparkles size={12} />Best for most providers</span> : null}
              <h3 className="m-0 text-[20px] font-semibold tracking-[-.02em] text-ink">{item.name}</h3>
              <p className="m-0 mt-1.5 min-h-[44px] text-[13.5px] leading-[22px] text-muted">{item.blurb}</p>
              <p className="m-0 mt-5 flex items-baseline gap-1.5"><span key={String(yearly)} className="pop-in inline-block text-[44px] font-semibold leading-none tracking-[-.045em] text-ink">{money(price(item.monthly), yearly)}</span><span className="text-[13px] leading-4 text-muted">per staff member<br />a month</span></p>
              <p className="m-0 mt-2 text-[12.5px] text-muted">{yearly ? `Paid yearly. ${money(item.monthly)} a month if paid monthly.` : "Monthly, cancel any time."} Minimum {pricing.minimumStaff} staff.</p>
              <button type="button" onClick={onGetStarted} className={`mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-full text-[14px] font-semibold transition-[transform,border-color] hover:-translate-y-0.5 ${popular ? "price-cta bg-brand-600 text-[#fff]" : key === "scale" ? "bg-pine-900 text-[#fff]" : "border border-line bg-white text-ink hover:border-[#cfd6d2]"}`}>Try {pricing.trialDays} days free<ArrowUpRight size={16} /></button>
              {index > 0 ? <p className={`m-0 mb-2.5 mt-6 text-[12px] font-semibold uppercase tracking-[.1em] ${popular ? "text-ink" : "text-muted"}`}>Everything in {pricing.plans[planKeys[index - 1]!].name}, plus</p> : <div className="mt-6" />}
              <ul className="m-0 grid list-none gap-2.5 p-0">{gets[key].map((line) => <li key={line} className="flex gap-2.5 text-[13.5px] leading-5 text-copy"><Check size={16} className={`mt-0.5 shrink-0 ${popular ? "text-brand-600" : "text-[#16815e]"}`} />{line}</li>)}</ul>
            </article>;
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-[22px] border border-line bg-white px-5 py-5 sm:px-6">
          <p className="m-0 text-[14px] leading-6 text-copy"><strong className="font-semibold text-ink">Over 100 staff, groups and franchises.</strong> Volume pricing, many businesses, your own sign-in rules and a hand with the move. We'll price it with you.</p>
          <button type="button" onClick={onContact} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-white px-5 text-[13.5px] font-semibold text-ink transition-colors hover:border-[#cfd6d2]">Talk to us<ArrowUpRight size={15} /></button>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {promises.map(([Icon, title, copy]) => (
            <div key={title} className="rounded-[20px] bg-canvas p-5">
              <span className="grid size-10 place-items-center rounded-xl bg-white text-ink shadow-[0_8px_20px_-12px_rgba(31,33,36,.4)]"><Icon size={18} /></span>
              <h3 className="m-0 mb-1.5 mt-4 text-[15.5px] font-semibold tracking-[-.01em] text-ink">{title}</h3>
              <p className="m-0 text-[13px] leading-[21px] text-muted">{copy}</p>
            </div>
          ))}
        </div>
        <p className="m-0 mt-6 text-center text-[12px] text-muted">Prices in Australian dollars and include GST. Extra AI credits can be bought any time.</p>
      </div>
    </section>
  );
}
