import { ArrowRight, ArrowUpRight, CalendarDays, Check, ClipboardCheck, HeartHandshake, Home, Landmark, Route, Smartphone, Stethoscope, UserCog, UsersRound, Wallet, type LucideIcon } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { PublicShell, marketingWidth, type PublicDestination } from "../components/PublicShell";
import { Reveal } from "./ProviderHome";

const wrap = marketingWidth;
const rise = (index: number) => ({ "--i": index } as CSSProperties);
const at = (seconds: number) => ({ "--d": `${seconds}s` } as CSSProperties);
const heading = "m-0 text-[clamp(30px,4vw,52px)] font-semibold leading-[1.06] tracking-[-.045em] text-ink";
const eyebrow = "mb-4 text-[13px] font-semibold uppercase tracking-[.14em] text-ink";

const services: { icon: LucideIcon; title: string; need: string; how: string }[] = [
  { icon: Home, title: "In-home and daily living support", need: "Many short visits, the same participants each week, and workers who need to know the routine before they walk in.", how: "The roster shows each visit with its participant, worker and status. Workers see their shifts, directions and the participant’s notes on their phone." },
  { icon: Route, title: "Community participation", need: "Outings that change with the weather and the person’s mood, and goals you need to show progress against.", how: "Shift notes capture wellbeing and progress towards goals at the end of each outing, and a supervisor reviews them into the record." },
  { icon: HeartHandshake, title: "Supported independent living", need: "Round-the-clock rosters, sleepovers, handovers between workers and a house full of records.", how: "Day, week and fortnight views make gaps obvious. Open shifts can be offered to a worker, who accepts in their own account." },
  { icon: Landmark, title: "Support coordination", need: "A caseload of plans with different dates, budgets and ways they are managed.", how: "Each participant record holds the plan’s dates, budget and how it is managed, with agreements, contacts, documents and case notes beside it." },
  { icon: Stethoscope, title: "Allied health and therapy", need: "Appointments across many homes, and reports that have to be found again months later.", how: "Sessions are rostered like any other shift, and reports are filed against the participant they belong to." },
];

const roles: { icon: LucideIcon; role: string; line: string; points: string[] }[] = [
  { icon: UserCog, role: "Owner or director", line: "See the whole business without chasing people for updates.", points: ["Today’s shifts, the week ahead and how much of the roster is covered", "What needs attention, most urgent first", "Every business you own under one sign-in"] },
  { icon: CalendarDays, role: "Roster coordinator", line: "Fill the week and deal with change as it happens.", points: ["Drag, stretch and reassign shifts on the board", "Offer an open shift to a worker and have it assigned when they accept", "Ask Sage who is free and suitable"] },
  { icon: Smartphone, role: "Support worker", line: "Know where to be and record what happened.", points: ["Their own shifts and directions, on their phone", "Clock in and out", "Notes typed or spoken, with wellbeing and goals"] },
  { icon: ClipboardCheck, role: "Team leader or quality lead", line: "Know that what was recorded is good enough to rely on.", points: ["Review shift notes, approve them or send them back with a comment", "See incidents flagged by workers", "An audit trail of who did what"] },
  { icon: Wallet, role: "Finance and administration", line: "See the money beside the work that earned it.", points: ["Invoices and what is still unpaid", "Pay periods waiting for review", "A connection to Xero"] },
  { icon: UsersRound, role: "People and recruitment", line: "Bring good workers in and get them started.", points: ["Job ads on your careers page and the shared job board", "A pipeline from application to offer", "Turn a hired candidate into a team member"] },
];

const day: [string, string, string][] = [
  ["7:30 am", "Coordinator", "Opens Home. Two shifts tonight have no worker, and one credential is flagged."],
  ["7:40 am", "Coordinator", "Asks Sage who is free. Offers the first shift to Ava with one tap."],
  ["7:52 am", "Support worker", "Ava accepts on her phone. The shift is hers and the roster updates."],
  ["9:00 am", "Support worker", "Liam clocks in at Mia’s home and reads last week’s note before he starts."],
  ["12:05 pm", "Support worker", "Clocks out and speaks his shift note. It appears as text, ready to check."],
  ["3:30 pm", "Team leader", "Reviews the day’s notes. Approves nine, returns one that needs more detail."],
  ["5:00 pm", "Owner", "Checks the week ahead and what is still unpaid before going home."],
];

const handled: [string, string][] = [
  ["Plans", "Start and end dates, total budget and how the plan is managed, with earlier plans kept."],
  ["Service agreements", "From draft to sent to signed, filed against the participant."],
  ["Shift notes", "Wellbeing, progress towards goals and an incident flag, reviewed by a supervisor."],
  ["Workers’ access", "Support workers see their own shifts and notes, not the whole roster or finance."],
  ["Rostered hours", "Sage keeps a worker’s week at or under 38 hours when it suggests who should take a shift."],
  ["Records of change", "Important actions are written to an audit trail with the person and the time."],
];
const edges = ["It does not lodge claims with the NDIA for you. Claim work is reviewed here and lodged where you do today.", "It does not interpret awards or calculate pay. Your payroll system keeps doing that.", "It is not your accounting ledger. It connects to Xero, which stays the system of record."];

/** For NDIS providers: who the product is for, by the service they deliver and the job each person does. */
export function NdisPage({ onNavigate, onGetStarted, onSignIn }: { onNavigate: (page: PublicDestination) => void; onGetStarted: () => void; onSignIn: () => void }) {
  const [role, setRole] = useState(0);
  const [run, setRun] = useState(0);
  useEffect(() => { if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return; const timer = window.setInterval(() => setRun((current) => current + 1), 12_000); return () => window.clearInterval(timer); }, []);
  const person = roles[role];
  return (
    <PublicShell page="ndis" onNavigate={onNavigate} onGetStarted={onGetStarted} onSignIn={onSignIn}>
      <section className="hero-v3 relative isolate overflow-hidden">
        <div aria-hidden className="hero-wash hero-dark hero-dark--full"><span className="hero-ring hero-ring--a" /><span className="hero-ring hero-ring--b" /><span className="hero-ring hero-ring--c" /></div>
        <div className={`${wrap} grid items-center gap-12 pb-16 pt-14 lg:grid-cols-[1.05fr_.95fr] lg:pb-24 lg:pt-20`}>
          <div>
            <p className="hero-pill m-0 inline-flex min-h-9 items-center rounded-full border border-[#fff]/15 bg-[#fff]/[.07] px-3.5 text-[13px] font-medium text-[#fff]/90">For NDIS providers</p>
            <h1 className="mt-6 text-[clamp(36px,4.8vw,70px)]! font-semibold! leading-[1.03]! tracking-[-.055em]! [color:#fff]!">
              {["Built", "around", "how", "providers"].flatMap((word, order) => [<span key={word} className="word-rise" style={rise(order)}>{word}</span>, " "])}
              <span className="mt-[.1em] block"><span className="hero-slab word-rise" style={rise(4)}>actually work.</span></span>
            </h1>
            <p className="hero-fade m-0 mt-8 max-w-[540px] text-[18px] leading-8 text-[#fff]/80" style={rise(6)}>Whether you deliver in-home support, community participation, supported independent living, support coordination or therapy, the work has the same shape: a person, a plan, a roster, a record and an invoice. VivaWorkbench keeps those five together.</p>
            <div className="hero-fade mt-9 flex flex-wrap items-center gap-3" style={rise(8)}>
              <button onClick={onGetStarted} className="hero-cta inline-flex min-h-14 items-center gap-3 rounded-full bg-brand-600 px-8 text-[17px] font-semibold text-[#fff] transition-transform duration-200 hover:-translate-y-0.5 active:scale-[.98]">Explore the platform <ArrowUpRight size={19} /></button>
              <button onClick={() => document.getElementById("your-service")?.scrollIntoView({ behavior: "smooth" })} className="inline-flex min-h-14 items-center rounded-full border border-[#fff]/25 px-7 text-[17px] font-medium text-[#fff] transition-colors hover:bg-[#fff]/10">Find your service</button>
            </div>
          </div>
          <div aria-hidden className="hero-stage-rise on-light overflow-hidden rounded-[22px] border border-[#fff]/40 bg-white text-left shadow-[0_50px_90px_-40px_rgba(10,12,16,.75)]">
            <div className="border-b border-line px-5 py-4"><strong className="block text-[14.5px] font-semibold text-ink">A day with VivaWorkbench</strong><span className="text-[12px] text-muted">One provider, from first coffee to close</span></div>
            <ol key={run} className="m-0 grid list-none gap-0 p-4">{day.map(([time, who, what], row) => (
              <li key={time} className="sc-in grid grid-cols-[64px_18px_1fr] gap-x-2.5 pb-3.5 last:pb-0" style={at(0.25 + row * 0.75)}>
                <span className="pt-0.5 text-right text-[11.5px] font-semibold tabular-nums text-muted">{time}</span>
                <span className="relative grid justify-items-center"><span className="z-[1] mt-1 size-2.5 rounded-full bg-brand-600" />{row < day.length - 1 && <span className="absolute bottom-[-14px] top-3 w-px bg-line" />}</span>
                <span className="leading-5"><strong className="block text-[11.5px] font-semibold uppercase tracking-[.06em] text-ink">{who}</strong><span className="text-[13px] text-ink">{what}</span></span>
              </li>
            ))}</ol>
          </div>
        </div>
      </section>

      <section id="your-service" className={`${wrap} scroll-mt-24 py-20 sm:py-28`}>
        <Reveal className="mb-12 max-w-[760px]"><p className={eyebrow}>By the service you deliver</p><h2 className={heading}>Different supports. The same need to keep it together.</h2></Reveal>
        <div className="grid gap-4">{services.map(({ icon: Icon, title, need, how }, order) => (
          <Reveal key={title} delay={order * 60}><article className="feature-card grid gap-5 rounded-[24px] border border-line bg-white p-7 md:grid-cols-[minmax(0,.9fr)_minmax(0,1fr)_minmax(0,1.15fr)] md:items-start md:gap-8">
            <div className="flex items-center gap-3.5"><span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-pine-900 text-[#fff]"><Icon size={22} strokeWidth={1.6} /></span><h3 className="m-0 text-[20px] font-semibold leading-tight tracking-[-.03em] text-ink">{title}</h3></div>
            <p className="m-0 text-[15px] leading-7 text-muted"><strong className="mb-1 block text-[12px] font-semibold uppercase tracking-[.1em] text-muted">What makes it hard</strong>{need}</p>
            <p className="m-0 text-[15px] leading-7 text-ink"><strong className="mb-1 block text-[12px] font-semibold uppercase tracking-[.1em] text-ink">How VivaWorkbench helps</strong>{how}</p>
          </article></Reveal>
        ))}</div>
      </section>

      <section className="bg-white py-20 sm:py-28"><div className={wrap}>
        <Reveal className="mb-10 max-w-[760px]"><p className={eyebrow}>By the job you do</p><h2 className={heading}>Everyone sees the part that is theirs.</h2></Reveal>
        <Reveal>
          <div role="tablist" aria-label="Roles" className="-mx-6 flex gap-2 overflow-x-auto px-6 pb-2 sm:mx-0 sm:flex-wrap sm:px-0">{roles.map(({ role: name, icon: Icon }, tab) => <button key={name} role="tab" aria-selected={tab === role} onClick={() => setRole(tab)} className={`inline-flex min-h-12 shrink-0 items-center gap-2.5 rounded-full border px-5 text-[15px] font-medium transition-colors ${tab === role ? "border-pine-900 bg-pine-900 text-[#fff]" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}><Icon size={17} />{name}</button>)}</div>
          <div key={person.role} className="step-in mt-5 grid gap-8 rounded-[28px] border border-line bg-canvas p-7 sm:p-10 lg:grid-cols-[.9fr_1.1fr]">
            <div><span className="grid size-14 place-items-center rounded-2xl bg-brand-600 text-[#fff]"><person.icon size={26} strokeWidth={1.6} /></span><h3 className="m-0 mt-5 text-[clamp(24px,2.6vw,34px)] font-semibold leading-tight tracking-[-.035em] text-ink">{person.role}</h3><p className="m-0 mt-3 text-[17px] leading-7 text-copy">{person.line}</p></div>
            <ul className="stagger m-0 grid content-center gap-3 p-0">{person.points.map((point) => <li key={point} className="grid grid-cols-[auto_1fr] items-start gap-3 rounded-2xl border border-line bg-white p-4 text-[15.5px] leading-6 text-ink"><span className="mt-0.5 grid size-6 place-items-center rounded-full bg-[#e3f5ec] text-[#16815e]"><Check size={14} /></span>{point}</li>)}</ul>
          </div>
        </Reveal>
      </div></section>

      <section className={`${wrap} grid gap-12 py-20 sm:py-28 lg:grid-cols-[.8fr_1.2fr]`}>
        <Reveal><p className={eyebrow}>The NDIS details</p><h2 className={heading}>The specifics of the scheme, where your team needs them.</h2><p className="m-0 mt-5 max-w-[420px] text-[17px] leading-8 text-muted">Generic rostering or CRM software does not know what a plan is. VivaWorkbench was built with the scheme’s vocabulary from the start.</p></Reveal>
        <div className="grid gap-3 sm:grid-cols-2">{handled.map(([title, copy], order) => <Reveal key={title} delay={(order % 2) * 80}><article className="h-full rounded-[20px] border border-line bg-white p-5"><h3 className="m-0 text-[16.5px] font-semibold tracking-[-.02em] text-ink">{title}</h3><p className="m-0 mt-1.5 text-[14.5px] leading-6 text-muted">{copy}</p></article></Reveal>)}</div>
      </section>

      <section className="sage-dark text-[#fff]"><div className={`${wrap} grid gap-10 py-16 sm:py-24 lg:grid-cols-[.8fr_1.2fr]`}>
        <Reveal><p className="mb-4 text-[13px] font-semibold uppercase tracking-[.14em] text-brand-400">Clear about the edges</p><h2 className="m-0 text-[clamp(28px,3.6vw,46px)]! font-semibold! leading-[1.08]! tracking-[-.045em]! [color:#fff]!">What VivaWorkbench does not do.</h2><p className="m-0 mt-5 max-w-[420px] text-[16.5px] leading-8 text-[#fff]/75">You should know this before you start, not after.</p></Reveal>
        <ul className="m-0 grid list-none gap-3 p-0">{edges.map((line, order) => <Reveal key={line} delay={order * 80}><li className="rounded-[20px] border border-[#fff]/10 bg-[#fff]/[.04] p-5 text-[16px] leading-7 text-[#fff]/85">{line}</li></Reveal>)}</ul>
      </div></section>

      <section className="px-3 py-6 sm:px-5"><Reveal><div className="home-cta relative isolate overflow-hidden rounded-[32px] px-6 py-16 text-center sm:py-24">
        <h2 className="m-0 mx-auto max-w-[18ch] text-[clamp(32px,4.6vw,60px)]! font-semibold! leading-[1.04]! tracking-[-.045em]! [color:#fff]!">See how it fits the supports you deliver.</h2>
        <div className="mt-9 flex flex-wrap justify-center gap-3"><button onClick={onGetStarted} className="inline-flex min-h-14 items-center gap-3 rounded-full bg-white px-8 text-[17px] font-semibold text-brand-700 transition-transform duration-200 hover:-translate-y-0.5">Explore the platform <ArrowRight size={18} /></button><button onClick={() => onNavigate("ai")} className="inline-flex min-h-14 items-center rounded-full border border-[#fff]/40 px-7 text-[17px] font-medium text-[#fff] transition-colors hover:bg-[#fff]/10">Tour the product</button></div>
      </div></Reveal></section>
    </PublicShell>
  );
}
