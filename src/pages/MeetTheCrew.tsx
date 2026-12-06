import { ArrowUpRight, BellRing, Check, Eye, Hand, Repeat, Sparkles, UserRound, Zap, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { BotFace, botColours, botShapes, makePersona, type BotMood } from "../features/bots/BotFace";
import type { BotPersona } from "../liveApi";
import { marketingWidth } from "../components/PublicShell";

const at = (seconds: number) => ({ "--d": `${seconds}s` } as CSSProperties);

/** A step in a bot's job. `acts` marks the steps it only takes when you have switched it to Acts. */
interface Step { title: string; detail: string; acts?: boolean }
interface Member { name: string; persona: BotPersona; role: string; when: string; personality: string; says: string; rest?: BotMood; steps: Step[] }

/** The seven ready-made bots, as they arrive in a new workspace (names and times can be changed). */
const crew: Member[] = [
  {
    name: "Rosie", persona: "orange:orange", role: "Fills open shifts", when: "Every morning at 7", personality: "Cheerful and quick. Can't stand an empty shift.",
    says: "Tuesday 9 am with Grace has nobody. Ava is free with no clash, so I've offered it to her.",
    steps: [
      { title: "Finds open shifts", detail: "Tue 9:00 am · Grace M. · no worker" },
      { title: "Picks the best free worker", detail: "Ava W. · free, no clash, fewest hours that week" },
      { title: "Offers the shift", detail: "Ava has 4 hours to answer", acts: true },
      { title: "Asks the next person", detail: "Ava said no, so Jack was asked", acts: true },
      { title: "Tells you", detail: "Filled: Jack accepted Tue 9:00 am" },
    ],
  },
  {
    name: "Mason", persona: "blob:teal", role: "Builds the roster", when: "Every morning at 6", personality: "Steady and organised. Lays out the weeks ahead before anyone's up.",
    says: "Next fortnight is built from your repeating schedules. Jack's on leave Thursday, so I've left his shift open for Rosie.",
    steps: [
      { title: "Reads every repeating schedule", detail: "7 schedules · weekly and fortnightly" },
      { title: "Checks the usual worker can do it", detail: "Free, available, under 38 hours" },
      { title: "Adds the shifts to the roster", detail: "16 shifts for the next 2 weeks", acts: true },
      { title: "Leaves the rest open for Rosie", detail: "Jack is on leave Thursday", acts: true },
      { title: "Warns when a schedule ends soon", detail: "Lucas's Friday visits end next week" },
    ],
  },
  {
    name: "Tick", persona: "berry:blue", role: "Checks timesheets", when: "Weekdays at 9", personality: "Calm and exact. Checks every minute against the roster.",
    says: "36 timesheets match the roster exactly, so they're approved. Two need your eye before pay day.",
    steps: [
      { title: "Finds waiting timesheets", detail: "38 waiting for approval" },
      { title: "Checks each against the roster", detail: "Clock in, clock out and hours" },
      { title: "Approves the clean ones", detail: "36 approved", acts: true },
      { title: "Tells you which need a look", detail: "2 don't match the roster" },
    ],
  },
  {
    name: "Penny", persona: "pear:green", role: "Gets invoices out", when: "Every fortnight at 8", personality: "Careful with money. Never lets a billable hour slip.",
    says: "Two weeks of support is ready to bill. One participant has no plan manager email yet.",
    steps: [
      { title: "Adds up unbilled shifts", detail: "62 shifts from the last 14 days" },
      { title: "Flags missing billing details", detail: "1 participant has no plan manager email" },
      { title: "Drafts the invoices", detail: "11 drafts ready to approve", acts: true },
      { title: "Reminds you until approved", detail: "Keeps at it until someone approves them" },
    ],
  },
  {
    name: "Chase", persona: "apple:red", role: "Follows up late payments", when: "Weekdays at 10", personality: "Polite but persistent. Never pesters.",
    says: "INV-2026-0814 is nine days late. I've sent the plan manager a friendly reminder.",
    steps: [
      { title: "Finds overdue invoices", detail: "INV-2026-0814 · 9 days late" },
      { title: "Emails the payer a reminder", detail: "A polite note to the plan manager", acts: true },
      { title: "Waits a week, reminds again", detail: "At most one a week, three in all", acts: true },
      { title: "Asks you to phone them", detail: "Only after the third reminder" },
    ],
  },
  {
    name: "Scribe", persona: "blob:violet", role: "Checks shift notes", when: "Every afternoon at 4", personality: "Reads every note. Kind about what's missing.",
    says: "Sam's note mentions a fall but there's no incident report. I've asked Sam to write one.",
    steps: [
      { title: "Reads each new note", detail: "18 notes since yesterday" },
      { title: "Sends thin notes back", detail: "1 note returned with what to add", acts: true },
      { title: "Asks for missing incident reports", detail: "A note mentions a fall · no report yet", acts: true },
      { title: "Reminds about missing notes", detail: "2 finished shifts have no note", acts: true },
      { title: "Asks a supervisor", detail: "If it's still missing after one reminder" },
    ],
  },
  {
    name: "Scout", persona: "lemon:gold", role: "Reads the sector news", when: "Once a week at 8", personality: "Curious. Reads the official sites so you don't have to.", rest: "sleeping",
    says: "Three changes this week affect providers. Your read-up is ready, with a link to every source.",
    steps: [
      { title: "Searches trusted sites", detail: "NDIS, government and peak bodies" },
      { title: "Keeps what is new", detail: "3 changes this week" },
      { title: "Writes a short read-up", detail: "A plain summary of each" },
      { title: "Shows it to your team", detail: "With a link to every source" },
    ],
  },
];

const loop: [LucideIcon, string][] = [[Eye, "Notices"], [Zap, "Acts"], [BellRing, "Tells you"], [Repeat, "Follows up"], [Hand, "Hands over"]];
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** True once the element has scrolled into view (and stays true). */
function useSeen<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || !("IntersectionObserver" in window)) { setSeen(true); return; }
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setSeen(true); observer.disconnect(); } }, { threshold: 0.25 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, seen] as const;
}

/** A face that tries on every shape and colour in turn: the "make your own" card. */
function ShapeShifter() {
  const [index, setIndex] = useState(0);
  useEffect(() => { if (reduced()) return; const timer = window.setInterval(() => setIndex((current) => current + 1), 1700); return () => window.clearInterval(timer); }, []);
  const shape = botShapes[index % botShapes.length];
  const colour = botColours[(index * 3) % botColours.length];
  return <span key={index} className="pop-in inline-grid"><BotFace persona={makePersona(shape.id, colour.id)} mood={index % 3 === 2 ? "happy" : "idle"} size={64} follow={false} /></span>;
}

/**
 * Home page: the bots that come with the workspace, each a character with a job, a schedule and a way of speaking.
 * Choose one to hear what it would tell you and watch its job play out. It walks through the crew by itself once
 * it scrolls into view, until the visitor picks someone.
 */
export function MeetTheCrew({ onGetStarted }: { onGetStarted: () => void }) {
  const [active, setActive] = useState(0);
  const [autoplay, setAutoplay] = useState(true);
  const [stage, seen] = useSeen<HTMLDivElement>();
  const member = crew[active];
  useEffect(() => {
    if (!autoplay || !seen || reduced()) return;
    const timer = window.setInterval(() => setActive((current) => (current + 1) % crew.length), 7000);
    return () => window.clearInterval(timer);
  }, [autoplay, seen]);
  const choose = (index: number) => { setAutoplay(false); setActive(index); };

  return (
    <section id="bots" aria-labelledby="crew-heading" className="crew relative isolate scroll-mt-8 overflow-hidden py-20 sm:py-28">
      <div className={marketingWidth}>
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#dfe4e1] bg-[#f4f6f5] px-3 py-1 text-xs font-semibold text-ink"><Sparkles size={13} />Meet the bots</p>
            <h2 id="crew-heading" className="m-0 max-w-[16ch] text-[clamp(32px,4.2vw,54px)] font-semibold leading-[1.06] tracking-[-.045em] text-ink">A crew that does the chasing for you.</h2>
          </div>
          <p className="m-0 max-w-[380px] text-[15px] leading-7 text-muted">Seven bots come with your workspace. Each has one job and its own way of working. They notice, act within the limits you set, tell you what happened, follow up, and hand over to a person when it matters.</p>
        </div>

        <div ref={stage} className="crew-stage relative overflow-hidden rounded-[28px] bg-[#ffeedd] p-4 sm:p-8">
          <span aria-hidden className="crew-glow pointer-events-none absolute -right-24 -top-24 size-[340px] rounded-full" />
          <div role="tablist" aria-label="The bots" className="relative grid grid-cols-4 gap-y-5 sm:grid-cols-7"
            onKeyDown={(event) => {
              const next = event.key === "ArrowRight" ? (active + 1) % crew.length : event.key === "ArrowLeft" ? (active + crew.length - 1) % crew.length : null;
              if (next === null) return;
              event.preventDefault(); choose(next); document.getElementById(`crew-tab-${next}`)?.focus();
            }}>
            {crew.map((bot, index) => {
              const on = index === active;
              return (
                <button key={bot.name} id={`crew-tab-${index}`} role="tab" type="button" aria-selected={on} aria-controls="crew-panel" tabIndex={on ? 0 : -1} onClick={() => choose(index)}
                  className="bot-card crew-member group relative grid justify-items-center gap-1.5 rounded-2xl border-0 bg-transparent px-1 pb-2 pt-3 text-center" data-on={on || undefined}>
                  <span className="crew-lift relative grid place-items-center">
                    <span key={on ? `on-${active}` : "off"} className="inline-grid"><BotFace persona={bot.persona} mood={on ? "happy" : bot.rest ?? "idle"} size={on ? 78 : 62} delay={index * 0.45} /></span>
                    <span aria-hidden className="crew-shadow" />
                  </span>
                  <strong className={`mt-1 text-[15px] font-semibold tracking-[-.01em] transition-colors ${on ? "text-ink" : "text-copy"}`}>{bot.name}</strong>
                  <span className={`text-[11.5px] leading-4 transition-colors ${on ? "font-semibold text-ink" : "text-muted"}`}>{bot.role}</span>
                </button>
              );
            })}
          </div>
          {autoplay && seen && <span aria-hidden className="relative mx-auto mt-3 block h-1 w-28 overflow-hidden rounded-full bg-[#f5d5b8]"><span key={active} className="crew-timer block h-full rounded-full bg-brand-500" /></span>}

          <div id="crew-panel" role="tabpanel" aria-labelledby={`crew-tab-${active}`} className="relative mt-6 grid gap-4 lg:grid-cols-[1fr_1.08fr]">
            <div key={`say-${active}`} className="grid content-start gap-4">
              <div className="crew-bubble sc-in relative rounded-[22px] rounded-tl-md bg-white p-5 shadow-[0_24px_50px_-30px_rgba(124,47,18,.55)] sm:p-6" style={at(0.05)}>
                <p className="m-0 mb-2 text-[12px] font-semibold uppercase tracking-[.12em] text-ink">{member.name} says</p>
                <p className="crew-type m-0 text-[clamp(18px,1.9vw,23px)] font-medium leading-[1.4] tracking-[-.015em] text-ink">“{member.says}”</p>
              </div>
              <div className="sc-in flex flex-wrap gap-2" style={at(0.35)}>
                <span className="rounded-full bg-white/80 px-3 py-1.5 text-[12.5px] text-copy"><strong className="font-semibold text-ink">Personality:</strong> {member.personality}</span>
                <span className="rounded-full bg-white/80 px-3 py-1.5 text-[12.5px] text-copy"><strong className="font-semibold text-ink">Works:</strong> {member.when}</span>
              </div>
              <p className="sc-in m-0 text-[12.5px] leading-5 text-[#7a4a2a]" style={at(0.5)}>Every bot starts on <strong className="font-semibold">Suggests</strong>, where it only tells you what it found. Switch it to <strong className="font-semibold">Acts</strong> when you trust it with the steps marked <strong className="font-semibold">When it Acts</strong>.</p>
            </div>

            <div key={`job-${active}`} className="overflow-hidden rounded-[22px] border border-white bg-white shadow-[0_30px_60px_-34px_rgba(31,33,36,.5)]">
              <div className="flex items-center gap-2.5 border-b border-line bg-[#fbf8f5] px-4 py-3">
                <BotFace persona={member.persona} mood="working" size={26} follow={false} />
                <strong className="text-[13px] font-semibold text-ink">{member.name} is working</strong>
                <span className="sage-dots ml-1 inline-flex gap-0.5" aria-hidden><i className="size-1 rounded-full bg-brand-500" /><i className="size-1 rounded-full bg-brand-500" /><i className="size-1 rounded-full bg-brand-500" /></span>
                <span className="ml-auto text-[11px] text-muted">{member.when}</span>
              </div>
              <ol className="m-0 grid list-none gap-2 p-3.5 sm:p-4">
                {member.steps.map((step, row) => (
                  <li key={step.title} className="sc-in flex items-center gap-3 rounded-xl border border-line bg-white px-3.5 py-2.5" style={at(0.2 + row * 0.55)}>
                    <span className="relative grid size-6 shrink-0 place-items-center rounded-full border-2 border-[#ecdcd0]"><span className="sc-pop absolute -inset-0.5 grid place-items-center rounded-full bg-[#16815e] text-[#fff]" style={at(0.55 + row * 0.55)}><Check size={13} /></span></span>
                    <span className="min-w-0 flex-1 leading-4"><strong className="block text-[13px] font-semibold text-ink">{step.title}</strong><span className="text-[11.5px] text-muted">{step.detail}</span></span>
                    {step.acts && <span className="shrink-0 rounded-full bg-[#f4f6f5] px-2 py-0.5 text-[10.5px] font-semibold text-ink">When it Acts</span>}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <article className="rounded-[22px] border border-line bg-white p-6">
            <h3 className="m-0 text-[18px] font-semibold tracking-[-.02em] text-ink">The whole job, not just an alert</h3>
            <p className="m-0 mt-2 text-[13.5px] leading-6 text-muted">A bot doesn't stop at telling you something is wrong. It sees the job through, and brings in a person when it should.</p>
            <ol className="crew-loop m-0 mt-5 flex list-none flex-wrap gap-1.5 p-0">
              {loop.map(([Icon, label], index) => <li key={label} className="inline-flex items-center gap-1.5 rounded-full bg-canvas px-2.5 py-1.5 text-[12px] font-medium text-ink" style={{ "--i": index } as CSSProperties}><Icon size={13} className="text-ink" />{label}</li>)}
            </ol>
          </article>
          <article className="rounded-[22px] border border-line bg-white p-6">
            <div className="flex items-start justify-between gap-3">
              <h3 className="m-0 text-[18px] font-semibold tracking-[-.02em] text-ink">Make your own</h3>
              <span className="-mt-1"><ShapeShifter /></span>
            </div>
            <p className="m-0 mt-1 text-[13.5px] leading-6 text-muted">Describe the job in plain words, choose when it runs or what sets it off, and give it a face: seven shapes, nine colours.</p>
          </article>
          <article className="rounded-[22px] border border-line bg-white p-6">
            <h3 className="m-0 text-[18px] font-semibold tracking-[-.02em] text-ink">You stay in charge</h3>
            <p className="m-0 mt-2 text-[13.5px] leading-6 text-muted">Pause any bot, rename it, change its hours, and see what it did on every run. Anything it can't settle comes to a person.</p>
            <button type="button" onClick={onGetStarted} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-full bg-pine-900 px-4 text-[13px] font-semibold text-[#fff] transition-transform hover:-translate-y-0.5"><UserRound size={15} />Meet them in the workspace<ArrowUpRight size={15} /></button>
          </article>
        </div>
      </div>
    </section>
  );
}
