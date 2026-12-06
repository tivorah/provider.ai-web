import { ArrowRight, ArrowUpRight, BriefcaseBusiness, CalendarDays, Check, ClipboardCheck, FileSpreadsheet, FolderOpen, KeyRound, Receipt, Repeat2, ShieldAlert, UserRoundPlus, UsersRound, Wallet, type LucideIcon } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { PublicShell, marketingWidth, type PublicDestination } from "../components/PublicShell";
import { Reveal } from "./ProviderHome";

const wrap = marketingWidth;
const rise = (index: number) => ({ "--i": index } as CSSProperties);
const heading = "m-0 text-[clamp(30px,4vw,52px)] font-semibold leading-[1.06] tracking-[-.045em] text-ink";
const eyebrow = "mb-4 text-[13px] font-semibold uppercase tracking-[.14em] text-ink";

/** The separate tools a provider typically ends up with, where each sits when scattered, and where it lands in one workspace. */
const stack: { name: string; icon: LucideIcon; apart: [number, number, number]; together: [number, number] }[] = [
  { name: "Rostering app", icon: CalendarDays, apart: [2, 4, -7], together: [5, 24] },
  { name: "Spreadsheets", icon: FileSpreadsheet, apart: [56, 0, 6], together: [52, 24] },
  { name: "Participant records", icon: UsersRound, apart: [30, 22, 3], together: [5, 41] },
  { name: "HR and onboarding", icon: UserRoundPlus, apart: [62, 28, -5], together: [52, 41] },
  { name: "Invoicing and claims", icon: Receipt, apart: [0, 44, 5], together: [5, 58] },
  { name: "Compliance tracker", icon: ClipboardCheck, apart: [36, 54, -4], together: [52, 58] },
  { name: "Shared drive", icon: FolderOpen, apart: [60, 66, 8], together: [5, 75] },
  { name: "Job ads and applicants", icon: BriefcaseBusiness, apart: [8, 76, -6], together: [52, 75] },
];

/** The same eight jobs shown two ways: spread across separate tools, then gathered into one workspace. */
function StackVisual() {
  const [together, setTogether] = useState(false);
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!auto || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setTogether((current) => !current), 4200);
    return () => window.clearInterval(timer);
  }, [auto]);
  const choose = (value: boolean) => { setAuto(false); setTogether(value); };
  return (
    <div className="hero-stage-rise">
      <div className="mb-4 flex justify-center lg:justify-end"><div role="group" aria-label="Compare" className="inline-flex rounded-full border border-[#fff]/15 bg-[#fff]/[.07] p-1 text-[13px] font-medium">{([["Today", false], ["With VivaWorkbench", true]] as const).map(([label, value]) => <button key={label} aria-pressed={together === value} onClick={() => choose(value)} className={`min-h-9 rounded-full px-4 transition-colors ${together === value ? "bg-brand-600 text-[#fff]" : "text-[#fff]/70 hover:text-[#fff]"}`}>{label}</button>)}</div></div>
      <div aria-hidden className="relative mx-auto h-[430px] w-full max-w-[520px]">
        <div className={`on-light absolute inset-x-0 bottom-0 top-[6%] rounded-[24px] border bg-white transition-all duration-700 ${together ? "border-[#fff]/60 opacity-100 shadow-[0_40px_80px_-40px_rgba(10,12,16,.8)]" : "scale-95 border-transparent opacity-0"}`}>
          <div className="flex items-center gap-2.5 border-b border-line px-5 py-3.5"><img src="/brand/vivaworkbench-mark-black-256.png" alt="" className="size-6" /><strong className="text-[14px] font-semibold text-ink">VivaWorkbench</strong><span className="ml-auto rounded-full bg-[#e3f5ec] px-2.5 py-1 text-[11px] font-semibold text-[#16815e]">One workspace · one login</span></div>
        </div>
        {stack.map(({ name, icon: Icon, apart, together: home }, order) => (
          <div key={name} className={`on-light absolute flex w-[43%] items-center gap-2.5 rounded-xl border bg-white px-3 py-2.5 transition-all duration-[900ms] ease-[cubic-bezier(.16,1,.3,1)] ${together ? "border-line shadow-none" : "border-white shadow-[0_18px_36px_-18px_rgba(10,12,16,.7)]"}`}
            style={{ left: `${together ? home[0] : apart[0]}%`, top: `${together ? home[1] : apart[1]}%`, transform: `rotate(${together ? 0 : apart[2]}deg)`, transitionDelay: `${order * 45}ms` }}>
            <span className={`grid size-8 shrink-0 place-items-center rounded-lg transition-colors duration-500 ${together ? "bg-[#f4f6f5] text-ink" : "bg-[#f1f5f3] text-muted"}`}><Icon size={16} /></span>
            <span className="min-w-0 flex-1 leading-4"><strong className="block truncate text-[12.5px] font-semibold text-ink">{name}</strong><span className="block truncate text-[10.5px] text-muted">{together ? "In your workspace" : "Own login · own bill"}</span></span>
            {together ? <Check size={15} className="shrink-0 text-[#16815e]" /> : <KeyRound size={13} className="shrink-0 text-[#b36b00]" />}
          </div>
        ))}
      </div>
    </div>
  );
}

const costs: { icon: LucideIcon; title: string; copy: string }[] = [
  { icon: Wallet, title: "The bills stack up", copy: "Every tool is its own subscription, and many charge per person. Each time you hire, you pay more on all of them at once. The software bill grows faster than the business does." },
  { icon: Repeat2, title: "The same detail, typed again", copy: "A shift is entered in the roster. Then again on a timesheet. Then again on an invoice. Then again for payroll. Each copy is time you are not spending on your service, and a chance for two versions to disagree." },
  { icon: ShieldAlert, title: "Things fall between the gaps", copy: "A screening check that expires in a spreadsheet nobody opened. A change of plan that lived in a chat thread. A signed agreement sitting in one person’s inbox. No single tool is wrong, but nothing connects them." },
];

/** Tool types a visitor can tick to count their own stack. `covered` says whether VivaWorkbench does that job. */
const tools: { name: string; covered: boolean }[] = [
  { name: "Rostering and scheduling", covered: true }, { name: "Participant records", covered: true },
  { name: "HR, onboarding and credentials", covered: true }, { name: "Recruitment and job ads", covered: true },
  { name: "Invoicing and claims", covered: true }, { name: "Incidents and compliance", covered: true },
  { name: "Document storage", covered: true }, { name: "Spreadsheets that fill the gaps", covered: true },
  { name: "Accounting software", covered: false }, { name: "Payroll software", covered: false },
];

function CountYourStack() {
  const [chosen, setChosen] = useState<string[]>(["Rostering and scheduling", "Participant records", "Invoicing and claims", "Spreadsheets that fill the gaps", "Accounting software"]);
  const toggle = (name: string) => setChosen((current) => (current.includes(name) ? current.filter((item) => item !== name) : [...current, name]));
  const count = chosen.length;
  const covered = tools.filter((tool) => tool.covered && chosen.includes(tool.name)).length;
  const kept = count - covered;
  return (
    <div className="grid overflow-hidden rounded-[28px] border border-line bg-white lg:grid-cols-[1.1fr_.9fr]">
      <div className="p-7 sm:p-10">
        <h3 className="m-0 text-[22px] font-semibold tracking-[-.03em] text-ink">Which of these do you use today?</h3>
        <p className="m-0 mt-2 text-[15px] text-muted">Tick everything your team opens in a normal week.</p>
        <div className="mt-6 grid gap-2.5 sm:grid-cols-2">{tools.map((tool) => { const on = chosen.includes(tool.name); return (
          <button key={tool.name} role="checkbox" aria-checked={on} onClick={() => toggle(tool.name)} className={`flex min-h-12 items-center gap-3 rounded-xl border px-3.5 text-left text-[14px] font-medium transition-colors ${on ? "border-[#cfd6d2] bg-[#f4f6f5] text-ink" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>
            <span className={`grid size-5 shrink-0 place-items-center rounded-md border transition-colors ${on ? "border-brand-600 bg-brand-600 text-[#fff]" : "border-[#c9d1cd] bg-white"}`}>{on && <Check size={13} />}</span>{tool.name}
          </button>
        ); })}</div>
      </div>
      <div className="sage-dark grid content-center gap-6 p-7 text-[#fff] sm:p-10" aria-live="polite">
        <div><span className="block text-[13px] font-semibold uppercase tracking-[.14em] text-brand-400">Your stack</span><strong key={count} className="pop-in mt-2 block text-[clamp(56px,7vw,88px)] font-semibold leading-none tracking-[-.05em] [color:#fff]">{count}</strong><span className="mt-1 block text-[17px] text-[#fff]/80">separate {count === 1 ? "tool" : "tools"} to run one business</span></div>
        {count > 0 && <ul className="m-0 grid list-none gap-2 p-0 text-[15px] text-[#fff]/80">{[`${count} ${count === 1 ? "login" : "logins"} for every new team member to learn`, `${count} ${count === 1 ? "bill" : "bills"} to pay and keep track of`, `${count} ${count === 1 ? "place" : "places"} the same detail has to match`].map((line) => <li key={line} className="flex items-start gap-2.5"><span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-400" />{line}</li>)}</ul>}
        <p className="m-0 rounded-2xl bg-[#fff]/[.07] p-4 text-[15px] leading-7 text-[#fff]/90">{covered > 0 ? <>VivaWorkbench brings <strong className="font-semibold [color:#fff]">{covered} of these</strong> into one workspace.{kept > 0 && " Your accounting and payroll systems stay, and VivaWorkbench works alongside them."}</> : count > 0 ? "Your accounting and payroll systems stay, and VivaWorkbench works alongside them." : "Tick the tools you use to see your stack."}</p>
      </div>
    </div>
  );
}

const beliefs: [string, string][] = [
  ["Built for small and medium providers", "Not enterprise software with features switched off. The roster, the participant record and the invoice were designed for a team of five as much as a team of two hundred."],
  ["One record, used everywhere", "A shift is created once. The timesheet, the note, the invoice and the report all come from that same record, so they cannot drift apart."],
  ["People decide, software helps", "Sage, the built-in AI assistant, can look things up and prepare routine work. A person approves every change. Judgment about someone’s care stays with your team."],
  ["Honest about what we don’t replace", "Your accounting system and certified payroll keep doing what they do well. VivaWorkbench connects to them instead of pretending to be them."],
];

/** Our story: why VivaWorkbench exists, told through the cost of running a provider across many separate tools. */
export function StoryPage({ onNavigate, onGetStarted, onSignIn }: { onNavigate: (page: PublicDestination) => void; onGetStarted: () => void; onSignIn: () => void }) {
  return (
    <PublicShell page="about" onNavigate={onNavigate} onGetStarted={onGetStarted} onSignIn={onSignIn}>
      <section className="hero-v3 relative isolate overflow-hidden">
        <div aria-hidden className="hero-wash hero-dark hero-dark--full"><span className="hero-ring hero-ring--a" /><span className="hero-ring hero-ring--b" /><span className="hero-ring hero-ring--c" /></div>
        <div className={`${wrap} grid items-center gap-12 pb-16 pt-14 lg:grid-cols-[1.05fr_.95fr] lg:pb-24 lg:pt-20`}>
          <div>
            <p className="hero-pill m-0 inline-flex min-h-9 items-center rounded-full border border-[#fff]/15 bg-[#fff]/[.07] px-3.5 text-[13px] font-medium text-[#fff]/90">Our story</p>
            <h1 className="mt-6 text-[clamp(36px,4.5vw,66px)]! font-semibold! leading-[1.04]! tracking-[-.055em]! [color:#fff]!">
              {["You", "started", "a", "provider", "to", "support", "people."].flatMap((word, order) => [<span key={word} className="word-rise" style={rise(order)}>{word}</span>, " "])}
              <span className="mt-[.1em] block">{["Not", "to"].map((word, order) => <span key={word} className="word-rise" style={rise(order + 7)}>{word}&nbsp;</span>)}<span className="hero-slab word-rise" style={rise(9)}>manage software.</span></span>
            </h1>
            <p className="hero-fade m-0 mt-8 max-w-[540px] text-[18px] leading-8 text-[#fff]/80" style={rise(11)}>Small and medium disability providers end up running one business across a roster app, a spreadsheet, a records system, a shared drive and a group chat, and paying for every one of them. We are building VivaWorkbench so that work lives in one place.</p>
            <div className="hero-fade mt-9 flex flex-wrap items-center gap-3" style={rise(13)}>
              <button onClick={onGetStarted} className="hero-cta inline-flex min-h-14 items-center gap-3 rounded-full bg-brand-600 px-8 text-[17px] font-semibold text-[#fff] transition-transform duration-200 hover:-translate-y-0.5 active:scale-[.98]">Explore the platform <ArrowUpRight size={19} /></button>
              <button onClick={() => document.getElementById("count-your-stack")?.scrollIntoView({ behavior: "smooth" })} className="inline-flex min-h-14 items-center rounded-full border border-[#fff]/25 px-7 text-[17px] font-medium text-[#fff] transition-colors hover:bg-[#fff]/10">Count your own stack</button>
            </div>
          </div>
          <StackVisual />
        </div>
      </section>

      <section className={`${wrap} py-20 sm:py-28`}>
        <Reveal className="mb-12 max-w-[760px]"><p className={eyebrow}>The problem we kept seeing</p><h2 className={heading}>The work is one job. The tools are many.</h2><p className="m-0 mt-5 text-[17px] leading-8 text-muted">A provider grows one need at a time. First a roster, then somewhere to keep participant details, then a way to invoice, then a tracker for credentials. Each choice made sense on the day. Together they become a second job: keeping the tools in step with each other.</p></Reveal>
        <div className="grid gap-4 lg:grid-cols-3">{costs.map(({ icon: Icon, title, copy }, order) => (
          <Reveal key={title} delay={order * 90}><article className="feature-card h-full rounded-[22px] border border-line bg-white p-7"><span className="grid size-12 place-items-center rounded-2xl bg-pine-900 text-[#fff]"><Icon size={22} strokeWidth={1.6} /></span><h3 className="m-0 mt-5 text-[22px] font-semibold tracking-[-.03em] text-ink">{title}</h3><p className="m-0 mt-3 text-[15.5px] leading-7 text-muted">{copy}</p></article></Reveal>
        ))}</div>
      </section>

      <section id="count-your-stack" className={`${wrap} scroll-mt-24 pb-20 sm:pb-28`}>
        <Reveal className="mb-10 max-w-[720px]"><p className={eyebrow}>See it for your own business</p><h2 className={heading}>Count your own stack.</h2></Reveal>
        <Reveal><CountYourStack /></Reveal>
      </section>

      <section className="bg-white py-20 sm:py-28"><div className={`${wrap} grid gap-12 lg:grid-cols-[.8fr_1.2fr]`}>
        <Reveal><p className={eyebrow}>Why we are building it this way</p><h2 className={heading}>One tool, made for the size you are.</h2><p className="m-0 mt-5 max-w-[420px] text-[17px] leading-8 text-muted">The large providers have systems teams. Smaller providers have an owner and a coordinator doing that work at night. That is who VivaWorkbench is for.</p></Reveal>
        <div className="grid gap-3">{beliefs.map(([title, copy], order) => (
          <Reveal key={title} delay={order * 80}><article className="grid grid-cols-[auto_1fr] gap-5 rounded-[22px] border border-line bg-canvas p-6"><span className="grid size-11 place-items-center rounded-full bg-brand-600 text-[15px] font-semibold text-[#fff]">{order + 1}</span><div><h3 className="m-0 text-[19px] font-semibold tracking-[-.02em] text-ink">{title}</h3><p className="m-0 mt-1.5 text-[15px] leading-7 text-muted">{copy}</p></div></article></Reveal>
        ))}</div>
      </div></section>

      <section className="px-3 py-6 sm:px-5"><Reveal><div className="home-cta relative isolate overflow-hidden rounded-[32px] px-6 py-16 text-center sm:py-24">
        <h2 className="m-0 mx-auto max-w-[18ch] text-[clamp(32px,4.6vw,60px)]! font-semibold! leading-[1.04]! tracking-[-.045em]! [color:#fff]!">Less time managing systems. More time running your service.</h2>
        <div className="mt-9 flex flex-wrap justify-center gap-3"><button onClick={onGetStarted} className="inline-flex min-h-14 items-center gap-3 rounded-full bg-white px-8 text-[17px] font-semibold text-brand-700 transition-transform duration-200 hover:-translate-y-0.5">Explore the platform <ArrowRight size={18} /></button><button onClick={() => onNavigate("contact")} className="inline-flex min-h-14 items-center rounded-full border border-[#fff]/40 px-7 text-[17px] font-medium text-[#fff] transition-colors hover:bg-[#fff]/10">Talk to us</button></div>
      </div></Reveal></section>
    </PublicShell>
  );
}
