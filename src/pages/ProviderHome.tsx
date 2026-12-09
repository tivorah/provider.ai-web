import {
  ArrowRight, ArrowUpRight, CalendarDays, Check, CheckCheck, CircleDollarSign, ClipboardCheck,
  FileText, PlayCircle, Plus, RotateCcw, ShieldCheck, Sparkles, UserRoundCheck, UsersRound, Zap, type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { CountUp } from "../components/CountUp";
import { PublicShell, marketingWidth, marketingAction } from "../components/PublicShell";
import { MeetTheCrew } from "./MeetTheCrew";
import { Pricing } from "./Pricing";

type Destination = "about" | "ndis" | "ai" | "sage" | "security" | "contact" | "privacy" | "terms";
const wrap = marketingWidth;
const primary = marketingAction;
const heading = "text-[clamp(32px,4.2vw,54px)] font-semibold leading-[1.06] tracking-[-.045em] text-ink";
const eyebrow = "mb-4 inline-flex items-center gap-2 rounded-full border border-pine-200 bg-pine-50 px-3 py-1 text-xs font-medium text-pine-800";

const journey: { label: string; title: string; description: string; icon: LucideIcon; records: string[]; next: string; path: string; points: [string, string][] }[] = [
  { label: "Onboarding", title: "Set your provider up from the start.", description: "Bring your organisation, services and team into one workspace. Set up access and the initial records your team needs before the first shift.", icon: ClipboardCheck, records: ["Organisation & services", "Team invitations & access", "Initial participant records"], next: "Bring your people into the workspace", path: "settings", points: [["Your organisation, once.", "Name, ABN, time zone and the services you deliver are set up in one place and used everywhere else."], ["The right access for each role.", "Invite owners, coordinators, finance and support workers. Each person sees only what their role needs."], ["Start with your real records.", "Add participants and staff before the first shift, so the roster has people to work with from day one."]] },
  { label: "Participant", title: "Start with the person.", description: "Bring the participant’s plan, goals, support needs and agreement into one record.", icon: UsersRound, records: ["Participant profile", "Plan & support goals", "Service agreement"], next: "Plan the right support", path: "participants", points: [["One record per person.", "Contact details, alerts and communication preferences sit beside the NDIS plan, its dates and its budget."], ["Agreements and documents attached.", "Service agreements, assessments and reports are filed against the participant, not in someone’s inbox."], ["History your team can follow.", "Case notes and a timeline show what changed, when, and who recorded it."]] },
  { label: "Roster", title: "Put support in place.", description: "See the participant, assigned worker and shift details together so your team can review the plan.", icon: CalendarDays, records: ["Participant & location", "Worker availability", "Scheduled support"], next: "Review the shift", path: "roster", points: [["See the whole week.", "Shifts by worker or in a table, with status on every card: draft, published, in progress, completed or cancelled."], ["Move work by hand.", "Drag a shift to another worker or day, stretch it to change the time, and see clashes before you publish."], ["Open shifts, filled faster.", "Unassigned shifts stay visible, and Sage can suggest who is free and suitable. You approve every change."]] },
  { label: "Delivery", title: "Keep the detail with the day.", description: "Bring notes and delivered support into the same operational picture for your team to review.", icon: ClipboardCheck, records: ["Shift details", "Support notes", "Timesheet review"], next: "Review the delivery record", path: "shifts", points: [["Clock in, clock out.", "Support workers record the start and end of each shift, so delivered hours match what was planned."], ["Notes written on the day.", "A short note is captured at completion, while the detail is fresh, and stays with the shift."], ["Exceptions stand out.", "Late starts, missed clock-outs and cancelled visits are flagged for a coordinator to review."]] },
  { label: "Finance", title: "Make the work visible.", description: "Review timesheets, invoices and claims alongside the service information your team needs.", icon: CircleDollarSign, records: ["Timesheet approval", "Invoice details", "Export & reconciliation"], next: "Open the finance workspace", path: "finance", points: [["From shift to invoice.", "Completed shifts flow into timesheets and invoices, so nobody re-types hours into a spreadsheet."], ["Review before anything is sent.", "Check each invoice against the service delivered, approve it, and see what is still outstanding."], ["Works with your accounts.", "Approved invoices can go to Xero, which stays your accounting system of record."]] },
  { label: "Evidence", title: "Know where the record lives.", description: "Give your team a clearer place to review documents, exceptions and the evidence behind their work.", icon: ShieldCheck, records: ["Supporting documents", "Quality review", "Activity history"], next: "Review the evidence", path: "compliance", points: [["Credentials that don’t lapse quietly.", "Screening checks, first aid and other expiry dates are tracked, with a warning before they run out."], ["Documents where you expect them.", "Supporting documents live with the participant or worker they belong to."], ["A trail of who did what.", "Important actions are recorded, so you can answer an auditor’s question without reconstructing the past."]] },
];
const modules: { number: string; title: string; icon: LucideIcon; description: string; details: string }[] = [
  { number: "01", title: "Provider onboarding", icon: ClipboardCheck, description: "Start with a properly organised workspace.", details: "Bring your organisation, services, team access and initial records together before the first shift." },
  { number: "02", title: "Participants", icon: UsersRound, description: "Keep every participant’s information together.", details: "Profiles, plans, goals, service agreements and support needs, without searching across separate records." },
  { number: "03", title: "Workforce & roster", icon: CalendarDays, description: "Get your people ready for the day.", details: "Worker records, credentials, availability, recruitment and your daily service schedule." },
  { number: "04", title: "Finance", icon: CircleDollarSign, description: "Keep delivery, billing and payroll in view.", details: "Review timesheets, prepare payroll, track invoices and manage claim work alongside your services." },
  { number: "05", title: "Quality & evidence", icon: ShieldCheck, description: "See what needs attention before it gets lost.", details: "Incidents, compliance tasks, supporting documents and evidence behind everyday work." },
  { number: "06", title: "Reports & administration", icon: FileText, description: "Understand and manage your operation.", details: "Operational reports, organisation settings, roles and access, with a clearer view of the details." },
];
const questions = [
  { question: "What does VivaWorkbench actually do?", answer: "VivaWorkbench brings participant records, workforce, rostering, finance and quality work into a shared workspace for NDIS providers. It helps your team find the context behind everyday work without jumping between separate spreadsheets and tools." },
  { question: "Who is it designed for?", answer: "Small and medium Australian NDIS providers, especially community participation and in-home support teams. Owners, service managers, roster coordinators, administrators and finance teams each have a role in the workspace." },
  { question: "Does it replace our accounting or payroll software?", answer: "VivaWorkbench is the operational workspace. Accounting and certified payroll systems remain responsible for their specialist work. Connection availability depends on what is configured and supported for your organisation." },
  { question: "What role does AI play?", answer: "VivaWorkbench includes Sage, an optional AI assistant that answers questions from the records your role can access and prepares routine roster changes as suggestions. A person reviews and applies every change Sage suggests, and it is not a source of legal, award or clinical advice. There are also bots for routine jobs such as filling open shifts or chasing timesheets. Each starts by only reporting what it finds; you choose which ones may act, and anything they cannot settle goes to a person. Demo environments use illustrative AI behaviour." },
  { question: "How is the price worked out?", answer: "You pay for each staff member with a sign-in to your business: support workers, coordinators, office staff and casuals, with a minimum of three. Participants are unlimited on every plan. Each plan includes AI credits for every staff member, and you can buy more if you need them. Every plan starts with 30 days free and no card, and paying yearly gives you two months free." },
  { question: "Can I try it before using it with my team?", answer: "You can explore the current workspace and its available workflows. Demo environments use fictional records and are clearly labelled. A production rollout requires the relevant data, permissions and operational controls to be configured." },
];

/** Fades content up the first time it scrolls into view. Content stays visible without JavaScript or when motion is reduced. */
export function Reveal({ children, className = "", delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    node.dataset.reveal = "pending";
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { node.dataset.reveal = "in"; observer.disconnect(); } }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return <div ref={ref} className={`reveal ${className}`} style={delay ? { transitionDelay: `${delay}ms` } : undefined}>{children}</div>;
}

const capabilities = ["Participants", "Rostering", "Workforce", "Recruitment", "Accounting & payroll", "Compliance", "Reports", "Sage assistant", "Bots", "Roles & access", "Service agreements"];

/** Small illustrative interface sketches for the feature grid. Decorative; the real product is shown in the hero. */
const sketches: Record<string, ReactNode> = {
  "03": (
    <div className="grid grid-cols-5 gap-1.5">
      {[["h-14 bg-[#e3e6e4]", "h-9 bg-[#cfe6f6] mt-2"], ["h-9 bg-[#d5efe3]", "h-16 bg-[#eceeed] mt-2"], ["h-20 bg-[#cfe6f6]"], ["h-10 bg-[#fdebd5] border border-dashed border-[#e29743]", "h-12 bg-[#d5efe3] mt-2"], ["h-16 bg-[#e3e6e4]", "h-7 bg-[#e9defa] mt-2"]].map((column, index) => (
        <div key={index} className="rounded-lg bg-white/70 p-1.5">{column.map((block, row) => <span key={row} className={`sketch-block block rounded-md ${block}`} style={{ animationDelay: `${(index * 2 + row) * 90}ms` }} />)}</div>
      ))}
    </div>
  ),
  "02": (
    <div className="grid gap-2">
      {[["EC", "Ethan Carter", "Plan managed"], ["GM", "Grace Martin", "Agency managed"], ["IW", "Isla Wilson", "Self managed"]].map(([mark, name, plan]) => (
        <div key={name} className="flex items-center gap-3 rounded-xl bg-white p-2.5 shadow-[0_1px_2px_rgba(16,24,40,.05)]"><span className="grid size-8 place-items-center rounded-full bg-[#eceeed] text-[10px] font-semibold text-ink">{mark}</span><span className="flex-1 text-xs font-medium text-ink">{name}<span className="block font-normal text-muted">{plan}</span></span><span className="rounded-full bg-[#e3f5ec] px-2 py-0.5 text-[10px] font-medium text-[#16815e]">Active</span></div>
      ))}
    </div>
  ),
  "04": (
    <div className="flex h-[120px] items-end gap-2.5 rounded-xl bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,.05)]">
      {[38, 56, 44, 72, 60, 88].map((height, index) => <span key={index} className={`bar-rise flex-1 rounded-t-[4px] ${index === 5 ? "bg-brand-500" : "bg-[#cfe6f6]"}`} style={{ height: `${height}%`, animationDelay: `${index * 70}ms` }} />)}
    </div>
  ),
  "05": (
    <div className="grid gap-2">
      {["Worker screening current", "Service agreement signed", "Incident review recorded"].map((item, index) => (
        <div key={item} className="flex items-center gap-2.5 rounded-xl bg-white p-2.5 text-xs text-ink shadow-[0_1px_2px_rgba(16,24,40,.05)]"><span className={`grid size-5 place-items-center rounded-full ${index === 2 ? "border border-dashed border-[#aab3ae] text-brand-600" : "bg-[#16815e] text-white"}`}>{index === 2 ? <Plus size={11} /> : <Check size={11} />}</span>{item}</div>
      ))}
    </div>
  ),
  "01": (
    <div className="rounded-xl bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,.05)]">
      <div className="mb-3 flex justify-between text-[11px] text-muted"><span>Workspace setup</span><span className="font-medium text-ink">3 of 4</span></div>
      <div className="h-2 overflow-hidden rounded-full bg-[#ebf0ed]"><span className="bar-grow block h-full w-3/4 rounded-full bg-brand-500" /></div>
      <div className="mt-3 flex gap-1.5">{["Organisation", "Services", "Team", "Records"].map((step, index) => <span key={step} className={`flex-1 rounded-md px-1.5 py-1 text-center text-[10px] ${index < 3 ? "bg-[#f4f6f5] text-ink" : "bg-[#f1f5f3] text-muted"}`}>{step}</span>)}</div>
    </div>
  ),
  "06": (
    <div className="grid grid-cols-2 gap-2">
      {[["Owner", "Full access"], ["Roster coordinator", "Roster · People"], ["Finance officer", "Finance · Reports"], ["Auditor", "Read only"]].map(([role, access]) => (
        <div key={role} className="rounded-xl bg-white p-2.5 shadow-[0_1px_2px_rgba(16,24,40,.05)]"><span className="block text-[11px] font-medium text-ink">{role}</span><span className="text-[10px] text-muted">{access}</span></div>
      ))}
    </div>
  ),
};
const tints: Record<string, string> = { "01": "bg-[#fff6ee]", "02": "bg-[#f4f6f1]", "03": "bg-[#e9faf5]", "04": "bg-[#eef6fc]", "05": "bg-[#eef8f3]", "06": "bg-[#f5f1fb]" };
const spans: Record<string, string> = { "03": "lg:col-span-2", "04": "lg:col-span-2", "06": "lg:col-span-2" };
const order = ["03", "02", "01", "04", "05", "06"];

const panelTones = {
  sky: { surface: "bg-[#eef1f5]", eyebrow: "text-[#4b5463]" },
  lilac: { surface: "bg-[#ffeedd]", eyebrow: "text-ink" },
  lime: { surface: "bg-[#faf3d6]", eyebrow: "text-[#8a6a12]" },
  cream: { surface: "bg-[#ffeedd]", eyebrow: "text-ink" },
  mint: { surface: "bg-[#2d3441]", eyebrow: "text-[#fff]" },
} as const;

/** A large rounded colour panel: capital-letter label, bold heading, copy and an arrow link. */
function PanelCopy({ tone, eyebrow, title, copy, link, onClick }: { tone: keyof typeof panelTones; eyebrow: string; title: string; copy: string; link: string; onClick: () => void }) {
  return (
    <div className="flex flex-col p-8 sm:p-12">
      <p className={`m-0 text-[13px] font-semibold uppercase tracking-[.14em] ${panelTones[tone].eyebrow}`}>{eyebrow}</p>
      <h3 className="mb-0 mt-6 max-w-[14ch] text-[clamp(30px,3.6vw,48px)] font-semibold leading-[1.05] tracking-[-.04em] text-ink">{title}</h3>
      <p className="mb-0 mt-5 max-w-[440px] text-[17px] leading-7 text-copy">{copy}</p>
      <button onClick={onClick} className="group mt-auto inline-flex w-fit items-center gap-2.5 border-0 bg-transparent pt-10 text-[17px] font-medium text-ink">{link}<span className="grid size-7 place-items-center rounded-full border-[1.5px] border-brand-700 transition-all group-hover:translate-x-1 group-hover:bg-brand-700 group-hover:text-[#fff]"><ArrowRight size={15} /></span></button>
    </div>
  );
}

const marqueeWords = ["Participants", "Rostering", "Workforce", "Finance", "Quality", "Reports"];

const at = (seconds: number, extra?: CSSProperties) => ({ "--d": `${seconds}s`, ...extra } as CSSProperties);
const sceneRow = "flex items-center gap-3 rounded-xl border border-line bg-white px-3.5 py-2.5";
const chip = "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap";

/** A circle that fills with a tick at a given moment. */
function Tick({ when }: { when: number }) {
  return <span className="relative grid size-6 shrink-0 place-items-center rounded-full border-2 border-[#dce3df]"><span className="sc-pop absolute -inset-0.5 grid place-items-center rounded-full bg-[#16815e] text-[#fff]" style={at(when)}><Check size={13} /></span></span>;
}
/** One label replaced by another at a given moment (for example Draft, then Approved). */
function Swap({ when, from, to }: { when: number; from: ReactNode; to: ReactNode }) {
  return <span className="inline-grid justify-items-end [&>*]:col-start-1 [&>*]:row-start-1"><span className="sc-out" style={at(when)}>{from}</span><span className="sc-fade" style={at(when + 0.25)}>{to}</span></span>;
}

/**
 * A small animated view of the product for each stage of the journey. Each one plays once when its
 * stage is shown and rests on its final state, which is also what people who prefer reduced motion see.
 */
function JourneyScene({ index }: { index: number }) {
  if (index === 0) return (
    <div className="grid gap-2.5">
      <div className="flex items-center justify-between"><strong className="text-[14px] font-semibold text-ink">Set up Harbour Care</strong><span className="text-[11px] text-muted">4 steps</span></div>
      <div className="h-1.5 overflow-hidden rounded-full bg-[#eef2f0]"><span className="sc-grow block h-full rounded-full bg-brand-600" style={at(0.6, { animationDuration: "3.2s" })} /></div>
      {[["Organisation details", "ABN, time zone and contact"], ["Services you deliver", "Daily living · Community access · SIL"], ["Invite your team", "5 invitations sent"], ["Bring in participants", "32 records added"]].map(([title, detail], row) => (
        <div key={title} className={`${sceneRow} sc-in`} style={at(0.15 + row * 0.12)}><Tick when={0.9 + row * 0.8} /><div className="min-w-0 flex-1 leading-4"><strong className="block text-[12.5px] font-semibold text-ink">{title}</strong><span className="text-[11px] text-muted">{detail}</span></div>
          {row === 2 && <span className="flex -space-x-1.5">{[["AW", "bg-[#fee1c9] text-[#b5430a]"], ["EC", "bg-[#dbeafe] text-[#1a5f9c]"], ["LS", "bg-[#e3f5ec] text-[#16815e]"]].map(([initials, tone], person) => <span key={initials} className={`sc-pop grid size-6 place-items-center rounded-full border-2 border-white text-[9px] font-bold ${tone}`} style={at(2.7 + person * 0.18)}>{initials}</span>)}</span>}
        </div>
      ))}
    </div>
  );
  if (index === 1) return (
    <div className="grid gap-3">
      <div className="sc-in flex items-center gap-3" style={at(0.15)}><span className="grid size-11 place-items-center rounded-full bg-[#fee1c9] text-[13px] font-bold text-[#b5430a]">MC</span><div className="min-w-0 flex-1 leading-4"><strong className="block text-[14px] font-semibold text-ink">Mia Chen</strong><span className="text-[11px] text-muted">Participant · Parramatta, NSW</span></div><span className={`${chip} bg-[#e3f5ec] text-[#16815e]`}>Active</span></div>
      <div className="sc-in rounded-xl border border-line p-3.5" style={at(0.35)}>
        <div className="mb-2 flex items-baseline justify-between"><span className="text-[11px] font-medium text-muted">Plan budget · ends 30 Jun</span><strong className="text-[12.5px] font-semibold text-ink"><CountUp value="$48,200" duration={1600} /> <span className="font-normal text-muted">of $84,000</span></strong></div>
        <div className="h-2 overflow-hidden rounded-full bg-[#eef2f0]"><span className="sc-grow block h-full w-[57%] rounded-full bg-brand-600" style={at(0.7, { animationDuration: "1.5s" })} /></div>
      </div>
      <div className="sc-in" style={at(0.55)}><span className="mb-1.5 block text-[11px] font-medium text-muted">Goals</span><div className="flex flex-wrap gap-1.5">{["Travel independently", "Join a social group", "Cook three meals a week"].map((goal, item) => <span key={goal} className={`${chip} sc-pop bg-[#f1f5f3] py-1 text-[11px] font-medium text-ink`} style={at(1.5 + item * 0.3)}>{goal}</span>)}</div></div>
      <div className={`${sceneRow} sc-in`} style={at(0.75)}><FileText size={16} className="shrink-0 text-muted" /><span className="min-w-0 flex-1 text-[12.5px] font-medium text-ink">Service agreement</span><Swap when={2.9} from={<span className={`${chip} bg-[#fff3d6] text-[#8a5a00]`}>Awaiting signature</span>} to={<span className={`${chip} bg-[#e3f5ec] text-[#16815e]`}><Check size={11} />Signed</span>} /></div>
    </div>
  );
  if (index === 2) {
    const days = ["Mon", "Tue", "Wed", "Thu"];
    const block = "grid h-9 place-items-center rounded-lg text-[10.5px] font-semibold";
    const empty = <span className="h-9 rounded-lg bg-[#f6f8f7]" />;
    const filled = (time: string) => <span className={`${block} bg-brand-600 text-[#fff]`}>{time}</span>;
    return (
      <div className="grid gap-3">
        <div className="flex items-center justify-between"><strong className="text-[14px] font-semibold text-ink">This week</strong><Swap when={3.3} from={<span className={`${chip} bg-[#e3f0fa] text-[#1a5f9c]`}>1 open shift</span>} to={<span className={`${chip} bg-[#e3f5ec] text-[#16815e]`}><Check size={11} />All shifts covered</span>} /></div>
        <div className="sc-in grid grid-cols-[64px_repeat(4,1fr)] items-center gap-x-1.5 gap-y-2 text-[11px]" style={at(0.2)}>
          <span />{days.map((day) => <span key={day} className="text-center font-medium text-muted">{day}</span>)}
          <span className="font-medium text-ink">Ava W.</span>{filled("8:00")}<span className="relative h-9"><span className={`sc-assign absolute inset-0 ${block} border border-brand-600 bg-brand-600 text-[#fff]`} style={at(2.4)}>9:00</span></span>{filled("1:00")}{empty}
          <span className="font-medium text-ink">Ethan C.</span>{empty}{filled("2:00")}{empty}{filled("9:30")}
          <span className="font-medium text-[#1a5f9c]">Open</span>{empty}<span className="h-9 rounded-lg border border-dashed border-[#9cc6e6]" />{empty}{empty}
        </div>
        <div className="sc-in flex items-center gap-2.5 rounded-xl bg-[#f4f6f5] px-3.5 py-2.5" style={at(1.4)}><Sparkles size={15} className="shrink-0 text-ink" /><span className="min-w-0 flex-1 text-[12px] leading-4 text-ink"><strong className="font-semibold">Sage:</strong> Ava is free Tuesday 9:00 and knows this participant.</span><span className="sc-pop rounded-full bg-brand-600 px-2.5 py-1 text-[10.5px] font-semibold text-[#fff]" style={at(1.9)}>Apply</span></div>
      </div>
    );
  }
  if (index === 3) return (
    <div className="grid gap-3">
      <div className="sc-in flex items-center gap-3" style={at(0.15)}><span className="grid size-10 place-items-center rounded-xl bg-[#f4f6f5] text-ink"><CalendarDays size={18} /></span><div className="min-w-0 flex-1 leading-4"><strong className="block text-[13.5px] font-semibold text-ink">Community access · Mia Chen</strong><span className="text-[11px] text-muted">Today · 9:00 am – 12:00 pm · Ava Williams</span></div><Swap when={2.7} from={<span className={`${chip} bg-[#fff3d6] text-[#8a5a00]`}>In progress</span>} to={<span className={`${chip} bg-[#e3f5ec] text-[#16815e]`}><Check size={11} />Completed</span>} /></div>
      <div className="sc-in grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-xl border border-line px-3.5 py-3" style={at(0.35)}>
        <span className="flex items-center gap-2 text-[11.5px] font-medium text-ink"><Tick when={0.9} />In 8:58 am</span>
        <span className="h-1.5 overflow-hidden rounded-full bg-[#eef2f0]"><span className="sc-grow block h-full rounded-full bg-[#16815e]" style={at(1.2, { animationDuration: "1.4s" })} /></span>
        <span className="flex items-center gap-2 text-[11.5px] font-medium text-ink">Out 12:02 pm<Tick when={2.6} /></span>
      </div>
      <div className="sc-in rounded-xl border border-line p-3.5" style={at(0.55)}>
        <span className="mb-1.5 block text-[11px] font-medium text-muted">Shift note</span>
        <p className="m-0 text-[12.5px] leading-5 text-ink"><span className="sc-type block" style={at(3.1)}>Mia chose the library today and borrowed</span><span className="sc-type block" style={at(4.3)}>two books. Caught the bus home. No incidents.</span></p>
      </div>
      <div className="sc-in flex items-center justify-between text-[11.5px] text-muted" style={at(5.6)}><span>3 h 4 min delivered</span><span className="font-medium text-[#16815e]">Ready for timesheet</span></div>
    </div>
  );
  if (index === 4) return (
    <div className="grid gap-2.5">
      <div className="flex items-center justify-between"><strong className="text-[14px] font-semibold text-ink">Invoices to review</strong><span className="text-[11px] text-muted">This fortnight</span></div>
      {[["INV-1042", "Mia Chen", "$1,240.00"], ["INV-1043", "Leo Park", "$860.00"], ["INV-1044", "Ruby Tan", "$2,115.00"]].map(([number, name, amount], row) => (
        <div key={number} className={`${sceneRow} sc-in`} style={at(0.15 + row * 0.12)}><div className="min-w-0 flex-1 leading-4"><strong className="block text-[12.5px] font-semibold text-ink">{name}</strong><span className="text-[11px] text-muted">{number} · 6 shifts</span></div><span className="text-[12.5px] font-semibold tabular-nums text-ink">{amount}</span><Swap when={1.3 + row * 0.7} from={<span className={`${chip} bg-[#f1f5f3] text-muted`}>Draft</span>} to={<span className={`${chip} bg-[#e3f5ec] text-[#16815e]`}><Check size={11} />Approved</span>} /></div>
      ))}
      <div className="sc-in mt-1 flex items-center justify-between gap-3 rounded-xl bg-pine-900 px-4 py-3" style={at(3.5)}><div className="leading-4"><span className="block text-[11px] text-[#fff]/65">Approved total</span><strong className="text-[17px] font-semibold tabular-nums text-[#fff]"><CountUp value="$4,215.00" duration={1400} /></strong></div><span className="sc-pop inline-flex items-center gap-1.5 rounded-full bg-brand-600 px-3 py-1.5 text-[11.5px] font-semibold text-[#fff]" style={at(4.3)}>Send to Xero<ArrowRight size={13} /></span></div>
    </div>
  );
  return (
    <div className="grid gap-2.5">
      <div className="sc-in flex items-center gap-3.5 rounded-xl border border-line p-3.5" style={at(0.15)}>
        <svg viewBox="0 0 48 48" className="size-12 shrink-0 -rotate-90"><circle cx="24" cy="24" r="20" fill="none" stroke="#e8ecea" strokeWidth="5" /><circle className="ring-draw" cx="24" cy="24" r="20" fill="none" stroke="#16815e" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${0.96 * 125.66} 125.66`} style={{ "--ring-length": 125.66, animationDelay: ".5s" } as CSSProperties} /></svg>
        <div className="leading-4"><strong className="block text-[18px] font-semibold leading-6 text-ink"><CountUp value="96%" duration={1400} /></strong><span className="text-[11px] text-muted">of team credentials are current</span></div>
      </div>
      {[["Working With Children Check", "Liam Smith", "warn", "Expires in 7 days"], ["First aid and CPR", "Ava Williams", "ok", "Current"], ["NDIS Worker Screening", "Ethan Carter", "ok", "Current"]].map(([title, person, tone, status], row) => (
        <div key={title} className={`${sceneRow} sc-in`} style={at(0.35 + row * 0.14)}><ShieldCheck size={16} className={`shrink-0 ${tone === "warn" ? "text-[#b36b00]" : "text-[#16815e]"}`} /><div className="min-w-0 flex-1 leading-4"><strong className="block truncate text-[12.5px] font-semibold text-ink">{title}</strong><span className="text-[11px] text-muted">{person}</span></div><span className={`${chip} sc-pop ${tone === "warn" ? "bg-[#fff3d6] text-[#8a5a00]" : "bg-[#e3f5ec] text-[#16815e]"}`} style={at(1.5 + row * 0.35)}>{status}</span></div>
      ))}
      <div className="mt-1 grid gap-1.5 border-t border-line pt-3 text-[11.5px] text-muted"><span className="sc-in flex justify-between" style={at(3)}><span><strong className="font-semibold text-ink">Olivia Williams</strong> approved 3 invoices</span><span>9:14 am</span></span><span className="sc-in flex justify-between" style={at(3.4)}><span><strong className="font-semibold text-ink">Ava Williams</strong> completed a shift</span><span>12:02 pm</span></span></div>
    </div>
  );
}

const heroTopics = ["Participants", "Staff", "Rosters", "Compliance", "Billing"];
const rise = (index: number) => ({ "--i": index } as CSSProperties);
const floating = (order: number, depth: number) => ({ "--order": order, "--depth": depth } as CSSProperties);
const heroCard = "on-light rounded-2xl bg-white p-3.5 shadow-[0_24px_48px_-16px_rgba(10,12,16,.6)]";

/**
 * The opening screen: a headline that builds word by word, then the product itself rising into view
 * with live-looking cards around it. The cards and the window follow the pointer slightly (fine pointers only).
 */
function Hero({ onGetStarted, onMeetSage }: { onGetStarted: () => void; onMeetSage: () => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const [topic, setTopic] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setTopic((current) => (current + 1) % heroTopics.length), 1500);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const node = stage.current;
    if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !window.matchMedia("(pointer: fine)").matches) return;
    let frame = 0;
    const move = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = node.getBoundingClientRect();
        const clamp = (value: number) => Math.max(-1, Math.min(1, value));
        node.style.setProperty("--px", clamp(((event.clientX - box.left) / box.width - 0.5) * 2).toFixed(3));
        node.style.setProperty("--py", clamp(((event.clientY - box.top) / box.height - 0.5) * 2).toFixed(3));
      });
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => { cancelAnimationFrame(frame); window.removeEventListener("pointermove", move); };
  }, []);

  return (
    <section className="hero-v3 relative isolate overflow-x-clip">
      <div aria-hidden className="hero-wash hero-dark"><span className="hero-ring hero-ring--a" /><span className="hero-ring hero-ring--b" /><span className="hero-ring hero-ring--c" /></div>
      <div className={`on-dark-accent ${wrap} pt-12 text-center sm:pt-16 lg:pt-20`}>
        <button onClick={onMeetSage} className="hero-pill group mx-auto inline-flex min-h-10 items-center gap-2.5 rounded-full border border-[#fff]/15 bg-[#fff]/[.07] py-1 pl-1.5 pr-4 text-[13.5px] text-[#fff]/90 transition-colors hover:bg-[#fff]/[.12]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-600 px-2.5 py-1 text-[12px] font-semibold text-[#fff]"><Sparkles size={12} />New</span>
          Meet Sage, your AI teammate
          <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
        </button>
        <h1 className="mx-auto mt-7 max-w-[1100px] text-center text-[clamp(40px,6.6vw,98px)]! font-semibold! leading-[1]! tracking-[-.055em]! [color:#fff]!">
          <span className="block">{["Run", "your", "NDIS", "business"].map((word, index) => <span key={word} className="word-rise" style={rise(index)}>{word}{index < 3 && "\u00a0"}</span>)}</span>
          <span className="mt-[.06em] block"><span className="word-rise" style={rise(4)}>from&nbsp;</span><span className="hero-slab word-rise" style={rise(5)}>one place.</span></span>
        </h1>
        <p className="hero-fade m-0 mx-auto mt-8 max-w-[640px] text-[clamp(16px,1.5vw,19px)] leading-8 text-[#fff]/80" style={rise(7)}>
          <span className="block text-[15px] font-medium text-[#fff] sm:text-[length:inherit]">{heroTopics.map((item, index) => <span key={item}><span className={`transition-colors duration-500 ${index === topic ? "text-brand-400" : ""}`}>{item}</span>{index < heroTopics.length - 1 ? <span className="text-[#fff]/35"> · </span> : "."}</span>)}</span>
          One workspace for your whole operation, so your team spends less time on admin and more time delivering care.
        </p>
        <div className="hero-fade mt-9 flex flex-wrap items-center justify-center gap-3" style={rise(9)}>
          <button onClick={onGetStarted} className="hero-cta inline-flex min-h-14 items-center gap-3 rounded-full bg-brand-600 px-8 text-[17px] font-semibold text-[#fff] transition-transform duration-200 hover:-translate-y-0.5 active:scale-[.98]">Explore the platform <ArrowUpRight size={19} /></button>
          <button onClick={() => document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth" })} className="inline-flex min-h-14 items-center gap-2.5 rounded-full border border-[#fff]/25 px-7 text-[17px] font-medium text-[#fff] transition-colors hover:bg-[#fff]/10"><PlayCircle size={19} />See how it works</button>
        </div>
        <ul className="hero-fade m-0 mt-7 hidden list-none flex-wrap justify-center sm:flex gap-x-6 gap-y-2 p-0 text-[13.5px] text-[#fff]/70" style={rise(11)}>{["One connected workspace", "Built around NDIS operations", "Room for your team to grow"].map((item) => <li key={item} className="inline-flex items-center gap-2"><span className="grid size-[18px] place-items-center rounded-full bg-[#fff]/20 text-[#fff]"><Check size={12} /></span>{item}</li>)}</ul>

        <div ref={stage} className="hero-stage relative isolate mx-auto mt-12 w-full max-w-[1080px] pb-10 text-left sm:mt-16">
          <span aria-hidden className="hero-sun hero-card absolute -right-[6%] -top-[10%] -z-10 size-[clamp(110px,19vw,270px)] rounded-full bg-brand-600" style={floating(0, -14)} />
          <span aria-hidden className="hero-card absolute -bottom-2 -left-[5%] -z-10 hidden size-40 rounded-full border-[14px] border-[#dfe4e1] lg:block" style={floating(0, -10)} />
          <div className="hero-stage-rise">
            <div className="hero-tilt overflow-hidden rounded-[18px] border border-[#fff]/50 bg-white shadow-[0_50px_90px_-40px_rgba(10,12,16,.75)] sm:rounded-[22px]">
              <div className="flex items-center gap-1.5 border-b border-line bg-[#f6f8f7] px-4 py-2.5"><i className="size-2.5 rounded-full bg-[#f3a6a0]" /><i className="size-2.5 rounded-full bg-[#f1d38a]" /><i className="size-2.5 rounded-full bg-[#9bd8b0]" /><span className="ml-3 truncate rounded-md bg-white px-3 py-1 text-[11px] text-muted">app.vivaworkbench.com · Harbour Care</span></div>
              <img src="/product/workspace.webp" alt="The VivaWorkbench workspace: today's shifts, workforce readiness, claims, roster and attention items in one dashboard." width="1440" height="1000" fetchPriority="high" className="block h-auto w-full" />
            </div>
          </div>

          <div aria-hidden className="hero-card absolute -left-6 top-[13%] hidden w-[232px] lg:block xl:-left-28" style={floating(1, 26)}><div className={`${heroCard} float-card float-card--a`}>
            <div className="flex items-center gap-2.5"><span className="grid size-9 place-items-center rounded-full bg-[#e3f5ec] text-[#16815e]"><Check size={16} /></span><div className="text-xs leading-4"><strong className="block text-[13px] font-semibold">Shift completed</strong><span className="text-muted">Ethan Carter · 8:00 am</span></div></div>
          </div></div>
          <div aria-hidden className="hero-card absolute -left-8 bottom-[24%] hidden w-[286px] lg:block xl:-left-36" style={floating(3, 40)}><div className={`${heroCard} float-card float-card--b`}>
            <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold text-ink"><Sparkles size={13} />Sage suggests</div>
            <div className="grid [&>*]:col-start-1 [&>*]:row-start-1">
              <div className="sage-dots flex items-center gap-1.5 self-center"><i /><i /><i /></div>
              <div className="sage-answer flex items-center gap-2.5"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#f4f6f5] text-ink"><UserRoundCheck size={16} /></span><div className="min-w-0 flex-1 text-xs leading-4"><strong className="block text-[13px] font-semibold">Assign Ava Williams</strong><span className="whitespace-nowrap text-muted">Open shift · Tue 9:00 am</span></div><span className="rounded-full bg-brand-600 px-2.5 py-1 text-[11px] font-semibold text-[#fff]">Apply</span></div>
            </div>
          </div></div>
          <div aria-hidden className="hero-card absolute -right-6 top-[24%] hidden w-[236px] lg:block xl:-right-28" style={floating(2, 34)}><div className={`${heroCard} float-card float-card--c`}>
            <div className="flex items-center gap-3">
              <svg viewBox="0 0 48 48" className="size-12 shrink-0 -rotate-90"><circle cx="24" cy="24" r="20" fill="none" stroke="#e8ecea" strokeWidth="5" /><circle className="ring-draw" cx="24" cy="24" r="20" fill="none" stroke="#16815e" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${0.71 * 125.66} 125.66`} style={{ "--ring-length": 125.66, animationDelay: "2s" } as CSSProperties} /></svg>
              <div className="text-xs leading-4"><strong className="block text-[20px] font-semibold leading-6 tracking-[-.02em]">71%</strong><span className="text-muted">Roster covered · 7 days</span></div>
            </div>
          </div></div>
          <div aria-hidden className="hero-card absolute -right-8 bottom-[18%] hidden w-[272px] lg:block xl:-right-32" style={floating(4, 22)}><div className={`${heroCard} float-card`}>
            <div className="flex items-center gap-2.5"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#fdecec] text-[#c2413b]"><ShieldCheck size={16} /></span><div className="min-w-0 flex-1 text-xs leading-4"><strong className="block whitespace-nowrap text-[13px] font-semibold">Credential expiring</strong><span className="whitespace-nowrap text-muted">Liam Smith · in 7 days</span></div><span className="rounded-full border border-line px-2.5 py-1 text-[11px] font-semibold">Review</span></div>
          </div></div>
        </div>
      </div>
    </section>
  );
}

export function ProviderHome({ onGetStarted, onSignIn, onNavigate }: {
  onGetStarted: () => void;
  onSignIn: () => void;
  onNavigate: (page: Destination) => void;
}) {
  const [activeStep, setActiveStep] = useState(0);
  const [autoplay, setAutoplay] = useState(true);
  const [replay, setReplay] = useState(0);
  const [question, setQuestion] = useState<number | null>(0);
  const step = journey[activeStep];
  const navigate = onNavigate;

  // Walk through the journey until the visitor takes over.
  useEffect(() => {
    if (!autoplay || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setActiveStep((current) => (current + 1) % journey.length), 8500);
    return () => window.clearInterval(timer);
  }, [autoplay]);
  const chooseStep = (index: number) => { setAutoplay(false); setActiveStep(index); };

  return <PublicShell onGetStarted={onGetStarted} onSignIn={onSignIn} onNavigate={page => page === "home" ? window.scrollTo({ top: 0, behavior: "smooth" }) : onNavigate(page)}>
      <Hero onGetStarted={onGetStarted} onMeetSage={() => navigate("sage")} />

      {/* What it covers */}
      <section className={`${wrap} flex flex-wrap items-center justify-between gap-6 py-12`}>
        <p className="m-0 text-[13px] font-semibold uppercase tracking-[.16em] text-muted">One workspace for</p>
        {/* A grid while the list would wrap (a divider would start the new line), dividers once it fits on one row. */}
        <ul className="m-0 grid w-full list-none grid-cols-2 gap-x-8 gap-y-3 p-0 text-[19px] font-semibold tracking-[-.02em] text-ink sm:grid-cols-3 lg:flex lg:w-auto lg:items-center">{["Participants", "Rostering", "Workforce", "Finance", "Quality"].map((item, index) => <li key={item} className={`flex items-center gap-8 ${index ? "lg:before:h-6 lg:before:w-px lg:before:bg-line lg:before:content-['']" : ""}`}>{item}</li>)}</ul>
      </section>

      {/* Statement */}
      <section id="product" className={`${wrap} scroll-mt-8 pb-16 pt-12 text-center sm:pb-20 sm:pt-20`}>
        <Reveal className="relative mx-auto w-fit">
          {[["-left-16 top-2", ""], ["-right-10 -top-4", ""], ["-left-28 bottom-6", ""], ["-right-24 bottom-2", ""]].map(([position], index) => <span key={index} aria-hidden className={`sparkle absolute hidden text-brand-400 sm:block ${position}`} style={{ animationDelay: `${index * 500}ms` }}>✦</span>)}
          <h2 className="m-0 text-[clamp(38px,5.6vw,76px)] font-semibold leading-[1.04] tracking-[-.045em] text-ink">Less admin. More care.</h2>
          <p className="m-0 mt-1 flex flex-wrap items-center justify-center gap-4 text-[clamp(38px,5.6vw,76px)] font-semibold leading-[1.04] tracking-[-.045em] text-brand-600">All together <span aria-hidden className="toggle-pill inline-flex h-[.62em] w-[1.15em] items-center rounded-full bg-[#eceeed] p-[.07em]"><span className="ml-auto grid aspect-square h-full place-items-center rounded-full bg-brand-600 text-[#fff]"><Zap className="size-[55%]" fill="currentColor" /></span></span></p>
        </Reveal>
      </section>

      {/* Feature panels */}
      <section className={`${wrap} grid gap-5 pb-20 sm:pb-28`}>
        <Reveal>
          <article className={`grid overflow-hidden rounded-[28px] md:grid-cols-[1fr_1.05fr] ${panelTones.sky.surface}`}>
            <PanelCopy tone="sky" eyebrow="Rostering" title="Plan the week on one board." copy="See every shift, who is assigned and what still needs a worker. Drag to move, stretch to extend, and publish when it’s ready." link="See the roster" onClick={onGetStarted} />
            <div aria-hidden className="relative min-h-[300px] self-end px-8 pt-6 md:px-0 md:pt-14"><div className="rounded-t-2xl bg-white p-5 shadow-[0_30px_60px_-30px_rgba(60,64,72,.55)] md:rounded-tr-none"><div className="mb-4 flex items-center justify-between"><span className="text-[13px] font-semibold text-ink">This week</span><span className="flex gap-1.5 text-[10px]"><i className="rounded-full bg-[#e3f5ec] px-2 py-0.5 not-italic text-[#16815e]">29 confirmed</i><i className="rounded-full bg-[#fbf3d9] px-2 py-0.5 not-italic text-[#8a6a12]">4 open</i></span></div>{sketches["03"]}</div></div>
          </article>
        </Reveal>
        <div className="grid gap-5 md:grid-cols-[.8fr_1.2fr]">
          <Reveal><div aria-hidden className={`flex h-full min-h-[340px] items-center rounded-[28px] p-8 ${panelTones.mint.surface}`}><div className="mx-auto w-full max-w-[340px] rotate-[-3deg] transition-transform duration-500 hover:rotate-0">{sketches["02"]}</div></div></Reveal>
          <Reveal delay={90}><article className={`h-full rounded-[28px] ${panelTones.lilac.surface}`}><PanelCopy tone="lilac" eyebrow="Participants" title="Start with the person." copy="Profiles, plans, goals, service agreements and support needs, without searching across separate records." link="Explore participants" onClick={onGetStarted} /></article></Reveal>
        </div>
        <Reveal>
          <article className={`grid overflow-hidden rounded-[28px] md:grid-cols-2 ${panelTones.lime.surface}`}>
            <PanelCopy tone="lime" eyebrow="Workforce" title="Get your people ready for the day." copy="Worker records, onboarding and recruitment, with each person’s week and next shift in view." link="Meet the workforce view" onClick={onGetStarted} />
            <div aria-hidden className="relative grid min-h-[340px] place-items-center p-8">
              {[["AW", "left-[10%] top-[14%]", "bg-[#fee1c9] text-[#b5430a]"], ["JH", "right-[12%] top-[10%]", "bg-[#dbeafe] text-[#1a5f9c]"], ["LS", "left-[6%] bottom-[18%]", "bg-[#ede9fe] text-[#6d3fb0]"], ["PS", "right-[8%] bottom-[14%]", "bg-[#fce7f3] text-[#a8326b]"], ["MR", "right-[36%] top-[4%]", "bg-[#fef3c7] text-[#8a6a12]"]].map(([mark, position, tone], index) => <span key={mark} className={`float-card absolute grid size-14 place-items-center rounded-full text-sm font-semibold shadow-[0_14px_30px_-14px_rgba(124,47,18,.6)] ${position} ${tone}`} style={{ animationDelay: `${index * -1.3}s` }}>{mark}</span>)}
              <div className="w-full max-w-[300px] rounded-2xl bg-white p-5 shadow-[0_30px_60px_-30px_rgba(124,47,18,.6)]"><div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-full bg-[#fee1c9] text-[13px] font-semibold text-[#b5430a]">AW</span><div className="text-xs leading-4"><strong className="block text-[14px] font-semibold text-ink">Ava Williams</strong><span className="text-muted">Senior Support Worker</span></div><span className="ml-auto rounded-full bg-[#e3f5ec] px-2 py-0.5 text-[10px] font-semibold text-[#16815e]">Active</span></div><div className="mt-4 flex items-end justify-between text-xs text-muted"><span><strong className="text-[22px] font-semibold tracking-[-.03em] text-ink">16h</strong> this week</span><span>6 shifts</span></div><span className="mt-2 block h-2 overflow-hidden rounded-full bg-[#ebf0ed]"><i className="bar-grow block h-full w-[42%] rounded-full bg-brand-500" /></span><p className="m-0 mt-3 rounded-lg bg-[#f4f7f5] px-3 py-2 text-[11px] text-copy">Next: Sat 11:30 am with Isla Wilson</p></div>
            </div>
          </article>
        </Reveal>
        <div className="grid gap-5 md:grid-cols-[1.2fr_.8fr]">
          <Reveal><article className={`h-full rounded-[28px] ${panelTones.cream.surface}`}><PanelCopy tone="cream" eyebrow="Finance" title="Keep delivery, billing and payroll in view." copy="Review timesheets, prepare payroll, track invoices and manage claim work alongside your services." link="Open the finance workspace" onClick={onGetStarted} /></article></Reveal>
          <Reveal delay={90}><div aria-hidden className={`relative flex h-full min-h-[340px] flex-col justify-center gap-0 overflow-hidden rounded-[28px] p-8 ${panelTones.sky.surface}`}>{sketches["04"]}<div className="relative mt-6"><div className="relative z-[3] flex items-center gap-3 rounded-2xl bg-white p-4 shadow-[0_20px_40px_-22px_rgba(60,64,72,.6)]"><span className="grid size-10 place-items-center rounded-xl bg-pine-900 text-[#fff]"><CircleDollarSign size={18} /></span><div className="text-xs leading-4"><strong className="block text-[14px] font-semibold text-ink">Invoice approved</strong><span className="text-muted">INV-2026-0814 is ready to send</span></div></div><span className="absolute inset-x-4 -bottom-2 z-[2] h-10 rounded-2xl bg-white/70" /><span className="absolute inset-x-8 -bottom-4 z-[1] h-10 rounded-2xl bg-white/40" /></div></div></Reveal>
        </div>
      </section>

      {/* Sage: dark section with a cut corner */}
      <section className="sage-dark relative isolate mt-6 text-[#fff]">
        <span aria-hidden className="absolute -top-px left-0 h-24 w-[24%] rounded-br-[80px] bg-canvas" />
        <div className={`${wrap} grid items-center gap-12 pb-16 pt-32 lg:grid-cols-2 lg:pb-20 lg:pt-36`}>
          <Reveal>
            <p className="m-0 mb-6 inline-flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.14em] text-accent-300"><Sparkles size={14} />Meet Sage, your assistant</p>
            <h2 className="max-w-[12ch] text-[clamp(38px,5.2vw,72px)]! font-semibold! leading-[1]! tracking-[-.045em]! [color:#fff]!">It prepares the work. You make the call.</h2>
            <p className="m-0 mt-6 max-w-[460px] text-[18px] leading-8 text-[#fff]/75">Ask about your roster, team or finance and get answers from the records your role can access. For routine jobs like filling open shifts, Sage suggests each change and a person applies it.</p>
            <button onClick={onGetStarted} className="mt-9 inline-flex min-h-14 items-center gap-3 rounded-xl bg-brand-500 px-7 text-[17px] font-semibold text-[#fff] transition-transform duration-200 hover:-translate-y-0.5 active:scale-[.98]">Try it in the workspace <ArrowUpRight size={19} /></button>
          </Reveal>
          <Reveal delay={120}>
            <div aria-hidden className="mx-auto grid max-w-[460px] gap-3">
              <div className="ml-auto max-w-[80%] rounded-2xl rounded-br-md bg-brand-500 px-4 py-3 text-[15px]">Fill the open shifts for next week</div>
              <div className="on-light max-w-[92%] rounded-2xl rounded-bl-md bg-white px-4 py-3.5 text-[14px] leading-6">Two shifts need a worker. I matched each to someone with no clash and the fewest hours that week.</div>
              {[["Assign Ava Williams", "Grace Martin · Tue 11:30 am"], ["Assign Jack Harris", "Jacob Walker · Sun 1:00 pm"]].map(([title, detail], index) => (
                <div key={title} className="on-light float-card flex items-center gap-3 rounded-2xl bg-white p-3.5" style={{ animationDelay: `${index * 700}ms` }}>
                  <span className="grid size-10 place-items-center rounded-xl bg-[#f4f6f5] text-ink"><UserRoundCheck size={17} /></span>
                  <div className="flex-1 text-xs leading-4"><strong className="block text-[14px] font-semibold">{title}</strong><span className="text-muted">{detail}</span></div>
                  <span className="rounded-lg bg-brand-600 px-3 py-1.5 text-[12px] font-semibold text-[#fff]">Apply</span>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
        <div className={`${wrap} grid gap-4 border-t border-[#fff]/10 pb-20 pt-10 md:grid-cols-3`}>
          {([[FileText, "Answers from your records", "Sage looks things up in your workspace before it answers. It doesn’t guess at names, times or amounts."], [CheckCheck, "Every change needs a person", "Roster changes arrive as suggestions. Nothing is saved until someone applies it."], [ShieldCheck, "Careful with sensitive detail", "NDIS numbers, contact details and case notes are never shared with the assistant."]] as [LucideIcon, string, string][]).map(([Icon, title, copy], index) => (
            <Reveal key={title} delay={index * 90}><article className="h-full rounded-[22px] border border-[#fff]/10 bg-[#fff]/[.04] p-7"><span className="grid size-11 place-items-center rounded-xl bg-[#fff]/10 text-accent-300"><Icon size={19} /></span><h3 className="mb-2 mt-6 text-[19px] font-semibold tracking-[-.02em] [color:#fff]!">{title}</h3><p className="m-0 text-[14px] leading-6 text-[#fff]/65">{copy}</p></article></Reveal>
          ))}
        </div>
      </section>

      {/* The bots, as characters */}
      <MeetTheCrew onGetStarted={onGetStarted} />

      {/* Journey */}
      <section id="how-it-works" className="scroll-mt-8 bg-white py-20 sm:py-28"><div className={wrap}>
        <Reveal className="mb-12 flex flex-wrap items-end justify-between gap-5">
          <div><p className={eyebrow}>Follow the work</p><h2 className={heading}>One journey. A clearer view.</h2></div>
          <p className="m-0 max-w-[340px] text-[14px] leading-6 text-muted">From onboarding to everyday operations: what each stage does, and what it looks like in the workspace.</p>
        </Reveal>
        <Reveal>
          <div role="tablist" aria-label="Care workflow" className="relative grid grid-cols-3 gap-y-6 lg:grid-cols-6">
            <span aria-hidden className="absolute left-[8.33%] right-[8.33%] top-[19px] hidden h-0.5 rounded-full bg-[#e5eae7] lg:block"><span className="block h-full rounded-full bg-brand-500 transition-[width] duration-500 ease-out" style={{ width: `${(activeStep / (journey.length - 1)) * 100}%` }} /></span>
            {journey.map((item, index) => <button role="tab" tabIndex={activeStep === index ? 0 : -1} onKeyDown={event => {
              const next = event.key === "ArrowRight" ? (index + 1) % journey.length : event.key === "ArrowLeft" ? (index + journey.length - 1) % journey.length : event.key === "Home" ? 0 : event.key === "End" ? journey.length - 1 : null;
              if (next !== null) { event.preventDefault(); chooseStep(next); document.getElementById(`workflow-tab-${next}`)?.focus(); }
            }} key={item.label} id={`workflow-tab-${index}`} aria-selected={activeStep === index} aria-controls="workflow-panel" onClick={() => chooseStep(index)} className="group relative grid justify-items-center gap-2.5 text-center">
              <span className={`relative z-[1] grid size-10 place-items-center rounded-full border-2 text-xs font-semibold transition-all duration-300 ${index < activeStep ? "border-pine-600 bg-pine-600 text-white" : index === activeStep ? "scale-110 border-pine-600 bg-white text-pine-700 shadow-[0_0_0_6px_rgba(45,52,65,.18)]" : "border-[#dce3df] bg-white text-muted group-hover:border-pine-300"}`}>{index < activeStep ? <Check size={15} /> : `0${index + 1}`}</span>
              <span className={`text-[13px] transition-colors ${index === activeStep ? "font-semibold text-ink" : "text-muted"}`}>{item.label}</span>
            </button>)}
          </div>
          <div id="workflow-panel" role="tabpanel" aria-labelledby={`workflow-tab-${activeStep}`} className="mt-8 grid overflow-hidden rounded-[24px] border border-line bg-canvas lg:grid-cols-[1fr_1.05fr]">
            <div key={`copy-${activeStep}`} className="step-in p-8 sm:p-12">
              <div className="mb-6 flex items-center gap-3"><span className="grid size-12 place-items-center rounded-2xl bg-white text-pine-700 shadow-[0_8px_20px_-10px_rgba(31,33,36,.4)]"><step.icon size={22} strokeWidth={1.6} /></span><span className="text-[12px] font-semibold uppercase tracking-[.14em] text-ink">Step {activeStep + 1} of {journey.length} · {step.label}</span></div>
              <h3 className="m-0 text-[clamp(26px,2.6vw,36px)] font-semibold leading-tight tracking-[-.035em] text-ink">{step.title}</h3>
              <p className="m-0 mt-4 max-w-[460px] text-[16px] leading-7 text-copy">{step.description}</p>
              <ul className="stagger m-0 mt-7 grid list-none gap-4 p-0">{step.points.map(([lead, detail]) => <li key={lead} className="grid grid-cols-[auto_1fr] gap-3"><span className="mt-0.5 grid size-5 place-items-center rounded-full bg-brand-600 text-[#fff]"><Check size={12} /></span><p className="m-0 max-w-[440px] text-[14.5px] leading-6 text-muted"><strong className="font-semibold text-ink">{lead}</strong> {detail}</p></li>)}</ul>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                <button onClick={onGetStarted} className="inline-flex min-h-11 items-center gap-2.5 rounded-full bg-pine-900 px-5 text-sm font-semibold text-[#fff] transition-transform hover:-translate-y-0.5">Explore the workspace <ArrowUpRight size={16} /></button>
                {activeStep < journey.length - 1 && <button onClick={() => chooseStep(activeStep + 1)} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-ink">Next: {journey[activeStep + 1].label}<ArrowRight size={15} /></button>}
              </div>
            </div>
            <div className="relative grid place-items-center bg-pine-100 p-5 max-lg:order-first sm:p-10">
              <div key={`scene-${activeStep}-${replay}`} className="step-in w-full max-w-[470px] overflow-hidden rounded-2xl border border-white bg-white shadow-[0_30px_60px_-30px_rgba(31,33,36,.5)]">
                <div className="flex items-center gap-1.5 border-b border-line bg-[#f6f8f7] px-3.5 py-2.5"><i className="size-2.5 rounded-full bg-[#f3a6a0]" /><i className="size-2.5 rounded-full bg-[#f1d38a]" /><i className="size-2.5 rounded-full bg-[#9bd8b0]" /><span className="ml-2 min-w-0 flex-1 truncate rounded-md bg-white px-2.5 py-1 text-[10.5px] text-muted">app.vivaworkbench.com/{step.path}</span><button type="button" onClick={() => { setAutoplay(false); setReplay((count) => count + 1); }} className="inline-flex min-h-7 items-center gap-1 rounded-md px-2 text-[10.5px] font-medium text-muted transition-colors hover:bg-white hover:text-ink" aria-label={`Replay the ${step.label} animation`}><RotateCcw size={11} />Replay</button></div>
                <div aria-hidden className="min-h-[318px] p-4 sm:p-5"><JourneyScene index={activeStep} /></div>
              </div>
            </div>
          </div>
        </Reveal>
      </div></section>

      {/* Trust: big colour cards */}
      <section className="py-20 sm:py-28">
        <Reveal className={`${wrap} mb-10 flex flex-wrap items-end justify-between gap-6`}>
          <h2 className={heading}>Your team’s judgment.<br /><span className="text-muted">Always at the centre.</span></h2>
          <button onClick={() => navigate("security")} className="group inline-flex items-center gap-2.5 border-0 bg-transparent text-[17px] font-medium text-ink">Our approach to trust &amp; security<span className="grid size-7 place-items-center rounded-full border-[1.5px] border-brand-700 transition-all group-hover:translate-x-1 group-hover:bg-brand-700 group-hover:text-[#fff]"><ArrowRight size={15} /></span></button>
        </Reveal>
        <div className="flex snap-x snap-mandatory gap-5 overflow-x-auto px-6 pb-4 sm:px-10 [scrollbar-width:none] 2xl:justify-center">
          {([["Access by role", "A workspace for your role. Navigation stays focused on the work each person is permitted to see.", UsersRound, "trust-card--a"], ["Reviewed by people", "Exceptions and approvals come into view, so your team can review the source before acting.", CheckCheck, "trust-card--b"], ["Evidence in place", "Records and operational context stay together, instead of being reconstructed later.", ShieldCheck, "trust-card--c"]] as [string, string, LucideIcon, string][]).map(([label, copy, Icon, tone]) => (
            <article key={label} className={`trust-card ${tone} relative flex min-h-[420px] w-[min(86vw,620px)] shrink-0 snap-center flex-col justify-between overflow-hidden rounded-[28px] p-9 text-[#fff]`}>
              <div className="flex items-center justify-between"><p className="m-0 text-[13px] font-semibold uppercase tracking-[.14em] [color:#fff]!">{label}</p><span className="grid size-12 place-items-center rounded-2xl bg-[#fff]/15 backdrop-blur"><Icon size={21} /></span></div>
              <Icon aria-hidden className="absolute -right-10 top-1/2 size-[300px] -translate-y-1/2 text-[#fff]/10" strokeWidth={1} />
              <p className="relative m-0 max-w-[20ch] text-[clamp(24px,2.6vw,34px)] font-semibold leading-[1.15] tracking-[-.03em] [color:#fff]!">{copy}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Oversized word strip */}
      <section aria-hidden className="marquee overflow-hidden pb-16">
        <div className="marquee-track flex w-max items-center gap-10 text-[clamp(64px,11vw,150px)] font-semibold leading-none tracking-[-.05em] text-[#d9dee6]">
          {[...marqueeWords, ...marqueeWords].map((word, index) => <span key={index} className="flex items-center gap-10 whitespace-nowrap">{word}<i className="size-4 rounded-full bg-brand-400" /></span>)}
        </div>
      </section>

      {/* Pricing */}
      <Pricing onGetStarted={onGetStarted} onContact={() => navigate("contact")} />

      {/* Questions */}
      <section className={`${wrap} pb-20 sm:pb-28`}><div className="grid gap-10 md:grid-cols-[.75fr_1.25fr]">
        <Reveal><p className={eyebrow}>Before you get started</p><h2 className={heading}>A little more clarity.</h2><button onClick={() => navigate("contact")} className="mt-6 inline-flex min-h-11 items-center gap-2.5 text-sm font-medium text-ink">Get in touch <ArrowUpRight size={15} /></button></Reveal>
        <Reveal delay={100} className="grid content-start gap-2.5">
          {questions.map((item, index) => { const open = question === index; return (
            <div key={item.question} className={`rounded-2xl border bg-white transition-colors duration-300 ${open ? "border-[#dfe4e1] shadow-[0_18px_40px_-28px_rgba(124,47,18,.5)]" : "border-line"}`}>
              <h3 className="m-0"><button id={`question-${index}`} aria-expanded={open} aria-controls={`answer-${index}`} onClick={() => setQuestion(open ? null : index)} className="flex min-h-16 w-full items-center justify-between gap-5 px-6 py-5 text-left text-[15px] font-medium text-ink">{item.question}<span className={`grid size-8 shrink-0 place-items-center rounded-full transition-all duration-300 ${open ? "rotate-45 bg-brand-600 text-white" : "bg-[#f1f5f3] text-ink"}`}><Plus className="size-4" /></span></button></h3>
              <div id={`answer-${index}`} role="region" aria-labelledby={`question-${index}`} className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}><div className="overflow-hidden" aria-hidden={!open}><p className="m-0 px-6 pb-6 text-[13.5px] leading-7 text-muted">{item.answer}</p></div></div>
            </div>
          ); })}
        </Reveal>
      </div></section>

      {/* Close */}
      <section className="px-3 pb-6 sm:px-5">
        <Reveal>
          <div className="home-cta relative isolate mx-auto max-w-[1480px] overflow-hidden rounded-[28px] px-6 py-16 text-center text-white sm:rounded-[36px] sm:py-24">
            <span aria-hidden className="home-cta-ring home-cta-ring--a" /><span aria-hidden className="home-cta-ring home-cta-ring--b" />
            <p className="m-0 mb-4 text-sm text-white/85">Less scattered work. More connected care.</p>
            <h2 className="mx-auto max-w-[760px] text-[clamp(36px,5.4vw,68px)]! font-semibold! leading-[1.02]! tracking-[-.05em]! [color:#fff]!">See your day differently.</h2>
            <p className="mx-auto mb-0 mt-5 max-w-[520px] text-[16px] leading-7 text-white/85">Explore how your people, services and everyday operations can come together in VivaWorkbench.</p>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <button onClick={onGetStarted} className="inline-flex min-h-13 items-center gap-3 rounded-full bg-white px-7 text-[15px] font-semibold text-pine-900 shadow-[0_18px_36px_-14px_rgba(0,0,0,.6)] transition-transform duration-200 hover:-translate-y-0.5 active:scale-[.98]">Explore the workspace <ArrowUpRight size={18} /></button>
              <button onClick={onSignIn} className="inline-flex min-h-13 items-center rounded-full border border-white/45 bg-white/10 px-7 text-[15px] font-medium text-white backdrop-blur transition-colors hover:bg-white/20">Sign in</button>
            </div>
          </div>
        </Reveal>
      </section>
    </PublicShell>;
}
