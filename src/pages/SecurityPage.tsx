import { ArrowRight, ArrowUpRight, Building2, Check, FileLock2, Fingerprint, KeyRound, ScrollText, ShieldCheck, Sparkles, UserCog, type LucideIcon } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { PublicShell, marketingWidth, type PublicDestination } from "../components/PublicShell";
import { Reveal } from "./ProviderHome";

const wrap = marketingWidth;
const at = (seconds: number) => ({ "--d": `${seconds}s` } as CSSProperties);
const rise = (index: number) => ({ "--i": index } as CSSProperties);
const heading = "m-0 text-[clamp(30px,4vw,52px)] font-semibold leading-[1.06] tracking-[-.045em] text-ink";
const eyebrow = "mb-4 text-[13px] font-semibold uppercase tracking-[.14em] text-ink";

/** The checks one request goes through, in order. Shown as a short animation in the hero. */
const checks: [string, string][] = [
  ["Is this person signed in?", "A valid session, not expired"],
  ["Which business are they in?", "Only that organisation’s records are reachable"],
  ["Does their role allow this?", "Checked on the server for every request"],
  ["Is the request well formed?", "Anything unexpected is rejected"],
  ["Record what happened", "Who, what and when, in the audit trail"],
];
function RequestChecks() {
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setRun((current) => current + 1), 8000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div aria-hidden className="hero-stage-rise on-light overflow-hidden rounded-[22px] border border-[#fff]/40 bg-white text-left shadow-[0_50px_90px_-40px_rgba(10,12,16,.75)]">
      <div className="flex items-center gap-3 border-b border-line px-5 py-4"><span className="grid size-9 place-items-center rounded-xl bg-pine-900 text-[#fff]"><ShieldCheck size={18} /></span><div className="leading-4"><strong className="block text-[14.5px] font-semibold text-ink">Open a participant record</strong><span className="text-[12px] text-muted">What happens before anything is shown</span></div></div>
      <ol key={run} className="m-0 grid list-none gap-2 p-4">
        {checks.map(([title, detail], row) => (
          <li key={title} className="sc-in flex items-center gap-3 rounded-xl border border-line px-3.5 py-3" style={at(0.2 + row * 0.15)}>
            <span className="relative grid size-7 shrink-0 place-items-center rounded-full border-2 border-[#dce3df] text-[11px] font-semibold text-muted">{row + 1}<span className="sc-pop absolute -inset-0.5 grid place-items-center rounded-full bg-[#16815e] text-[#fff]" style={at(1.1 + row * 0.85)}><Check size={14} /></span></span>
            <span className="min-w-0 flex-1 leading-5"><strong className="block text-[13.5px] font-semibold text-ink">{title}</strong><span className="block text-[12px] text-muted">{detail}</span></span>
          </li>
        ))}
        <li className="sc-in mt-1 flex items-center justify-between rounded-xl bg-[#e3f5ec] px-4 py-3 text-[13.5px] font-semibold text-[#16815e]" style={at(1.3 + checks.length * 0.85)}><span>Record shown</span><Check size={16} /></li>
      </ol>
    </div>
  );
}

const areas: { icon: LucideIcon; title: string; lead: string; points: string[] }[] = [
  { icon: Fingerprint, title: "Signing in", lead: "Getting into a workspace is deliberately strict.", points: [
    "Passwords must be at least 12 characters and are stored only as an Argon2 hash, so nobody, including us, can read them.",
    "Sessions end after 8 hours. The session cookie cannot be read by scripts, is only ever sent to VivaWorkbench itself, and travels over HTTPS in production.",
    "Repeated sign-in attempts are slowed down automatically, separately for each person and each action.",
    "New people join by an invitation link that expires. Only a fingerprint of the link is stored, never the link itself.",
  ] },
  { icon: UserCog, title: "What each person can see", lead: "Access follows the job, not the job title.", points: [
    "Built-in roles cover the common jobs, and you can create your own with exactly the permissions you choose.",
    "Permissions are set per area: team access, workforce, recruitment, participants, roster, shift notes, finance, integrations, compliance, reports and audit.",
    "Support workers see only their own shifts and notes, not the whole roster.",
    "Hiding a button is not security. Every request is checked again on the server before any record is returned.",
    "Someone leaving? Suspend their access in one step and their next request is refused.",
  ] },
  { icon: Building2, title: "Your business stays separate", lead: "Many providers use VivaWorkbench. None can see another’s records.", points: [
    "Every record belongs to one organisation, and every database query is limited to the organisation of the person asking.",
    "The organisation is taken from the signed-in session on the server. It cannot be changed by editing a web address or a request.",
    "The public job board and careers pages show only what you chose to publish: the job ad, and nothing else.",
  ] },
  { icon: ScrollText, title: "A record of what happened", lead: "When someone asks who changed something, there is an answer.", points: [
    "Important actions are written to an audit trail with the person, the time and what was affected.",
    "That includes changes to roles and access, job applications received, and each time the AI assistant is used and what it proposed.",
    "The audit trail has its own permission, so you decide who may read it.",
  ] },
  { icon: FileLock2, title: "Files and data in transit", lead: "Documents are treated as sensitive from upload to download.", points: [
    "Uploads are limited in size and to an approved list of file types.",
    "Stored documents are only ever handed back as downloads, with protections that stop a browser running them as a page.",
    "Connections to the database are encrypted and the server’s identity is verified.",
    "Responses are marked so browsers and anything in between do not keep copies of records.",
    "Access tokens for connected apps such as Xero are encrypted with AES-256-GCM before they are stored.",
  ] },
  { icon: KeyRound, title: "Built to resist common attacks", lead: "The well-known ways in are closed by design.", points: [
    "Everything sent to the server is checked against a strict description of what is allowed. Unknown fields are refused.",
    "Database queries never splice in text typed by a person, which is what makes SQL injection possible.",
    "Requests that change data are only accepted from VivaWorkbench’s own web address.",
    "Public forms, such as job applications, are rate limited and screened for automated submissions.",
    "Security headers restrict what a page is allowed to load and where it may be embedded.",
  ] },
];

const sage = ["NDIS numbers, contact details and case notes are never passed to the AI.", "Sage can only suggest. A person applies every change, through the same permission checks as doing it by hand.", "It answers within the permissions of the person asking.", "It is off until an administrator switches it on."];
const yours: [string, string][] = [["Choose who gets which role", "Give each person the narrowest role that lets them do their job, and review it when their job changes."], ["Remove people who leave", "Suspend access on their last day. It takes effect on their next request."], ["Use a strong, unique password", "At least 12 characters, not reused anywhere else. A password manager makes this easy."], ["Keep devices locked", "Most incidents start with an unlocked laptop or a shared login, not with the software."]];

/** The public security page: what protects a workspace, described in plain terms and only as far as it is built. */
export function SecurityPage({ onNavigate, onGetStarted, onSignIn }: { onNavigate: (page: PublicDestination) => void; onGetStarted: () => void; onSignIn: () => void }) {
  return (
    <PublicShell page="security" onNavigate={onNavigate} onGetStarted={onGetStarted} onSignIn={onSignIn}>
      <section className="hero-v3 relative isolate overflow-hidden">
        <div aria-hidden className="hero-wash hero-dark hero-dark--full"><span className="hero-ring hero-ring--a" /><span className="hero-ring hero-ring--b" /><span className="hero-ring hero-ring--c" /></div>
        <div className={`${wrap} grid items-center gap-12 pb-16 pt-14 lg:grid-cols-[1.05fr_.95fr] lg:pb-24 lg:pt-20`}>
          <div>
            <p className="hero-pill m-0 inline-flex min-h-9 items-center gap-2 rounded-full border border-[#fff]/15 bg-[#fff]/[.07] px-3.5 text-[13px] font-medium text-[#fff]/90"><ShieldCheck size={14} className="text-brand-400" />Trust and security</p>
            <h1 className="mt-6 text-[clamp(38px,5vw,74px)]! font-semibold! leading-[1.02]! tracking-[-.055em]! [color:#fff]!">
              {["Records", "about", "people’s", "lives"].flatMap((word, order) => [<span key={word} className="word-rise" style={rise(order)}>{word}</span>, " "])}
              <span className="mt-[.1em] block">{["deserve"].map((word, order) => <span key={word} className="word-rise" style={rise(order + 4)}>{word}&nbsp;</span>)}<span className="hero-slab word-rise" style={rise(5)}>careful handling.</span></span>
            </h1>
            <p className="hero-fade m-0 mt-8 max-w-[540px] text-[18px] leading-8 text-[#fff]/80" style={rise(7)}>Your workspace holds plans, case notes and personal details. This page sets out, in plain terms, what stands between that information and anyone who should not see it.</p>
            <div className="hero-fade mt-9 flex flex-wrap items-center gap-3" style={rise(9)}>
              <button onClick={() => document.getElementById("security-detail")?.scrollIntoView({ behavior: "smooth" })} className="hero-cta inline-flex min-h-14 items-center gap-3 rounded-full bg-brand-600 px-8 text-[17px] font-semibold text-[#fff] transition-transform duration-200 hover:-translate-y-0.5 active:scale-[.98]">See how it works <ArrowRight size={19} /></button>
              <button onClick={() => onNavigate("contact")} className="inline-flex min-h-14 items-center rounded-full border border-[#fff]/25 px-7 text-[17px] font-medium text-[#fff] transition-colors hover:bg-[#fff]/10">Ask a security question</button>
            </div>
          </div>
          <RequestChecks />
        </div>
      </section>

      <section id="security-detail" className={`${wrap} scroll-mt-24 py-20 sm:py-28`}>
        <Reveal className="mb-12 max-w-[760px]"><p className={eyebrow}>The detail</p><h2 className={heading}>Six layers, each doing one job.</h2><p className="m-0 mt-5 text-[17px] leading-8 text-muted">No single measure keeps information safe. These work together, so that a mistake in one place is caught by another.</p></Reveal>
        <div className="grid gap-4 lg:grid-cols-2">{areas.map(({ icon: Icon, title, lead, points }, order) => (
          <Reveal key={title} delay={(order % 2) * 90}><article className="h-full rounded-[24px] border border-line bg-white p-7 sm:p-8">
            <div className="flex items-center gap-3.5"><span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-pine-900 text-[#fff]"><Icon size={22} strokeWidth={1.6} /></span><div><span className="block text-[12px] font-semibold uppercase tracking-[.12em] text-ink">Layer {order + 1}</span><h3 className="m-0 text-[22px] font-semibold tracking-[-.03em] text-ink">{title}</h3></div></div>
            <p className="m-0 mt-4 text-[16px] font-medium leading-7 text-ink">{lead}</p>
            <ul className="m-0 mt-4 grid list-none gap-3 p-0">{points.map((point) => <li key={point} className="grid grid-cols-[auto_1fr] gap-3 text-[14.5px] leading-6 text-muted"><span className="mt-0.5 grid size-5 place-items-center rounded-full bg-[#e3f5ec] text-[#16815e]"><Check size={12} /></span>{point}</li>)}</ul>
          </article></Reveal>
        ))}</div>
      </section>

      <section className="sage-dark text-[#fff]"><div className={`${wrap} grid gap-12 py-20 sm:py-28 lg:grid-cols-[.85fr_1.15fr]`}>
        <Reveal><p className="mb-4 inline-flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.14em] text-brand-400"><Sparkles size={14} />AI, with limits</p><h2 className="m-0 text-[clamp(30px,4vw,52px)]! font-semibold! leading-[1.06]! tracking-[-.045em]! [color:#fff]!">Sage helps. It does not decide.</h2><p className="m-0 mt-5 max-w-[440px] text-[17px] leading-8 text-[#fff]/75">The built-in assistant was designed around the same rules as the rest of the workspace.</p><button onClick={() => onNavigate("sage")} className="mt-7 inline-flex min-h-12 items-center gap-2.5 rounded-full border border-[#fff]/25 px-6 text-[15px] font-medium text-[#fff] transition-colors hover:bg-[#fff]/10">More about Sage <ArrowUpRight size={16} /></button></Reveal>
        <ul className="m-0 grid list-none gap-3 p-0">{sage.map((point, order) => <Reveal key={point} delay={order * 80}><li className="grid grid-cols-[auto_1fr] items-start gap-4 rounded-[20px] border border-[#fff]/10 bg-[#fff]/[.04] p-5 text-[16px] leading-7 text-[#fff]/85"><span className="mt-0.5 grid size-7 place-items-center rounded-full bg-brand-600 text-[#fff]"><Check size={15} /></span>{point}</li></Reveal>)}</ul>
      </div></section>

      <section className={`${wrap} py-20 sm:py-28`}>
        <Reveal className="mb-12 max-w-[760px]"><p className={eyebrow}>Security is shared</p><h2 className={heading}>What stays in your hands.</h2><p className="m-0 mt-5 text-[17px] leading-8 text-muted">Software can enforce the rules you set. Deciding who should have access is still yours.</p></Reveal>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{yours.map(([title, copy], order) => <Reveal key={title} delay={order * 70}><article className="h-full rounded-[22px] border border-line bg-white p-6"><span className="grid size-9 place-items-center rounded-full bg-[#f4f6f5] text-[14px] font-semibold text-ink">{order + 1}</span><h3 className="m-0 mt-4 text-[17px] font-semibold tracking-[-.02em] text-ink">{title}</h3><p className="m-0 mt-2 text-[14.5px] leading-6 text-muted">{copy}</p></article></Reveal>)}</div>
      </section>

      <section className="px-3 pb-6 sm:px-5"><Reveal><div className="home-cta relative isolate overflow-hidden rounded-[32px] px-6 py-16 text-center sm:py-24">
        <h2 className="m-0 mx-auto max-w-[18ch] text-[clamp(32px,4.6vw,60px)]! font-semibold! leading-[1.04]! tracking-[-.045em]! [color:#fff]!">Have a question we have not answered?</h2>
        <div className="mt-9 flex flex-wrap justify-center gap-3"><button onClick={() => onNavigate("contact")} className="inline-flex min-h-14 items-center gap-3 rounded-full bg-white px-8 text-[17px] font-semibold text-brand-700 transition-transform duration-200 hover:-translate-y-0.5">Talk to us <ArrowRight size={18} /></button><button onClick={onGetStarted} className="inline-flex min-h-14 items-center rounded-full border border-[#fff]/40 px-7 text-[17px] font-medium text-[#fff] transition-colors hover:bg-[#fff]/10">Explore the platform</button></div>
      </div></Reveal></section>
    </PublicShell>
  );
}
