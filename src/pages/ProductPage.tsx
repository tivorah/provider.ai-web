import { ArrowRight, ArrowUpRight, BellRing, Bot, BriefcaseBusiness, Building2, CalendarDays, ChartColumn, Check, CircleDollarSign, Globe, History, KeyRound, LayoutDashboard, Mail, Moon, NotebookPen, Plug, Siren, Smartphone, Sparkles, Trash2, UserCog, UserRoundCheck, UsersRound, Wallet, type LucideIcon } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { PublicShell, marketingWidth, type PublicDestination } from "../components/PublicShell";
import { Reveal } from "./ProviderHome";

const wrap = marketingWidth;
const rise = (index: number) => ({ "--i": index } as CSSProperties);
const heading = "m-0 text-[clamp(30px,4vw,52px)] font-semibold leading-[1.06] tracking-[-.045em] text-ink";
const eyebrow = "mb-4 text-[13px] font-semibold uppercase tracking-[.14em] text-ink";

/** The main screens of the workspace, each shown with a capture of the real product. */
const modules: { id: string; name: string; icon: LucideIcon; image: string; path: string; title: string; summary: string; points: string[] }[] = [
  { id: "home", name: "Home", icon: LayoutDashboard, image: "/product/workspace.webp", path: "home", title: "Start the day knowing what needs you.", summary: "One screen for today’s shifts, your bots, money waiting and anything that needs attention.",
    points: ["Today’s shifts and the week ahead, with how much of the roster is covered", "What each bot last did, and what it needs from you", "A short list of what needs attention, most urgent first", "Ask Sage a question straight from the page"] },
  { id: "participants", name: "Participants", icon: UsersRound, image: "/product/participants.webp", path: "participants", title: "Everything about a person, in one record.", summary: "A searchable directory, and a full record behind every name.",
    points: ["NDIS plan, dates and budget, with earlier plans kept", "Contacts, with one marked as the primary", "Service agreements from draft through to signed", "Case notes, uploaded documents and a timeline of changes"] },
  { id: "roster", name: "Roster", icon: CalendarDays, image: "/product/roster.webp", path: "roster", title: "Build the week by hand, or with help.", summary: "A drag-and-drop board by day, week or fortnight, and a table when you want a list.",
    points: ["Drag a shift to another worker or day; stretch it to change the time", "Status on every card: draft, confirmed, in progress, completed or cancelled", "Open shifts stay visible until someone is assigned", "Sage suggests who is free and suitable, and a bot can offer open shifts to your team for you"] },
  { id: "notes", name: "Shift notes", icon: NotebookPen, image: "/product/notes.webp", path: "notes", title: "Every shift, written up and checked.", summary: "Support workers write their notes on the phone app. A supervisor reads each one before it joins the participant’s record.",
    points: ["Notes typed or spoken, with wellbeing and progress on goals", "Sage can tidy rough observations into a clear note, for the worker to check", "Approve a note, or send it back with what to add", "A note about an incident shows its incident number and links to the report"] },
  { id: "incidents", name: "Incidents", icon: Siren, image: "/product/incidents.webp", path: "incidents", title: "From the first report to closed.", summary: "Your team can report an incident from the web or the phone app. Each one gets a number you can quote, like INC-2026-0012.",
    points: ["Possibly reportable incidents show how long is left to tell the NDIS Commission", "Record who was told, including the police event number", "Reviewers are emailed when a report comes in, and every change is kept on a timeline", "It closes only once an outcome is written down"] },
  { id: "workforce", name: "Workforce", icon: UserRoundCheck, image: "/product/people.webp", path: "workforce", title: "Know who is ready to work.", summary: "Your whole team with their role, status, hours this week and next shift.",
    points: ["Add people directly, or bring them in from recruitment", "See who is under or over their hours before you roster", "Turn on someone’s phone app with a one-time access code", "Give each person a role that sets what they can see"] },
  { id: "recruitment", name: "Recruitment", icon: BriefcaseBusiness, image: "/product/recruitment.webp", path: "recruitment", title: "From job ad to first shift.", summary: "Post a role, receive applications and move candidates through to hired.",
    points: ["A pipeline board from applied to offer", "Sage suggests an email to the applicant at each step, which you read and send", "Your own careers page, an embed for your website, and the shared VivaWorkbench job board", "Turn a hired candidate into a team member without retyping"] },
  { id: "finance", name: "Finance", icon: CircleDollarSign, image: "/product/finance.webp", path: "finance", title: "See the money beside the work.", summary: "From a completed shift to a paid invoice, and from an approved timesheet to a pay run.",
    points: ["Invoices made from completed shifts, ready to print or save as a PDF", "Record payments, and see what is overdue", "Approve timesheets, start a pay run, or export approved hours for your payroll system", "Import your support rates from a spreadsheet"] },
  { id: "bots", name: "Bots", icon: Bot, image: "/product/bots.webp", path: "bots", title: "A crew for the routine jobs.", summary: "Seven ready-made bots build the roster from repeating schedules, fill open shifts, check timesheets, draft invoices, follow up late payments, check shift notes and read the sector news.",
    points: ["Each starts on Suggests and only tells you what it found", "Switch one to Acts and it does the safe steps itself, follows up, and hands over to a person when it is stuck", "Runs on a schedule, or the moment something happens, such as a new application or an incident", "Make your own: describe the job in plain words and give it a name and a face"] },
  { id: "analytics", name: "Analytics", icon: ChartColumn, image: "/product/analytics.webp", path: "analytics", title: "How the business is going.", summary: "Support delivered, how shifts turned out, your team, recruitment and money, over 4, 12 or 26 weeks.",
    points: ["Hours and shifts compared with the period before", "Hours by worker and by participant", "Plans by how they are managed, and the recruitment pipeline", "Every chart can also be read as a table"] },
  { id: "email", name: "Email", icon: Mail, image: "/product/inbox.webp", path: "inbox", title: "Your email, right where you work.", summary: "Connect the mailbox you already use and read, answer and send from inside the workspace.",
    points: ["Gmail and Google Workspace, Outlook and Microsoft 365, or Zoho Mail", "Search, reply, forward, attach files, star and archive", "Only you can see your mailbox", "Your emails stay with your mail service; VivaWorkbench does not keep a copy"] },
];

const included: { icon: LucideIcon; title: string; copy: string }[] = [
  { icon: Sparkles, title: "Sage, the AI assistant", copy: "Ask by typing or speaking. It answers from your workspace and prepares roster changes for you to approve." },
  { icon: Smartphone, title: "A phone app for support workers", copy: "Their shifts with directions, clock in and out, shift notes typed or spoken, and incident reports." },
  { icon: Wallet, title: "Pay, in their pocket", copy: "Workers see their timesheets, where each one is up to, and their payslips in the app." },
  { icon: Building2, title: "Up to four businesses", copy: "A worker who works for more than one provider switches between them in the same app." },
  { icon: KeyRound, title: "Access codes", copy: "You give a worker a one-time code. They type it into the app or on the web to turn on their login." },
  { icon: UserCog, title: "Team and access", copy: "Built-in and custom roles, invitations, and the ability to suspend access in one step." },
  { icon: Globe, title: "Careers page and job board", copy: "A public page for your roles, a snippet for your own site, and a shared board job seekers browse." },
  { icon: BellRing, title: "Notifications", copy: "Open shifts, incident deadlines, money waiting, team changes and what your bots need from you, under one bell." },
  { icon: Plug, title: "Bring your records in", copy: "Import participants, workers, shifts and rates from a spreadsheet, or connect Xero or Employment Hero Payroll." },
  { icon: Trash2, title: "Trash with a safety net", copy: "Deleted participants, workers, candidates, notes, documents and bots can be put back for 30 days." },
  { icon: History, title: "A record of every change", copy: "Who did what and when is kept for audits, without storing what people wrote." },
  { icon: Moon, title: "Light and dark themes", copy: "Switch the workspace to suit the room you are working in. It remembers your choice." },
];

/** The product page: a tour of what is in the workspace today, using captures of the real screens. */
export function ProductPage({ onNavigate, onGetStarted, onSignIn }: { onNavigate: (page: PublicDestination) => void; onGetStarted: () => void; onSignIn: () => void }) {
  const [index, setIndex] = useState(0);
  // The tour moves on by itself so someone who simply stays on the page sees every screen. It waits while
  // the pointer is over it, and after a manual choice it picks up again once they have had time to read.
  const [hold, setHold] = useState(false);
  const [resting, setResting] = useState(false);
  useEffect(() => { if (!resting) return; const timer = window.setTimeout(() => setResting(false), 12_000); return () => window.clearTimeout(timer); }, [resting, index]);
  const choose = (next: number) => { setResting(true); setIndex(next); };
  const paused = hold || resting;
  const module = modules[index];
  return (
    <PublicShell page="ai" onNavigate={onNavigate} onGetStarted={onGetStarted} onSignIn={onSignIn}>
      <section className="hero-v3 relative isolate overflow-hidden">
        <div aria-hidden className="hero-wash hero-dark hero-dark--full"><span className="hero-ring hero-ring--a" /><span className="hero-ring hero-ring--b" /><span className="hero-ring hero-ring--c" /></div>
        <div className={`${wrap} pb-14 pt-14 text-center lg:pb-20 lg:pt-20`}>
          <p className="hero-pill m-0 inline-flex min-h-9 items-center rounded-full border border-[#fff]/15 bg-[#fff]/[.07] px-3.5 text-[13px] font-medium text-[#fff]/90">The product</p>
          <h1 className="mx-auto mt-6 max-w-[1000px] text-[clamp(38px,5.6vw,84px)]! font-semibold! leading-[1.02]! tracking-[-.055em]! [color:#fff]!">
            {["Everything", "a", "provider", "runs", "on."].flatMap((word, order) => [<span key={word} className="word-rise" style={rise(order)}>{word}</span>, " "])}
            <span className="mt-[.1em] block"><span className="hero-slab word-rise" style={rise(5)}>One workspace.</span></span>
          </h1>
          <p className="hero-fade m-0 mx-auto mt-8 max-w-[620px] text-[18px] leading-8 text-[#fff]/80" style={rise(7)}>Participants, rostering, shift notes, incidents, your team, recruitment, finance and bots, built to work together. Here is what is in the workspace today.</p>
          <div className="hero-fade mt-9 flex flex-wrap items-center justify-center gap-3" style={rise(9)}>
            <button onClick={onGetStarted} className="hero-cta inline-flex min-h-14 items-center gap-3 rounded-full bg-brand-600 px-8 text-[17px] font-semibold text-[#fff] transition-transform duration-200 hover:-translate-y-0.5 active:scale-[.98]">Explore the platform <ArrowUpRight size={19} /></button>
            <button onClick={() => document.getElementById("tour")?.scrollIntoView({ behavior: "smooth" })} className="inline-flex min-h-14 items-center rounded-full border border-[#fff]/25 px-7 text-[17px] font-medium text-[#fff] transition-colors hover:bg-[#fff]/10">Take the tour</button>
          </div>
        </div>
      </section>

      <section id="tour" className={`${wrap} scroll-mt-24 py-16 sm:py-24`}>
        <Reveal className="mb-10 max-w-[720px]"><p className={eyebrow}>A tour of the workspace</p><h2 className={heading}>Eleven screens that share one set of records.</h2></Reveal>
        <Reveal>
          <div role="tablist" aria-label="Workspace screens" data-paused={paused || undefined} className="tour-tabs -mx-6 flex gap-2 overflow-x-auto px-6 pb-2 sm:mx-0 sm:flex-wrap sm:px-0"
            onKeyDown={(event) => {
              const next = event.key === "ArrowRight" ? (index + 1) % modules.length : event.key === "ArrowLeft" ? (index + modules.length - 1) % modules.length : event.key === "Home" ? 0 : event.key === "End" ? modules.length - 1 : null;
              if (next === null) return;
              event.preventDefault(); choose(next); document.getElementById(`tour-tab-${modules[next].id}`)?.focus();
            }}>
            {modules.map(({ id, name, icon: Icon }, tab) => <button key={id} role="tab" id={`tour-tab-${id}`} aria-selected={tab === index} tabIndex={tab === index ? 0 : -1} aria-controls="tour-panel" onClick={() => choose(tab)} className={`relative inline-flex min-h-12 shrink-0 items-center gap-2.5 overflow-hidden rounded-full border px-5 text-[15px] font-medium transition-colors ${tab === index ? "border-pine-900 bg-pine-900 text-[#fff]" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}><Icon size={17} />{name}{tab === index && <span aria-hidden className="tour-progress"><i key={`${index}-${resting}`} onAnimationEnd={() => setIndex((current) => (current + 1) % modules.length)} /></span>}</button>)}
          </div>
          <div id="tour-panel" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} role="tabpanel" aria-labelledby={`tour-tab-${module.id}`} className="mt-5 grid overflow-hidden rounded-[28px] border border-line bg-white lg:grid-cols-[.72fr_1.28fr]">
            <div key={`copy-${module.id}`} className="step-in p-7 sm:p-10">
              <span className="grid size-12 place-items-center rounded-2xl bg-[#f4f6f5] text-ink"><module.icon size={22} strokeWidth={1.6} /></span>
              <h3 className="m-0 mt-5 text-[clamp(24px,2.4vw,32px)] font-semibold leading-tight tracking-[-.035em] text-ink">{module.title}</h3>
              <p className="m-0 mt-3 text-[16px] leading-7 text-copy">{module.summary}</p>
              <ul className="stagger m-0 mt-6 grid list-none gap-3 p-0">{module.points.map((point) => <li key={point} className="grid grid-cols-[auto_1fr] gap-3 text-[14.5px] leading-6 text-muted"><span className="mt-0.5 grid size-5 place-items-center rounded-full bg-brand-600 text-[#fff]"><Check size={12} /></span>{point}</li>)}</ul>
              {index < modules.length - 1 && <button onClick={() => choose(index + 1)} className="mt-7 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-ink">Next: {modules[index + 1].name}<ArrowRight size={15} /></button>}
            </div>
            <div className="bg-pine-100 p-4 sm:p-8 max-lg:order-first">
              <div key={`shot-${module.id}`} className="step-in overflow-hidden rounded-2xl border border-white bg-white shadow-[0_30px_60px_-30px_rgba(31,33,36,.5)]">
                <div className="flex items-center gap-1.5 border-b border-line bg-[#f6f8f7] px-3.5 py-2.5"><i className="size-2.5 rounded-full bg-[#f3a6a0]" /><i className="size-2.5 rounded-full bg-[#f1d38a]" /><i className="size-2.5 rounded-full bg-[#9bd8b0]" /><span className="ml-2 truncate rounded-md bg-white px-2.5 py-1 text-[10.5px] text-muted">app.vivaworkbench.com/{module.path}</span></div>
                <img src={module.image} alt={`The ${module.name} screen in VivaWorkbench.`} width="1440" height="900" loading="lazy" className="block h-auto w-full" />
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      <section className="bg-white py-20 sm:py-28"><div className={wrap}>
        <Reveal className="mb-12 max-w-[720px]"><p className={eyebrow}>Also in the workspace</p><h2 className={heading}>The parts that hold it together.</h2></Reveal>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{included.map(({ icon: Icon, title, copy }, order) => (
          <Reveal key={title} delay={(order % 4) * 70}><article className="feature-card h-full rounded-[22px] border border-line bg-canvas p-6"><span className="grid size-11 place-items-center rounded-xl bg-pine-900 text-[#fff]"><Icon size={20} strokeWidth={1.6} /></span><h3 className="m-0 mt-4 text-[17px] font-semibold tracking-[-.02em] text-ink">{title}</h3><p className="m-0 mt-2 text-[14.5px] leading-6 text-muted">{copy}</p></article></Reveal>
        ))}</div>
        <Reveal className="mt-10 flex flex-wrap gap-3"><button onClick={() => onNavigate("sage")} className="inline-flex min-h-12 items-center gap-2.5 rounded-full bg-pine-900 px-6 text-[15px] font-semibold text-[#fff] transition-transform hover:-translate-y-0.5"><Sparkles size={16} />Meet Sage</button><button onClick={() => onNavigate("security")} className="inline-flex min-h-12 items-center gap-2.5 rounded-full border border-line bg-white px-6 text-[15px] font-medium text-ink transition-colors hover:border-[#c3ccc7]">How your data is protected<ArrowRight size={16} /></button></Reveal>
      </div></section>

      <section className="px-3 py-6 sm:px-5"><Reveal><div className="home-cta relative isolate overflow-hidden rounded-[32px] px-6 py-16 text-center sm:py-24">
        <h2 className="m-0 mx-auto max-w-[16ch] text-[clamp(32px,4.6vw,60px)]! font-semibold! leading-[1.04]! tracking-[-.045em]! [color:#fff]!">See it with your own team in mind.</h2>
        <div className="mt-9 flex flex-wrap justify-center gap-3"><button onClick={onGetStarted} className="inline-flex min-h-14 items-center gap-3 rounded-full bg-white px-8 text-[17px] font-semibold text-brand-700 transition-transform duration-200 hover:-translate-y-0.5">Explore the platform <ArrowRight size={18} /></button><button onClick={() => onNavigate("contact")} className="inline-flex min-h-14 items-center rounded-full border border-[#fff]/40 px-7 text-[17px] font-medium text-[#fff] transition-colors hover:bg-[#fff]/10">Talk to us</button></div>
      </div></Reveal></section>
    </PublicShell>
  );
}
