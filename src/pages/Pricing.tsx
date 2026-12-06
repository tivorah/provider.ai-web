import { ArrowUpRight, Check, Gift, HeartHandshake, ShieldCheck, Sparkles, Upload, UsersRound } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { marketingWidth } from "../components/PublicShell";
import { BotFace } from "../features/bots/BotFace";

/**
 * The prices. One place to change them. "Per person supported" means a participant who had at least one shift that
 * month; staff and the phone app are never counted.
 */
export const plans = {
  starter: { name: "Starter", monthly: 0, upTo: 3 },
  growth: { name: "Growth", monthly: 9 },
  scale: { name: "Scale", monthly: 14 },
  /** Two months free when paid for a year. */
  yearlyMonths: 10,
  /** What a typical per-user plan charges, for the comparison in the calculator. */
  perUserElsewhere: 14,
  perUserMinimum: 5,
} as const;

const money = (amount: number, cents = false) => amount.toLocaleString("en-AU", { style: "currency", currency: "AUD", minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
const perMonth = (monthly: number, yearly: boolean) => (yearly ? (monthly * plans.yearlyMonths) / 12 : monthly);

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

const starterGets = ["Roster, and the phone app for your whole team", "Shift notes, incident reports and timesheets", "Invoices from the work you delivered", "A record of every change, and Trash with 30 days to undo", "Sage: 30 questions a month", "Two bots: Rosie fills shifts, Scribe checks notes"];
const growthGets = ["Sage without a monthly cap", "All seven bots, plus three of your own", "Repeating schedules that build the roster for you", "Travel, kilometres and expenses into invoices and pay", "Recruitment, your careers page and applicant emails", "Your email inside the workspace, plus Xero and spreadsheet imports"];
const scaleGets = ["As many bots of your own as you need", "Custom roles: choose what each role can see and do", "Several businesses under one sign-in", "Analytics across the business, readable as tables", "Priority help, same business day", "A setup call, and we bring your records across for you"];

const promises: [typeof ShieldCheck, string, string][] = [
  [UsersRound, "Your team is never a line item", "Add every support worker, coordinator and casual. Staff sign-ins and the phone app are free on every plan."],
  [ShieldCheck, "Safety is in every plan, even free", "Incident reports, NDIS Commission deadlines, shift note review and the record of every change are never kept for a higher plan."],
  [Gift, "Try everything for 30 days", "Start with every Scale feature switched on. No card. If you do nothing, you simply move to Starter."],
  [Upload, "Move in an afternoon", "Bring participants, staff and your price list across from a spreadsheet or Xero, then invite your team."],
];

/**
 * Home page pricing: pay for the people you support, not for each staff login. A calculator shows the price for
 * your size and what a typical per-user plan would charge for the same team.
 */
export function Pricing({ onGetStarted, onContact }: { onGetStarted: () => void; onContact: () => void }) {
  const [yearly, setYearly] = useState(false);
  const [people, setPeople] = useState(24);
  const [staff, setStaff] = useState(30);
  const free = people <= plans.starter.upTo;
  const ours = free ? 0 : people * perMonth(plans.growth.monthly, yearly);
  const theirs = Math.max(staff, plans.perUserMinimum) * plans.perUserElsewhere;
  const saving = Math.max(0, theirs - ours);
  const shownOurs = useGlide(ours), shownTheirs = useGlide(theirs), shownSaving = useGlide(saving * 12);
  const ratio = theirs ? Math.min(1, ours / theirs) : 0;

  const price = (monthly: number) => perMonth(monthly, yearly);
  const cardBase = "relative flex flex-col rounded-[26px] border p-6 sm:p-7";
  return (
    <section id="pricing" aria-labelledby="pricing-heading" className="scroll-mt-20 py-20 sm:py-28">
      <div className={marketingWidth}>
        <div className="mx-auto mb-10 max-w-[900px] text-center">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#dfe4e1] bg-[#f4f6f5] px-3 py-1 text-xs font-semibold text-ink"><HeartHandshake size={13} />Pricing</p>
          <h2 id="pricing-heading" className="m-0 text-[clamp(32px,4.4vw,58px)] font-semibold leading-[1.04] tracking-[-.045em] text-ink">Pay for the people you support. <span className="text-brand-600">Your whole team is free.</span></h2>
          <p className="mx-auto mt-5 max-w-[580px] text-[16px] leading-7 text-muted">Most tools charge for every staff login, so the bill grows every time you hire. We charge for each participant who had a shift that month, and nothing for a quiet one.</p>
        </div>

        {/* Calculator */}
        <div className="price-calc mb-6 grid gap-6 overflow-hidden rounded-[28px] bg-[#ffeedd] p-5 sm:p-8 lg:grid-cols-[1fr_1.1fr] lg:gap-10">
          <div className="grid content-start gap-6">
            <h3 className="m-0 text-[20px] font-semibold tracking-[-.02em] text-ink">What would you pay?</h3>
            <Slider label="Participants with a shift this month" value={people} min={1} max={150} onChange={setPeople} hint="Only people who had at least one shift that month count." />
            <Slider label="Staff, including casuals" value={staff} min={1} max={250} onChange={setStaff} hint="They don't change your price with us. They do on per-user plans." />
          </div>
          <div className="grid content-start gap-3 rounded-[22px] bg-white p-5 shadow-[0_30px_60px_-34px_rgba(124,47,18,.5)] sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="m-0 text-[12px] font-semibold uppercase tracking-[.12em] text-ink">{free ? "Starter" : "Growth"}{yearly && !free ? " · paid yearly" : ""}</p>
                <p className="m-0 mt-1 text-[clamp(40px,5vw,58px)] font-semibold leading-none tracking-[-.045em] tabular-nums text-ink">{free ? "Free" : money(shownOurs)}<span className="ml-1 text-[16px] font-medium tracking-normal text-muted">{free ? "" : "/month"}</span></p>
              </div>
              <span className="shrink-0"><BotFace persona={free ? "blob:orange" : saving > 0 ? "orange:orange" : "blob:violet"} mood={free || saving > 0 ? "happy" : "idle"} size={54} follow={false} /></span>
            </div>
            <p className="m-0 text-[13px] leading-5 text-muted">{free ? `Free for up to ${plans.starter.upTo} participants, with your whole team on the app.` : `${people} participants × ${money(price(plans.growth.monthly), yearly)}. Staff and the phone app cost nothing.`}</p>
            <div className="mt-2 grid gap-2.5" aria-hidden>
              <div className="grid gap-1"><span className="flex justify-between text-[12px] font-medium text-ink"><span>VivaWorkbench</span><span className="tabular-nums">{money(shownOurs)}</span></span><span className="h-3 overflow-hidden rounded-full bg-[#f6ede4]"><span className="block h-full rounded-full bg-brand-500 transition-[width] duration-500 ease-out" style={{ width: `${Math.max(2, ratio * 100)}%` }} /></span></div>
              <div className="grid gap-1"><span className="flex justify-between text-[12px] font-medium text-muted"><span>A typical per-user plan ({money(plans.perUserElsewhere)} a user)</span><span className="tabular-nums">{money(shownTheirs)}</span></span><span className="h-3 overflow-hidden rounded-full bg-[#f1f3f2]"><span className="block h-full w-full rounded-full bg-[#9aa3ad]" /></span></div>
            </div>
            <p className="m-0 mt-1 rounded-xl bg-[#e3f5ec] px-3.5 py-2.5 text-[13.5px] font-medium text-[#0f5f45]" role="status">
              {saving > 0 ? <>About <strong className="font-semibold tabular-nums">{money(shownSaving)}</strong> a year less than paying for {Math.max(staff, plans.perUserMinimum)} staff logins.</> : "With many participants and a small team, a per-user plan can cost less. Ours still includes Sage, the bots and the phone app for everyone."}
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
          <article className={`${cardBase} border-line bg-white`}>
            <h3 className="m-0 text-[20px] font-semibold tracking-[-.02em] text-ink">Starter</h3>
            <p className="m-0 mt-1.5 min-h-[44px] text-[13.5px] leading-[22px] text-muted">For sole traders and new providers finding their feet.</p>
            <p className="m-0 mt-5 text-[44px] font-semibold leading-none tracking-[-.045em] text-ink">Free</p>
            <p className="m-0 mt-2 text-[12.5px] text-muted">For up to {plans.starter.upTo} participants. No card, no time limit.</p>
            <button type="button" onClick={onGetStarted} className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-line bg-white text-[14px] font-semibold text-ink transition-[transform,border-color] hover:-translate-y-0.5 hover:border-[#cfd6d2]">Start free<ArrowUpRight size={16} /></button>
            <ul className="m-0 mt-6 grid list-none gap-2.5 p-0">{starterGets.map((item) => <li key={item} className="flex gap-2.5 text-[13.5px] leading-5 text-copy"><Check size={16} className="mt-0.5 shrink-0 text-[#16815e]" />{item}</li>)}</ul>
          </article>

          <article className={`${cardBase} price-popular border-brand-500 bg-white shadow-[0_34px_70px_-36px_rgba(45,52,65,.6)] lg:-translate-y-3`}>
            <span className="absolute -top-3.5 left-6 inline-flex items-center gap-1.5 rounded-full bg-brand-600 px-3 py-1 text-[11.5px] font-semibold text-[#fff]"><Sparkles size={12} />Best for most providers</span>
            <h3 className="m-0 text-[20px] font-semibold tracking-[-.02em] text-ink">Growth</h3>
            <p className="m-0 mt-1.5 min-h-[44px] text-[13.5px] leading-[22px] text-muted">For growing teams who want the busywork handled.</p>
            <p className="m-0 mt-5 flex items-baseline gap-1.5"><span key={String(yearly)} className="pop-in inline-block text-[44px] font-semibold leading-none tracking-[-.045em] text-ink">{money(price(plans.growth.monthly), yearly)}</span><span className="text-[13px] leading-4 text-muted">per participant<br />a month</span></p>
            <p className="m-0 mt-2 text-[12.5px] text-muted">{yearly ? `Paid yearly. ${money(plans.growth.monthly)} a month if paid monthly.` : "Monthly, cancel any time."} Staff are free.</p>
            <button type="button" onClick={onGetStarted} className="price-cta mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-brand-600 text-[14px] font-semibold text-[#fff] transition-transform hover:-translate-y-0.5">Try 30 days free<ArrowUpRight size={16} /></button>
            <p className="m-0 mb-2.5 mt-6 text-[12px] font-semibold uppercase tracking-[.1em] text-ink">Everything in Starter, plus</p>
            <ul className="m-0 grid list-none gap-2.5 p-0">{growthGets.map((item) => <li key={item} className="flex gap-2.5 text-[13.5px] leading-5 text-copy"><Check size={16} className="mt-0.5 shrink-0 text-brand-600" />{item}</li>)}</ul>
          </article>

          <article className={`${cardBase} border-line bg-white`}>
            <h3 className="m-0 text-[20px] font-semibold tracking-[-.02em] text-ink">Scale</h3>
            <p className="m-0 mt-1.5 min-h-[44px] text-[13.5px] leading-[22px] text-muted">For larger providers, several sites and higher audit load.</p>
            <p className="m-0 mt-5 flex items-baseline gap-1.5"><span key={String(yearly)} className="pop-in inline-block text-[44px] font-semibold leading-none tracking-[-.045em] text-ink">{money(price(plans.scale.monthly), yearly)}</span><span className="text-[13px] leading-4 text-muted">per participant<br />a month</span></p>
            <p className="m-0 mt-2 text-[12.5px] text-muted">{yearly ? `Paid yearly. ${money(plans.scale.monthly)} a month if paid monthly.` : "Monthly, cancel any time."} Staff are free.</p>
            <button type="button" onClick={onGetStarted} className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-pine-900 text-[14px] font-semibold text-[#fff] transition-transform hover:-translate-y-0.5">Try 30 days free<ArrowUpRight size={16} /></button>
            <p className="m-0 mb-2.5 mt-6 text-[12px] font-semibold uppercase tracking-[.1em] text-muted">Everything in Growth, plus</p>
            <ul className="m-0 grid list-none gap-2.5 p-0">{scaleGets.map((item) => <li key={item} className="flex gap-2.5 text-[13.5px] leading-5 text-copy"><Check size={16} className="mt-0.5 shrink-0 text-[#16815e]" />{item}</li>)}</ul>
          </article>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-[22px] border border-line bg-white px-6 py-5">
          <p className="m-0 text-[14px] leading-6 text-copy"><strong className="font-semibold text-ink">Groups and franchises.</strong> Many businesses, your own sign-in rules and a hand with the move. We'll price it with you.</p>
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
        <p className="m-0 mt-6 text-center text-[12px] text-muted">Prices in Australian dollars and include GST.</p>
      </div>
    </section>
  );
}
