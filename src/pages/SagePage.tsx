import { ArrowRight, ArrowUpRight, CalendarDays, Check, CircleDollarSign, Eye, Lock, MessageSquareText, ScrollText, ShieldCheck, Sparkles, UserRoundCheck, UsersRound, type LucideIcon } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { PublicShell, marketingWidth, type PublicDestination } from "../components/PublicShell";
import { Reveal } from "./ProviderHome";

const wrap = marketingWidth;
const at = (seconds: number) => ({ "--d": `${seconds}s` } as CSSProperties);
const rise = (index: number) => ({ "--i": index } as CSSProperties);
const heading = "m-0 text-[clamp(30px,4vw,52px)] font-semibold leading-[1.06] tracking-[-.045em] text-ink";

/** Three short conversations the demo plays in turn. Wording mirrors what Sage really says and proposes. */
const conversations: { topic: string; question: string; steps: string[]; answer: string[]; changes: { title: string; detail: string }[] }[] = [
  { topic: "Roster", question: "Fill the open shifts for the next 7 days", steps: ["Looking at the roster", "Checking who is available", "Preparing worker assignments"],
    answer: ["Two shifts on Sunday have no worker.", "Ava and Priya are both free and under 38 hours."],
    changes: [{ title: "Assign Ava Williams", detail: "Mia Chen · Sun 6:00 pm – 9:00 pm" }, { title: "Assign Priya Nair", detail: "Leo Park · Sun 8:00 pm – 10:00 pm" }] },
  { topic: "Today", question: "What needs my attention today?", steps: ["Looking at the roster", "Checking invoices and payroll", "Looking at your team"],
    answer: ["Payroll for 5–18 Nov is still in review and pays tomorrow.", "One credential expires this week: Liam Smith."],
    changes: [] },
  { topic: "Finance", question: "Which invoices are still unpaid?", steps: ["Checking invoices and payroll"],
    answer: ["Three invoices are outstanding, $4,215.00 in total.", "The oldest is INV-1042, sent 14 days ago."],
    changes: [] },
];

/** A Sage conversation that plays by itself: the question, each lookup, the answer, then the changes to approve. */
function SageDemo() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % conversations.length), 10_500);
    return () => window.clearInterval(timer);
  }, [paused]);
  const talk = conversations[index];
  const answerAt = 1.1 + talk.steps.length * 0.9;
  const changesAt = answerAt + 1.1 + talk.answer.length * 0.9;
  return (
    <div className="on-light overflow-hidden rounded-[22px] border border-[#fff]/40 bg-white text-left shadow-[0_50px_90px_-40px_rgba(10,12,16,.75)]" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-xl bg-brand-600 text-[#fff]"><Sparkles size={18} /></span><div className="leading-4"><strong className="block text-[15px] font-semibold text-ink">Sage</strong><span className="text-[12px] text-muted">Your VivaWorkbench assistant · changes need your approval</span></div></div>
        <div className="flex gap-1" role="tablist" aria-label="Example questions">{conversations.map((item, tab) => <button key={item.topic} role="tab" aria-selected={tab === index} onClick={() => { setPaused(true); setIndex(tab); }} className={`min-h-8 rounded-full px-3 text-[12px] font-medium transition-colors ${tab === index ? "bg-pine-900 text-[#fff]" : "bg-[#f1f5f3] text-muted hover:text-ink"}`}>{item.topic}</button>)}</div>
      </div>
      <div key={index} aria-hidden className="grid min-h-[380px] content-start gap-3.5 p-5 text-[13.5px] leading-6">
        <div className="sc-in ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-[#1f2532] px-4 py-2.5 text-[#fff]" style={at(0.2)}>{talk.question}</div>
        <ul className="m-0 grid list-none gap-1.5 p-0 text-[12.5px] text-muted">{talk.steps.map((step, row) => (
          <li key={step} className="sc-in flex items-center gap-2" style={at(0.9 + row * 0.9)}><span className="relative grid size-4 place-items-center"><span className="size-2 rounded-full bg-brand-600" /><span className="sc-pop absolute inset-0 grid place-items-center rounded-full bg-white text-positive" style={at(1.7 + row * 0.9)}><Check size={15} /></span></span>{step}</li>
        ))}</ul>
        <div className="sc-in max-w-[94%] rounded-2xl rounded-bl-md border border-line bg-[#fbfcfb] px-4 py-3 text-ink" style={at(answerAt)}>{talk.answer.map((line, row) => <span key={line} className="sc-type block" style={at(answerAt + 0.3 + row * 0.9)}>{line}</span>)}</div>
        {talk.changes.length > 0 && <div className="grid gap-2">
          <span className="sc-in text-[11.5px] font-semibold uppercase tracking-[.05em] text-muted" style={at(changesAt)}>Suggested changes · {talk.changes.length}</span>
          {talk.changes.map((change, row) => (
            <div key={change.title} className="sc-in grid grid-cols-[32px_1fr_auto] items-center gap-3 rounded-xl border border-[#dfe4e1] bg-[#f4f6f5] p-3" style={at(changesAt + 0.2 + row * 0.25)}>
              <span className="grid size-8 place-items-center rounded-lg bg-white text-ink shadow-sm"><UserRoundCheck size={16} /></span>
              <div className="min-w-0 leading-5"><strong className="block text-[13px] font-semibold text-ink">{change.title}</strong><span className="block truncate text-[12.5px] text-copy">{change.detail}</span></div>
              <span className="inline-grid justify-items-end [&>*]:col-start-1 [&>*]:row-start-1"><span className="sc-out rounded-lg bg-brand-600 px-3 py-1.5 text-[12px] font-semibold text-[#fff]" style={at(changesAt + 1.6 + row * 0.5)}>Apply</span><span className="sc-fade inline-flex items-center gap-1 text-[12px] font-semibold text-positive" style={at(changesAt + 1.85 + row * 0.5)}><Check size={14} />Applied</span></span>
            </div>
          ))}
        </div>}
      </div>
      <div className="border-t border-line px-5 py-3 text-center text-[11.5px] text-muted">Sage is an AI assistant and can be wrong. Check important details.</div>
    </div>
  );
}

const abilities: { icon: LucideIcon; title: string; copy: string; ask: string }[] = [
  { icon: CalendarDays, title: "Your roster", copy: "Open shifts, drafts waiting to publish, who is working when, and anyone rostered past 38 hours in a week.", ask: "Which draft shifts are ready to publish?" },
  { icon: UsersRound, title: "Your team", copy: "Who is available, who has the fewest hours, who is still onboarding, and who has nothing booked next week.", ask: "Who has the fewest hours rostered this week?" },
  { icon: UserRoundCheck, title: "Your participants", copy: "Who is active or in intake, and which participants have no support booked for the days ahead.", ask: "Which active participants have no shifts next week?" },
  { icon: CircleDollarSign, title: "Your finances", copy: "Invoices still unpaid and their total, drafts waiting for review, and payroll that needs approving.", ask: "Which invoices are still unpaid, and how much in total?" },
];
const actions = [
  { title: "Assign a worker to a shift", copy: "Sage looks for someone with no clash and the fewest hours that week, and tells you why it chose them." },
  { title: "Publish draft shifts", copy: "When a draft has a participant, a worker and a time, Sage can line it up for publishing." },
  { title: "Create a new shift", copy: "Describe the support you need and Sage prepares the shift for you to check." },
];
const safeguards: { icon: LucideIcon; title: string; copy: string }[] = [
  { icon: Check, title: "Nothing changes without you", copy: "Sage cannot edit your workspace. Every change arrives as a card you apply or dismiss, and applying it goes through the same permission checks as doing it by hand." },
  { icon: Eye, title: "It sees what your role sees", copy: "Sage answers from the records your role can open. Someone without access to finance cannot get finance answers by asking." },
  { icon: Lock, title: "Sensitive details stay out", copy: "NDIS numbers, contact details and case notes are never passed to the AI. It works from names, times and totals." },
  { icon: ScrollText, title: "A record of every use", copy: "Each time Sage is asked, and what it proposed, is written to your audit trail. The conversation text is not stored there." },
  { icon: ShieldCheck, title: "Optional, and yours to switch on", copy: "Sage is off until an administrator turns it on. It is for office roles; support workers keep their own shift tools." },
  { icon: MessageSquareText, title: "Honest about its limits", copy: "Sage can be wrong, and it is not a source of legal, award, tax or clinical advice. It tells you what your data shows and where to check." },
];
const questions = [
  { question: "Does Sage make changes on its own?", answer: "No. Sage can only suggest. A roster change appears as a card with the details and its reasoning, and nothing happens until you press Apply. You can apply changes one by one, all together, or dismiss them." },
  { question: "What can I ask it?", answer: "Anything about your roster, team, participants and finance that the workspace holds: what needs attention today, who is free on Tuesday, which invoices are unpaid. It looks the answer up each time instead of guessing." },
  { question: "How long does an answer take?", answer: "A simple question takes a few seconds. Work that needs several lookups, like filling a week of open shifts, takes longer. You see each step as Sage works, and you can stop it at any time." },
  { question: "Who can use Sage?", answer: "People in office roles, once an administrator has switched it on for the workspace. It answers within each person’s own permissions." },
];

/** The public page about Sage: what it is, what it can do, and how the person stays in control. */
export function SagePage({ onNavigate, onGetStarted, onSignIn }: { onNavigate: (page: PublicDestination) => void; onGetStarted: () => void; onSignIn: () => void }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <PublicShell page="sage" onNavigate={onNavigate} onGetStarted={onGetStarted} onSignIn={onSignIn}>
      <section className="hero-v3 relative isolate overflow-hidden">
        <div aria-hidden className="hero-wash hero-dark hero-dark--full"><span className="hero-ring hero-ring--a" /><span className="hero-ring hero-ring--b" /><span className="hero-ring hero-ring--c" /></div>
        <div className={`${wrap} grid items-center gap-12 pb-16 pt-14 lg:grid-cols-[1fr_1.02fr] lg:pb-24 lg:pt-20`}>
          <div>
            <p className="hero-pill m-0 inline-flex min-h-9 items-center gap-2 rounded-full border border-[#fff]/15 bg-[#fff]/[.07] px-3.5 text-[13px] font-medium text-[#fff]/90"><Sparkles size={14} className="text-brand-400" />Sage · built into VivaWorkbench</p>
            <h1 className="mt-6 text-[clamp(40px,5.4vw,80px)]! font-semibold! leading-[1]! tracking-[-.055em]! [color:#fff]!">
              <span className="block">{["Meet", "Sage."].map((word, order) => <span key={word} className="word-rise" style={rise(order)}>{word}&nbsp;</span>)}</span>
              <span className="block">{["The", "AI"].map((word, order) => <span key={word} className="word-rise" style={rise(order + 2)}>{word}&nbsp;</span>)}<span className="hero-slab word-rise" style={rise(4)}>teammate</span></span>
              <span className="block">{["for", "your", "office."].map((word, order) => <span key={word} className="word-rise" style={rise(order + 5)}>{word}{order < 2 && " "}</span>)}</span>
            </h1>
            <p className="hero-fade m-0 mt-7 max-w-[520px] text-[18px] leading-8 text-[#fff]/80" style={rise(9)}>Ask a question about your roster, team, participants or finance and Sage looks it up in your workspace. Hand over routine work like filling open shifts, and approve each change yourself.</p>
            <div className="hero-fade mt-9 flex flex-wrap items-center gap-3" style={rise(11)}>
              <button onClick={onGetStarted} className="hero-cta inline-flex min-h-14 items-center gap-3 rounded-full bg-brand-600 px-8 text-[17px] font-semibold text-[#fff] transition-transform duration-200 hover:-translate-y-0.5 active:scale-[.98]">Explore the platform <ArrowUpRight size={19} /></button>
              <button onClick={() => document.getElementById("what-sage-does")?.scrollIntoView({ behavior: "smooth" })} className="inline-flex min-h-14 items-center gap-2.5 rounded-full border border-[#fff]/25 px-7 text-[17px] font-medium text-[#fff] transition-colors hover:bg-[#fff]/10">What Sage can do</button>
            </div>
          </div>
          <div className="hero-stage-rise relative"><span aria-hidden className="absolute -right-[5%] -top-[8%] -z-10 size-[clamp(110px,16vw,220px)] rounded-full bg-brand-600" /><SageDemo /></div>
        </div>
      </section>

      <section id="what-sage-does" className={`${wrap} scroll-mt-24 py-20 sm:py-28`}>
        <Reveal className="mb-12 max-w-[720px]"><p className="mb-4 text-[13px] font-semibold uppercase tracking-[.14em] text-ink">Ask it anything in your workspace</p><h2 className={heading}>Answers from your own records, looked up as you ask.</h2><p className="m-0 mt-5 text-[17px] leading-8 text-muted">Sage does not guess at names, times or amounts. It checks the roster, your team, your participants and your finance totals before it answers, and shows you each step while it works.</p></Reveal>
        <div className="grid gap-4 sm:grid-cols-2">{abilities.map(({ icon: Icon, title, copy, ask }, order) => (
          <Reveal key={title} delay={order * 80}><article className="feature-card flex h-full flex-col rounded-[22px] border border-line bg-white p-7">
            <span className="grid size-12 place-items-center rounded-2xl bg-[#f4f6f5] text-ink"><Icon size={22} strokeWidth={1.6} /></span>
            <h3 className="m-0 mt-5 text-[22px] font-semibold tracking-[-.03em] text-ink">{title}</h3>
            <p className="m-0 mt-2.5 text-[15px] leading-7 text-muted">{copy}</p>
            <p className="m-0 mt-auto pt-6"><span className="inline-flex items-center gap-2 rounded-full bg-[#1f2532] px-4 py-2 text-[13.5px] text-[#fff]"><Sparkles size={13} className="text-brand-400" />“{ask}”</span></p>
          </article></Reveal>
        ))}</div>
      </section>

      <section className="sage-dark text-[#fff]"><div className={`${wrap} grid gap-12 py-20 sm:py-28 lg:grid-cols-[.85fr_1.15fr]`}>
        <Reveal><p className="mb-4 text-[13px] font-semibold uppercase tracking-[.14em] text-brand-400">Hand over the routine work</p><h2 className="m-0 text-[clamp(30px,4vw,52px)]! font-semibold! leading-[1.06]! tracking-[-.045em]! [color:#fff]!">Sage prepares it. You approve it.</h2><p className="m-0 mt-5 max-w-[440px] text-[17px] leading-8 text-[#fff]/75">Tell Sage what you need done on the roster. It works out the changes and lays them out as cards, each with its reasoning, for you to apply or dismiss.</p></Reveal>
        <div className="grid gap-3">{actions.map(({ title, copy }, order) => (
          <Reveal key={title} delay={order * 90}><article className="grid grid-cols-[auto_1fr] gap-5 rounded-[22px] border border-[#fff]/10 bg-[#fff]/[.04] p-6"><span className="grid size-11 place-items-center rounded-full bg-brand-600 text-[15px] font-semibold text-[#fff]">{order + 1}</span><div><h3 className="m-0 text-[19px]! font-semibold! [color:#fff]!">{title}</h3><p className="m-0 mt-1.5 text-[15px] leading-7 text-[#fff]/70">{copy}</p></div></article></Reveal>
        ))}</div>
      </div></section>

      <section className={`${wrap} py-20 sm:py-28`}>
        <Reveal className="mb-12 max-w-[720px]"><p className="mb-4 text-[13px] font-semibold uppercase tracking-[.14em] text-ink">You stay in control</p><h2 className={heading}>Built for records that matter.</h2><p className="m-0 mt-5 text-[17px] leading-8 text-muted">Your workspace holds information about people’s lives and care. Sage was designed around that from the start.</p></Reveal>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{safeguards.map(({ icon: Icon, title, copy }, order) => (
          <Reveal key={title} delay={(order % 3) * 80}><article className="h-full rounded-[22px] border border-line bg-white p-6"><span className="grid size-10 place-items-center rounded-xl bg-pine-900 text-[#fff]"><Icon size={18} /></span><h3 className="m-0 mt-4 text-[17px] font-semibold tracking-[-.02em] text-ink">{title}</h3><p className="m-0 mt-2 text-[14.5px] leading-6 text-muted">{copy}</p></article></Reveal>
        ))}</div>
      </section>

      <section className={`${wrap} pb-20 sm:pb-28`}><div className="grid gap-10 md:grid-cols-[.75fr_1.25fr]">
        <Reveal><h2 className={heading}>Questions about Sage.</h2></Reveal>
        <Reveal delay={100} className="grid content-start gap-2.5">{questions.map((item, order) => (
          <div key={item.question} className="overflow-hidden rounded-2xl border border-line bg-white">
            <button onClick={() => setOpen(open === order ? null : order)} aria-expanded={open === order} className="flex min-h-16 w-full items-center justify-between gap-4 border-0 bg-transparent px-6 text-left text-[16px] font-medium text-ink">{item.question}<span className={`grid size-7 shrink-0 place-items-center rounded-full border border-line text-muted transition-transform duration-300 ${open === order ? "rotate-45" : ""}`}>+</span></button>
            {open === order && <p className="step-in m-0 px-6 pb-6 text-[15px] leading-7 text-muted">{item.answer}</p>}
          </div>
        ))}</Reveal>
      </div></section>

      <section className="px-3 pb-6 sm:px-5"><Reveal><div className="home-cta relative isolate overflow-hidden rounded-[32px] px-6 py-16 text-center sm:py-24">
        <h2 className="m-0 mx-auto max-w-[16ch] text-[clamp(32px,4.6vw,60px)]! font-semibold! leading-[1.04]! tracking-[-.045em]! [color:#fff]!">See Sage working in your own workspace.</h2>
        <button onClick={onGetStarted} className="mt-9 inline-flex min-h-14 items-center gap-3 rounded-full bg-white px-8 text-[17px] font-semibold text-brand-700 transition-transform duration-200 hover:-translate-y-0.5">Explore the platform <ArrowRight size={18} /></button>
      </div></Reveal></section>
    </PublicShell>
  );
}
