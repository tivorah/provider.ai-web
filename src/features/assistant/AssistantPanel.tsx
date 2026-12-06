import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUp, CalendarPlus, Check, Mic, Sparkles, Square, UserRoundCheck, X, Send as Publish } from "lucide-react";
import { ApiError, liveApi, type AssistantProposal, type AssistantTurn } from "../../liveApi";
import type { Page } from "../../types";
import { Skeleton } from "../../components/Skeleton";
import { useDictation } from "./useDictation";

type ProposalState = "pending" | "applying" | "applied" | "dismissed" | "failed" | "offering" | "offered";
/** The answer in progress: steps done so far, the text received, and how much of it is on screen. */
type Live = { steps: string[]; text: string; shown: number; proposals: AssistantProposal[]; final?: { reply: string; proposals: AssistantProposal[] } };
type Entry = AssistantTurn & { proposals?: Array<AssistantProposal & { state: ProposalState; error?: string }> };

/** Ready-made questions, grouped by topic. The topic for the page you're on comes first. */
const library: Array<{ id: string; title: string; pages: Page[]; questions: string[] }> = [
  { id: "today", title: "Stay on top of today", pages: ["dashboard"], questions: ["What needs my attention today?", "Summarise this week: shifts, open shifts and anything overdue", "What changed since yesterday that I should know about?"] },
  { id: "roster", title: "Roster", pages: ["roster", "shifts"], questions: ["Fill the open shifts for the next 7 days", "Which draft shifts are ready to publish?", "Who is rostered over 38 hours this week?", "Who has the fewest hours rostered this week?", "Which participants have no worker for a shift this weekend?"] },
  { id: "compliance", title: "Team checks and compliance", pages: ["people", "compliance"], questions: ["Whose checks or certificates expire in the next 30 days?", "Which workers are missing first aid, CPR or their screening check?", "Who is still onboarding, and what do they still need?", "Whose performance review is due or overdue?", "Any birthdays or work anniversaries coming up?"] },
  { id: "recruitment", title: "Recruitment", pages: ["recruitment"], questions: ["Who are the best matches for each open job?", "Which applicants should I call first, and why?", "How many applicants are waiting to be screened?", "Which jobs have applicants that haven’t been scored yet?"] },
  { id: "participants", title: "Participants", pages: ["participants"], questions: ["Which active participants have no shifts next week?", "Whose NDIS plan or service agreement ends in the next 30 days?", "Which participants are missing consent, a plan or a contact person?", "How many participants are in intake?"] },
  { id: "finance", title: "Finance", pages: ["finance", "analytics", "reports"], questions: ["Which invoices are still unpaid, and how much in total?", "Summarise payroll awaiting review", "Which draft invoices should I review first?"] },
];

const proposalIcon = { assign_worker: UserRoundCheck, publish_shift: Publish, create_shift: CalendarPlus } as const;

/** Minimal formatting for replies: paragraphs, "- " lists and **bold**. */
function Reply({ text }: { text: string }) {
  const bold = (line: string): ReactNode[] => line.split(/(\*\*[^*]+\*\*)/g).map((part, index) => (part.startsWith("**") && part.endsWith("**") ? <strong key={index} className="font-semibold text-ink">{part.slice(2, -2)}</strong> : part));
  const blocks: ReactNode[] = [];
  let list: string[] = [];
  const flush = () => { if (list.length) { blocks.push(<ul key={blocks.length} className="m-0 grid list-disc gap-1 pl-5">{list.map((item, index) => <li key={index}>{bold(item)}</li>)}</ul>); list = []; } };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const item = /^(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
    if (item) { list.push(item[1]); continue; }
    flush();
    if (line) blocks.push(<p key={blocks.length} className="m-0">{bold(line.replace(/^#+\s*/, ""))}</p>);
  }
  flush();
  return <div className="grid gap-2.5">{blocks}</div>;
}

export function AssistantPanel({ section, initialPrompt, onClose }: { section: Page; initialPrompt?: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const status = useQuery({ queryKey: ["assistant-status"], queryFn: liveApi.assistantStatus, staleTime: 60_000, retry: false });
  const [entries, setEntries] = useState<Entry[]>([]);
  const [draft, setDraft] = useState("");
  const [thinking, setThinking] = useState(false);
  const [live, setLive] = useState<Live | null>(null);
  const request = useRef<AbortController | null>(null);
  const inputBox = useRef<HTMLTextAreaElement>(null);
  // Talking to Sage: what was already typed stays, and the words heard are added after it as they are spoken.
  const typedBefore = useRef("");
  const voice = useDictation((heard) => setDraft(`${typedBefore.current}${heard}`.slice(0, 4000)));
  const toggleVoice = () => { if (voice.listening) { voice.stop(); return; } typedBefore.current = draft.trim() ? `${draft.trim()} ` : ""; voice.start(); };
  const [error, setError] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const sentInitial = useRef(false);

  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" }); }, [entries, thinking, live?.steps.length, live?.proposals.length]);
  // Keep the newest line in view while the answer is being written out.
  useEffect(() => { const node = scroller.current; if (node && live && node.scrollHeight - node.scrollTop - node.clientHeight < 160) node.scrollTop = node.scrollHeight; }, [live?.shown]);
  useEffect(() => () => request.current?.abort(), []);
  // The message box grows with what is written (or dictated), up to a limit, then scrolls.
  useEffect(() => { const element = inputBox.current; if (!element) return; element.style.height = "auto"; element.style.height = `${Math.min(element.scrollHeight, 224)}px`; }, [draft]);

  // Write the answer out a little at a time. Text can arrive in large pieces; this keeps it readable as it lands,
  // and speeds up when there is a lot waiting so it never lags far behind.
  const writing = Boolean(live) && (live!.shown < live!.text.length || Boolean(live!.final));
  useEffect(() => {
    if (!writing) return;
    const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setInterval(() => setLive((current) => {
      if (!current) return current;
      if (current.shown < current.text.length) return { ...current, shown: instant ? current.text.length : Math.min(current.text.length, current.shown + Math.max(3, Math.ceil((current.text.length - current.shown) / 28))) };
      return current;
    }), 22);
    return () => window.clearInterval(timer);
  }, [writing]);
  // Once everything received is on screen and Sage has finished, the answer joins the conversation.
  useEffect(() => {
    if (!live?.final || live.shown < live.text.length) return;
    const { reply, proposals } = live.final;
    setEntries((current) => [...current, { role: "assistant", content: reply, proposals: proposals.map((proposal) => ({ ...proposal, state: "pending" as const })) }]);
    setLive(null); setThinking(false);
  }, [live]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);

  const ask = async (question: string) => {
    const content = question.trim();
    if (!content || thinking) return;
    if (voice.listening) voice.stop();
    const history: Entry[] = [...entries, { role: "user", content }];
    setEntries(history); setDraft(""); setError(""); setThinking(true);
    const controller = new AbortController();
    request.current = controller;
    setLive({ steps: [], text: "", shown: 0, proposals: [] });
    try {
      let failure: string | undefined;
      await liveApi.askAssistantStream(history.map(({ role, content: text }) => ({ role, content: text })), (event) => {
        if (event.type === "error") { failure = event.message; return; }
        setLive((current) => {
          if (!current) return current;
          if (event.type === "step") return current.steps.at(-1) === event.text ? current : { ...current, steps: [...current.steps, event.text] };
          if (event.type === "text") return { ...current, text: current.text + event.delta };
          if (event.type === "restart") return { ...current, text: "", shown: 0 };
          if (event.type === "proposal") return { ...current, proposals: [...current.proposals, event.proposal] };
          // done: the reply is the authoritative text; keep what is already on screen and write out the rest.
          return { ...current, text: event.reply, shown: event.reply.startsWith(current.text.slice(0, current.shown)) ? current.shown : 0, proposals: event.proposals, final: { reply: event.reply, proposals: event.proposals } };
        });
      }, controller.signal);
      if (failure) throw new ApiError(502, "AI_UNAVAILABLE", failure);
    } catch (cause) {
      setLive(null); setThinking(false);
      if (controller.signal.aborted) return; // stopped by the person: their question stays, nothing else to say
      setError(cause instanceof ApiError ? cause.message : "Sage could not be reached. Check your connection and try again.");
      setEntries(history.slice(0, -1)); setDraft(content);
    }
  };
  const stop = () => { request.current?.abort(); setLive(null); setThinking(false); };

  useEffect(() => {
    if (initialPrompt && status.data?.enabled && !sentInitial.current) { sentInitial.current = true; void ask(initialPrompt); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt, status.data?.enabled]);

  const setProposal = (entryIndex: number, id: string, patch: { state: ProposalState; error?: string }) =>
    setEntries((current) => current.map((entry, index) => (index === entryIndex ? { ...entry, proposals: entry.proposals?.map((proposal) => (proposal.id === id ? { ...proposal, ...patch } : proposal)) } : entry)));

  const apply = async (entryIndex: number, proposal: AssistantProposal) => {
    setProposal(entryIndex, proposal.id, { state: "applying" });
    try {
      if (proposal.kind === "assign_worker") await liveApi.updateShift(proposal.shiftId, { employeeId: proposal.employeeId });
      else if (proposal.kind === "publish_shift") await liveApi.updateShift(proposal.shiftId, { status: "published" });
      else await liveApi.createShift({ participantId: proposal.participantId, employeeId: proposal.employeeId, startsAt: proposal.startsAt, endsAt: proposal.endsAt, status: "published", location: proposal.location, notes: proposal.notes });
      setProposal(entryIndex, proposal.id, { state: "applied" });
      await Promise.all([queryClient.invalidateQueries({ queryKey: ["shifts"] }), queryClient.invalidateQueries({ queryKey: ["dashboard"] })]);
    } catch (cause) {
      setProposal(entryIndex, proposal.id, { state: "failed", error: cause instanceof ApiError ? cause.message : "Could not apply this change." });
    }
  };
  // Instead of assigning straight away, ask the worker: they accept in their own account and the shift becomes theirs.
  const offer = async (entryIndex: number, proposal: AssistantProposal) => {
    if (proposal.kind !== "assign_worker") return;
    setProposal(entryIndex, proposal.id, { state: "offering" });
    try {
      await liveApi.offerShift(proposal.shiftId, { employeeId: proposal.employeeId });
      setProposal(entryIndex, proposal.id, { state: "offered" });
    } catch (cause) {
      setProposal(entryIndex, proposal.id, { state: "failed", error: cause instanceof ApiError ? cause.message : "Could not send the offer." });
    }
  };
  const applyAll = async (entryIndex: number) => { for (const proposal of entries[entryIndex]?.proposals ?? []) if (proposal.state === "pending" || proposal.state === "failed") await apply(entryIndex, proposal); };

  const submit = (event: FormEvent) => { event.preventDefault(); void ask(draft); };
  const enabled = status.data?.enabled === true;

  return (
    <div className="fixed inset-0 z-[130] flex justify-end app-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside role="dialog" aria-label="Sage, your VivaWorkbench assistant" className="flex h-full w-full max-w-[580px] flex-col bg-white shadow-2xl">
        <header className="relative isolate flex items-center justify-between gap-3 overflow-hidden border-b border-line px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-brand-600 text-white"><Sparkles className="size-[18px]" /></span>
            <div><h2 className="m-0 text-[16px]! font-semibold!">Sage</h2><p className="m-0 text-[12px] text-muted">Your VivaWorkbench assistant · changes need your approval</p></div>
          </div>
          <button className="icon-button" aria-label="Close Sage" onClick={onClose}><X className="size-4" /></button>
        </header>

        <div ref={scroller} className="flex-1 overflow-y-auto px-5 py-5 text-[13.5px] leading-6 text-copy">
          {status.isLoading ? <div className="grid gap-3"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /><Skeleton className="h-20 rounded-xl" /></div>
          : !enabled ? (
            <div className="rounded-xl border border-line bg-[#fbfcfb] p-5">
              <strong className="block text-[14px] text-ink">Sage isn’t switched on yet</strong>
              <p className="mb-0 mt-2 text-[13px] text-muted">An administrator needs to switch Sage on for this workspace. Once it’s on, you can ask about your roster, team, participants and finance, and approve suggested roster changes here.</p>
            </div>
          ) : entries.length === 0 && !thinking ? (
            <div className="stagger grid gap-2.5">
              <p className="m-0 mb-1 text-[15px] font-medium text-ink">Hi, I’m Sage.</p><p className="m-0 mb-1 text-muted">Ask about your roster, team checks, recruitment, participants or finance, or hand over routine work like filling open shifts. You approve every change.</p>
              <QuestionLibrary page={section} onAsk={(item) => void ask(item)} />
            </div>
          ) : (
            <div className="grid gap-4">
              {entries.map((entry, entryIndex) => entry.role === "user" ? (
                <div key={entryIndex} className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-[#1f2532] px-4 py-2.5 text-white [animation:rise-in_.3s_var(--ease-out)_backwards]">{entry.content}</div>
              ) : (
                <div key={entryIndex} className="grid gap-3 [animation:rise-in_.35s_var(--ease-out)_backwards]">
                  <div className="max-w-[94%] rounded-2xl rounded-bl-md border border-line bg-[#fbfcfb] px-4 py-3"><Reply text={entry.content} /></div>
                  {entry.proposals && entry.proposals.length > 0 && (
                    <div className="grid gap-2">
                      <div className="flex items-center justify-between"><span className="text-[12px] font-semibold uppercase tracking-[.05em] text-muted">Suggested changes · {entry.proposals.length}</span>{entry.proposals.filter((proposal) => proposal.state === "pending" || proposal.state === "failed").length > 1 && <button className="secondary-button min-h-8! py-1!" onClick={() => void applyAll(entryIndex)}><Check className="size-4" />Apply all</button>}</div>
                      {entry.proposals.map((proposal) => { const Icon = proposalIcon[proposal.kind]; return (
                        <div key={proposal.id} className={`grid grid-cols-[32px_1fr] gap-3 rounded-xl border p-3 transition-colors ${proposal.state === "applied" ? "border-positive/30 bg-positive/5" : proposal.state === "offered" ? "border-[#b9d6ee] bg-[#eef6fc]" : proposal.state === "dismissed" ? "border-line opacity-50" : "border-[#dfe4e1] bg-[#f4f6f5]"}`}>
                          <span className="grid size-8 place-items-center rounded-lg bg-white text-ink shadow-sm"><Icon className="size-4" /></span>
                          <div className="min-w-0">
                            <strong className="block text-[13px] text-ink">{proposal.title}</strong>
                            <span className="block text-[12.5px] text-copy">{proposal.detail}</span>
                            <span className="mt-0.5 block text-[12px] leading-5 text-muted">{proposal.reason}</span>
                            {proposal.error && <span role="alert" className="mt-1 block text-[12px] text-danger">{proposal.error}</span>}
                            <div className="mt-2 flex items-center gap-2">
                              {proposal.state === "applied" ? <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-positive"><Check className="size-3.5" />Applied</span>
                              : proposal.state === "offered" ? <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#1a5f9c]"><Publish className="size-3.5" />Offer sent. The shift is assigned when they accept.</span>
                              : proposal.state === "dismissed" ? <span className="text-[12px] text-muted">Dismissed</span>
                              : <><button className="primary-button min-h-8! px-3! py-1!" disabled={proposal.state === "applying" || proposal.state === "offering"} onClick={() => void apply(entryIndex, proposal)}>{proposal.state === "applying" ? "Applying…" : proposal.state === "failed" ? "Try again" : "Apply"}</button>{proposal.kind === "assign_worker" && <button className="secondary-button min-h-8! py-1!" disabled={proposal.state === "applying" || proposal.state === "offering"} title="Send this shift to the worker to accept. It is assigned to them when they do." onClick={() => void offer(entryIndex, proposal)}><Publish className="size-3.5" />{proposal.state === "offering" ? "Sending…" : "Offer to worker"}</button>}<button className="secondary-button min-h-8! py-1!" disabled={proposal.state === "applying" || proposal.state === "offering"} onClick={() => setProposal(entryIndex, proposal.id, { state: "dismissed" })}>Dismiss</button></>}
                            </div>
                          </div>
                        </div>
                      ); })}
                    </div>
                  )}
                </div>
              ))}
              {thinking && live && (
                <div className="grid gap-3" aria-live="polite">
                  {live.steps.length > 0 && <ul className="m-0 grid list-none gap-1.5 p-0 text-[12.5px]">{live.steps.map((step, index) => { const current = index === live.steps.length - 1 && !live.text; return (
                    <li key={`${index}-${step}`} className={`flex items-center gap-2 [animation:rise-in_.3s_var(--ease-out)_backwards] ${current ? "font-medium text-ink" : "text-muted"}`}>
                      {current ? <span className="grid size-4 place-items-center"><span className="size-2 animate-ping rounded-full bg-brand-600" /></span> : <Check className="size-4 text-positive" />}{current ? step : step.replace(/…$/, "")}
                    </li>
                  ); })}</ul>}
                  {live.text ? <div className="max-w-[94%] rounded-2xl rounded-bl-md border border-line bg-[#fbfcfb] px-4 py-3"><Reply text={live.text.slice(0, live.shown)} />{live.shown < live.text.length && <span aria-hidden className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 animate-pulse bg-brand-600" />}</div>
                  : live.steps.length === 0 && <div role="status" className="flex items-center gap-2 text-[12.5px] text-muted"><Sparkles className="size-3.5 animate-pulse text-brand-600" />Connecting to Sage…</div>}
                  {live.proposals.length > 0 && !live.final && <span className="text-[12px] font-semibold uppercase tracking-[.05em] text-muted">{live.proposals.length} suggested {live.proposals.length === 1 ? "change" : "changes"} ready when Sage finishes</span>}
                </div>
              )}
            </div>
          )}
          {error && <p role="alert" className="mt-4 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[12.5px] text-danger">{error}</p>}
        </div>

        {enabled && (
          <form onSubmit={submit} className="border-t border-line bg-white p-4">
            <div className="grid gap-2 rounded-xl border border-[#d5dcd8] bg-white p-3 transition-shadow focus-within:border-brand-600 focus-within:shadow-[0_0_0_3px_rgba(45,52,65,.16)]">
              <textarea ref={inputBox} aria-label="Message Sage" rows={3} value={draft} maxLength={4000} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void ask(draft); } }} placeholder={voice.listening ? "Listening…" : "Ask Sage about your workspace…"} className="max-h-56 min-h-[76px] w-full resize-none border-0! bg-transparent! p-0! text-[14px] leading-6 shadow-none! outline-none!" />
              <div className="flex items-center justify-between gap-2"><span className="text-[11.5px] text-muted">Enter to send · Shift + Enter for a new line</span><div className="flex items-center gap-2">
              {voice.supported && !thinking && <button type="button" onClick={toggleVoice} aria-pressed={voice.listening} aria-label={voice.listening ? "Stop listening" : "Speak to Sage"} title={voice.listening ? "Stop listening" : "Speak instead of typing"} className={`relative grid size-9 shrink-0 place-items-center rounded-lg border transition-colors ${voice.listening ? "border-danger/30 bg-danger/10 text-danger" : "border-line bg-white text-muted hover:text-ink"}`}>{voice.listening && <span aria-hidden className="absolute inset-0 animate-ping rounded-lg bg-danger/20" />}<Mic className="relative size-4" /></button>}
              {thinking ? <button type="button" onClick={stop} className="secondary-button size-9 min-h-9! shrink-0 rounded-lg! p-0!" aria-label="Stop Sage"><Square className="size-3.5 fill-current" /></button> : <button className="primary-button size-9 min-h-9! shrink-0 rounded-lg! p-0!" disabled={!draft.trim()} aria-label="Send"><ArrowUp className="size-4" /></button>}
            </div></div>
            </div>
            {(voice.listening || voice.problem) && <p role="status" className={`m-0 mt-2 text-center text-[12px] font-medium ${voice.problem ? "text-danger" : "text-ink"}`}>{voice.problem || "Listening… speak your question, then press send."}</p>}
            <p className="m-0 mt-2 text-center text-[11px] text-muted">Sage is an AI assistant and can be wrong. Check important details. Not legal, award or clinical advice.</p>
          </form>
        )}
      </aside>
    </div>
  );
}


/** The question library: the current page's topic open, the rest a tap away. */
function QuestionLibrary({ page, onAsk }: { page: Page; onAsk: (question: string) => void }) {
  const first = library.find((group) => group.pages.includes(page)) ?? library[0]!;
  const [open, setOpen] = useState<string>(first.id);
  const [showAll, setShowAll] = useState(false);
  const groups = [first, ...library.filter((group) => group.id !== first.id)];
  return (
    <div className="grid gap-2.5">
      {(showAll ? groups : [first]).map((group) => (
        <section key={group.id} className="grid gap-1.5">
          <button type="button" onClick={() => setOpen(open === group.id ? "" : group.id)} aria-expanded={open === group.id} className="flex items-center justify-between border-0 bg-transparent p-0 text-left text-[11px] font-semibold uppercase tracking-[.06em] text-muted hover:text-ink">{group.title}<span aria-hidden>{open === group.id ? "−" : "+"}</span></button>
          {open === group.id && group.questions.map((item) => (
            <button key={item} onClick={() => onAsk(item)} className="summary-card flex items-center justify-between gap-3 px-4! py-3! text-left text-[13px] font-medium text-ink hover:border-[#dfe4e1]">{item}<ArrowUp className="size-4 shrink-0 rotate-45 text-brand-600" /></button>
          ))}
        </section>
      ))}
      <button type="button" onClick={() => setShowAll((value) => !value)} className="justify-self-start border-0 bg-transparent p-0 text-[12.5px] font-semibold text-ink">{showAll ? "Fewer questions" : `More questions · ${groups.length - 1} topics`}</button>
    </div>
  );
}
