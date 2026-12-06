/** One lead: the whole conversation (with drafts waiting for approval), Sage's write-up, the fit score and the details. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRightLeft, Ban, CalendarClock, Check, ChevronDown, Clock3, Mail, MapPin, MessageSquareText, NotebookPen, Pencil, Phone, PhoneCall, RefreshCw, Send, Sparkles, Trash2, TriangleAlert, UserPlus, UserRound, X,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Select } from "../../components/Select";
import { Skeleton } from "../../components/Skeleton";
import { ApiError, leadsApi, type Lead, type LeadMessage, type LeadStage } from "../../liveApi";
import { LeadDetailsModal, LostModal } from "./forms";
import { ago, channelLabel, day, fundingLabel, initials, leadName, notify, relationshipLabel, stageLabel, stages, startLabel, temperatureLook, todayLocal, when } from "./model";

const problem = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div className="min-w-0"><dt className="text-[11.5px] font-medium text-muted">{label}</dt><dd className="m-0 mt-0.5 break-words text-[13px] font-medium leading-5 text-ink">{children}</dd></div>;
}
const none = <span className="font-normal text-muted">Not known</span>;

/** A draft waiting for a person: read it, change it, then send it or throw it away. */
function Draft({ lead, message, manage, onSaved }: { lead: Lead; message: LeadMessage; manage: boolean; onSaved: (lead: Lead) => void }) {
  const [subject, setSubject] = useState(message.subject);
  const [body, setBody] = useState(message.body);
  const [asking, setAsking] = useState(false);
  const [instruction, setInstruction] = useState("");
  useEffect(() => { setSubject(message.subject); setBody(message.body); }, [message.id, message.subject, message.body]);
  const changed = subject !== message.subject || body !== message.body;
  const send = useMutation({
    mutationFn: async () => { if (changed) await leadsApi.editDraft(lead.id, message.id, { subject, body }); return leadsApi.send(lead.id, message.id); },
    onSuccess: (result) => { onSaved(result.lead); notify(result.via === "mailbox" ? "Sent from your mailbox." : result.via === "demo" ? "Marked as sent. This is a sample lead, so no email went out." : "Sent."); },
    onError: () => void leadsApi.get(lead.id).then(onSaved).catch(() => undefined),
  });
  const discard = useMutation({ mutationFn: () => leadsApi.discard(lead.id, message.id), onSuccess: (next) => { onSaved(next); notify("Draft discarded."); } });
  const rewrite = useMutation({
    mutationFn: () => leadsApi.draft(lead.id, { purpose: message.purpose === "follow_up" ? "follow_up" : "reply", instruction: instruction.trim() || undefined }),
    onSuccess: async (result) => { await leadsApi.discard(lead.id, message.id).catch(() => undefined); onSaved(await leadsApi.get(lead.id)); setAsking(false); setInstruction(""); notify("Sage rewrote the draft."); },
  });
  const failed = message.status === "failed";
  return (
    <li className={`grid gap-3 rounded-xl border p-4 ${failed ? "border-danger/30 bg-danger/[.03]" : "border-[#f2c9ad] bg-[#fffaf6]"}`}>
      <div className="flex flex-wrap items-center gap-2 text-[12px]">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-semibold ${failed ? "bg-danger/10 text-danger" : "bg-[#fff1e6] text-[#c2440c]"}`}>{failed ? <TriangleAlert className="size-3.5" /> : <Clock3 className="size-3.5" />}{failed ? "Not sent" : message.purpose === "follow_up" ? "Follow-up waiting for approval" : "Reply waiting for approval"}</span>
        <span className="text-muted">{message.aiDrafted ? <><Sparkles className="mr-1 inline size-3.5 align-[-2px]" />Written by Sage</> : message.authorName ? `Written by ${message.authorName}` : "Draft"} · {ago(message.createdAt)}</span>
        <span className="ml-auto text-muted">To {message.toAddress ?? lead.contactEmail}</span>
      </div>
      {failed && message.error && <p className="m-0 text-[12.5px] font-medium text-danger">{message.error}</p>}
      {manage ? (
        <>
          <input value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={200} aria-label="Subject" className="workspace-field font-semibold" />
          <textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={10000} aria-label="Message" className="workspace-field min-h-[220px] py-2.5 leading-6" />
        </>
      ) : <div><strong className="text-[13px]">{message.subject}</strong><p className="m-0 mt-1 whitespace-pre-wrap text-[13px] leading-6 text-copy">{message.body}</p></div>}
      {send.isError && !failed && <p role="alert" className="m-0 text-[12.5px] font-medium text-danger">{problem(send.error, "It could not be sent. Try again.")}</p>}
      {rewrite.isError && <p role="alert" className="m-0 text-[12.5px] font-medium text-danger">{problem(rewrite.error, "Sage could not rewrite it just now.")}</p>}
      {manage && asking && (
        <div className="flex flex-wrap gap-2">
          <input value={instruction} onChange={(event) => setInstruction(event.target.value)} maxLength={600} autoFocus className="workspace-field min-w-[240px] flex-1" placeholder="What should change? e.g. say we have a vacancy in March" onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); rewrite.mutate(); } }} />
          <button type="button" className="secondary-button" disabled={rewrite.isPending} onClick={() => rewrite.mutate()}><Sparkles className="size-3.5" />{rewrite.isPending ? "Writing…" : "Rewrite"}</button>
        </div>
      )}
      {manage && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="primary-button" disabled={send.isPending || !body.trim()} onClick={() => send.mutate()}><Send className="size-3.5" />{send.isPending ? "Sending…" : failed ? "Try again" : "Approve and send"}</button>
          {!asking && <button type="button" className="secondary-button" onClick={() => setAsking(true)}><Sparkles className="size-3.5" />Ask Sage to change it</button>}
          <button type="button" className="ml-auto border-0 bg-transparent p-0 text-[12.5px] font-semibold text-muted hover:text-ink" disabled={discard.isPending} onClick={() => discard.mutate()}>Discard</button>
        </div>
      )}
    </li>
  );
}

function Entry({ lead, message, manage, onSaved }: { lead: Lead; message: LeadMessage; manage: boolean; onSaved: (lead: Lead) => void }) {
  const [open, setOpen] = useState(message.body.length < 900);
  const remove = useMutation({ mutationFn: () => leadsApi.discard(lead.id, message.id), onSuccess: (next) => { onSaved(next); notify("Note deleted."); } });
  if (message.kind === "note") return (
    <li className="group/note flex gap-3 rounded-xl border border-[#ecdcae] bg-[#fdf8e7] p-3.5">
      <NotebookPen className="mt-0.5 size-4 shrink-0 text-[#8a6a12]" />
      <div className="min-w-0 flex-1"><p className="m-0 whitespace-pre-wrap text-[13px] leading-5 text-ink">{message.body}</p><p className="m-0 mt-1 text-[11.5px] text-[#8a6a12]">Team note · {message.authorName ?? "Someone"} · {ago(message.createdAt)}. Never sent.</p></div>
      {manage && <button type="button" aria-label="Delete note" className="icon-button shrink-0 opacity-0 transition-opacity focus:opacity-100 group-hover/note:opacity-100" onClick={() => remove.mutate()}><Trash2 className="size-3.5" /></button>}
    </li>
  );
  if (message.kind === "call" || message.kind === "sms") return (
    <li className="flex items-center gap-3 rounded-xl border border-line bg-white px-3.5 py-2.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#f1f3f2] text-copy">{message.kind === "call" ? <PhoneCall className="size-3.5" /> : <MessageSquareText className="size-3.5" />}</span>
      <div className="min-w-0 flex-1"><p className="m-0 text-[13px] leading-5 text-ink">{message.body}</p><p className="m-0 text-[11.5px] text-muted">{message.kind === "call" ? (message.direction === "in" ? "They called" : "Call made") : message.direction === "in" ? "Text received" : "Text sent"} · {message.authorName ?? ""} · {ago(message.createdAt)}</p></div>
    </li>
  );
  const incoming = message.direction === "in";
  return (
    <li className={`grid gap-1.5 rounded-xl border p-4 ${incoming ? "mr-6 border-line bg-white" : "ml-6 border-transparent bg-[#f4f6f5]"}`}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted">
        <span className={`grid size-6 place-items-center rounded-full text-[10px] font-semibold ${incoming ? "bg-[#eceeed] text-copy" : "bg-[#343b30] text-white"}`}>{incoming ? initials(lead.contactName || "?") : <Send className="size-3" />}</span>
        <strong className="font-semibold text-ink">{incoming ? (lead.contactName || message.fromAddress || "They") : `Sent${message.approvedByName ? ` by ${message.approvedByName}` : ""}`}</strong>
        <span>{incoming ? (message.kind === "form" ? channelLabel[lead.channel] : "Email") : message.sentVia === "mailbox" ? `from ${message.fromAddress ?? "your mailbox"}` : message.sentVia === "demo" ? "sample lead, not emailed" : "by email"}</span>
        {!incoming && message.aiDrafted && <span className="inline-flex items-center gap-1"><Sparkles className="size-3" />drafted by Sage</span>}
        <span className="ml-auto" title={new Date(message.sentAt ?? message.createdAt).toLocaleString("en-AU")}>{when(message.sentAt ?? message.createdAt)}</span>
      </div>
      {message.subject && <strong className="text-[13px] font-semibold text-ink">{message.subject}</strong>}
      <p className={`m-0 whitespace-pre-wrap text-[13px] leading-6 text-copy ${open ? "" : "line-clamp-6"}`}>{message.body}</p>
      {!open && <button type="button" className="justify-self-start border-0 bg-transparent p-0 text-[12px] font-semibold text-ink" onClick={() => setOpen(true)}>Show all</button>}
    </li>
  );
}

/** Write to them, log a call or text, or leave a note for the team. */
function Composer({ lead, onSaved }: { lead: Lead; onSaved: (lead: Lead) => void }) {
  const [mode, setMode] = useState<"email" | "call" | "note">(lead.contactEmail ? "email" : "call");
  const [direction, setDirection] = useState<"out" | "in">("out");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const reset = () => { setBody(""); setSubject(""); };
  const send = useMutation({
    mutationFn: async () => { const added = await leadsApi.addMessage(lead.id, { kind: "email", subject: subject.trim() || `Re: your enquiry`, body: body.trim() }); return leadsApi.send(lead.id, added.id); },
    onSuccess: (result) => { onSaved(result.lead); reset(); notify("Sent."); },
    onError: () => void leadsApi.get(lead.id).then((next) => { onSaved(next); reset(); }).catch(() => undefined),
  });
  const log = useMutation({ mutationFn: () => leadsApi.addMessage(lead.id, { kind: mode === "note" ? "note" : "call", direction, body: body.trim() }), onSuccess: (result) => { onSaved(result.lead); reset(); notify(mode === "note" ? "Note added." : "Call logged."); } });
  const sage = useMutation({ mutationFn: () => leadsApi.draft(lead.id, { purpose: lead.lastOutboundAt && (!lead.lastInboundAt || lead.lastInboundAt < lead.lastOutboundAt) ? "follow_up" : "reply", instruction: body.trim() || undefined }), onSuccess: (result) => { onSaved(result.lead); reset(); notify("Sage wrote a draft for you to check."); } });
  const busy = send.isPending || log.isPending || sage.isPending;
  const error = send.error ?? log.error ?? sage.error;
  const tabs = [{ id: "email" as const, label: "Email", Icon: Mail, off: !lead.contactEmail }, { id: "call" as const, label: "Log a call", Icon: PhoneCall }, { id: "note" as const, label: "Team note", Icon: NotebookPen }];
  return (
    <div className="grid gap-2 rounded-xl border border-line bg-white p-3">
      <div className="flex flex-wrap gap-1">
        {tabs.map((tab) => <button key={tab.id} type="button" disabled={tab.off} title={tab.off ? "Add an email address to the lead first" : undefined} aria-pressed={mode === tab.id} onClick={() => setMode(tab.id)}
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-semibold transition-colors disabled:opacity-40 ${mode === tab.id ? "border-[#343b30] bg-[#343b30] text-white" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}><tab.Icon className="size-3.5" />{tab.label}</button>)}
        {mode === "call" && <span className="ml-auto flex gap-1">{(["out", "in"] as const).map((value) => <button key={value} type="button" aria-pressed={direction === value} onClick={() => setDirection(value)} className={`rounded-md border px-2 py-0.5 text-[11.5px] font-semibold ${direction === value ? "border-ink text-ink" : "border-line text-muted"}`}>{value === "out" ? "We called" : "They called"}</button>)}</span>}
      </div>
      {mode === "email" && <input value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={200} className="workspace-field" placeholder="Subject" aria-label="Subject" />}
      <textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={10000} className="workspace-field min-h-24 py-2.5 leading-6" aria-label="Message"
        placeholder={mode === "email" ? "Write to them, or tell Sage what to say and press “Ask Sage to write it”" : mode === "call" ? "What was said, and what happens next" : "Something the team should know. Never sent to them."} />
      {error && <p role="alert" className="m-0 text-[12.5px] font-medium text-danger">{problem(error, "That didn't work. Try again.")}</p>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {mode === "email" ? <>
          <button type="button" className="secondary-button" disabled={busy} onClick={() => sage.mutate()}><Sparkles className="size-3.5" />{sage.isPending ? "Writing…" : "Ask Sage to write it"}</button>
          <button type="button" className="primary-button" disabled={busy || body.trim().length < 2} onClick={() => send.mutate()}><Send className="size-3.5" />{send.isPending ? "Sending…" : "Send"}</button>
        </> : <button type="button" className="primary-button" disabled={busy || body.trim().length < 2} onClick={() => log.mutate()}><Check className="size-3.5" />{mode === "note" ? "Add note" : "Log call"}</button>}
      </div>
    </div>
  );
}

function NextStep({ lead, onSaved }: { lead: Lead; onSaved: (lead: Lead) => void }) {
  const [text, setText] = useState(lead.nextAction ?? "");
  const [date, setDate] = useState(lead.nextActionOn ?? "");
  useEffect(() => { setText(lead.nextAction ?? ""); setDate(lead.nextActionOn ?? ""); }, [lead.id, lead.nextAction, lead.nextActionOn]);
  const save = useMutation({ mutationFn: () => leadsApi.change(lead.id, { nextAction: text.trim() || null, nextActionOn: date || null }), onSuccess: (next) => { onSaved(next); notify("Next step saved."); } });
  const dirty = text !== (lead.nextAction ?? "") || date !== (lead.nextActionOn ?? "");
  const overdue = lead.nextActionOn && lead.nextActionOn < todayLocal();
  return (
    <div className="grid gap-2">
      <input value={text} onChange={(event) => setText(event.target.value)} maxLength={200} className="workspace-field" placeholder="e.g. Book a meet and greet" aria-label="Next step" />
      <div className="flex gap-2">
        <input type="date" value={date} onChange={(event) => setDate(event.target.value)} className={`workspace-field flex-1 ${overdue ? "text-[#c44d63]" : ""}`} aria-label="Next step date" />
        {dirty && <button type="button" className="secondary-button" disabled={save.isPending} onClick={() => save.mutate()}>Save</button>}
      </div>
    </div>
  );
}

export function LeadDrawer({ id, manage, onClose }: { id: string; manage: boolean; onClose: () => void }) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["leads", "one", id], queryFn: () => leadsApi.get(id) });
  const options = useQuery({ queryKey: ["leads", "options"], queryFn: leadsApi.options, staleTime: 60_000, enabled: manage });
  const [dialog, setDialog] = useState<"details" | "lost">();
  const [showScore, setShowScore] = useState(false);
  const lead = query.data;
  const saved = (next: Lead) => { client.setQueryData(["leads", "one", id], next); void client.invalidateQueries({ queryKey: ["leads", "list"] }); void client.invalidateQueries({ queryKey: ["notifications"] }); };
  const move = useMutation({
    mutationFn: (stage: LeadStage) => leadsApi.change(id, { stage }),
    // The stage changes on screen at once and goes back if the server says no.
    onMutate: (stage) => { const before = client.getQueryData<Lead>(["leads", "one", id]); if (before) client.setQueryData(["leads", "one", id], { ...before, stage }); return { before }; },
    onError: (cause, _stage, context) => { if (context?.before) client.setQueryData(["leads", "one", id], context.before); notify(problem(cause, "The stage could not be changed.")); },
    onSuccess: (next) => { saved(next); notify(`Moved to ${stageLabel[next.stage]}.`); },
  });
  const owner = useMutation({ mutationFn: (ownerUserId: string) => leadsApi.change(id, { ownerUserId: ownerUserId || null }), onSuccess: (next) => { saved(next); notify("Owner changed."); } });
  const convert = useMutation({ mutationFn: () => leadsApi.convert(id), onSuccess: (result) => { saved(result.lead); notify("Added to Participants, in intake."); } });
  const reread = useMutation({ mutationFn: () => leadsApi.reread(id), onSuccess: (next) => { saved(next); notify("Read again. Details and score updated."); } });
  const remove = useMutation({ mutationFn: () => leadsApi.remove(id), onSuccess: () => { void client.invalidateQueries({ queryKey: ["leads", "list"] }); notify("Lead deleted."); onClose(); } });
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === "Escape" && !dialog) onClose(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [dialog, onClose]);

  const drafts = lead?.messages.filter((message) => message.status === "draft" || message.status === "failed") ?? [];
  const history = lead?.messages.filter((message) => message.status !== "draft" && message.status !== "failed") ?? [];
  const look = lead ? temperatureLook[lead.temperature] : undefined;
  const overdue = lead?.respondBy && !lead.firstResponseAt && new Date(lead.respondBy).getTime() < Date.now() && ["new", "contacted", "qualified", "intake"].includes(lead.stage);

  return (
    <div className="app-backdrop fixed inset-0 z-[110] flex justify-end" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside role="dialog" aria-modal="true" aria-label={lead ? leadName(lead) : "Lead"} className="drawer-in flex h-full w-full max-w-[1040px] flex-col bg-white shadow-2xl">
        <header className="grid gap-3 border-b border-line px-5 pb-4 pt-5 sm:px-6">
          <div className="flex items-start justify-between gap-4">
            {lead && look ? (
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold text-muted">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 ${look.chip}`}><i className={`size-2 rounded-full ${look.dot}`} />{look.label} · {lead.score}</span>
                  <span>{lead.sourceName ?? channelLabel[lead.channel]}{lead.campaign ? ` · ${lead.campaign}` : ""}</span>
                  <span>· {ago(lead.receivedAt)}</span>
                </div>
                <h2 className="m-0 mt-1.5 text-[21px]! font-semibold! leading-7">{leadName(lead)}</h2>
                <p className="m-0 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
                  {lead.participantName && lead.contactName && lead.participantName !== lead.contactName && <span className="inline-flex items-center gap-1"><UserRound className="size-3.5" />{lead.contactName} ({relationshipLabel[lead.relationship].toLowerCase()})</span>}
                  {lead.contactPhone && <a href={`tel:${lead.contactPhone}`} className="inline-flex items-center gap-1 text-muted no-underline hover:text-ink"><Phone className="size-3.5" />{lead.contactPhone}</a>}
                  {lead.contactEmail && <span className="inline-flex items-center gap-1"><Mail className="size-3.5" />{lead.contactEmail}</span>}
                  {(lead.suburb || lead.postcode) && <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{[lead.suburb, lead.state, lead.postcode].filter(Boolean).join(" ")}</span>}
                </p>
              </div>
            ) : <div className="grid flex-1 gap-2"><Skeleton className="h-5 w-40" /><Skeleton className="h-7 w-2/3" /><Skeleton className="h-4 w-1/2" /></div>}
            <button type="button" className="icon-button shrink-0 max-sm:size-11!" aria-label="Close" onClick={onClose}><X className="size-4" /></button>
          </div>
          {lead && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Stage">
                {stages.filter((stage) => stage.value !== "lost").map((stage) => (
                  <button key={stage.value} type="button" role="radio" aria-checked={lead.stage === stage.value} title={stage.hint} disabled={!manage || move.isPending}
                    onClick={() => manage && lead.stage !== stage.value && move.mutate(stage.value)}
                    className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold transition-colors ${lead.stage === stage.value ? stage.value === "won" ? "border-[#16815e] bg-[#16815e] text-white" : "border-[#343b30] bg-[#343b30] text-white" : "border-line bg-white text-copy enabled:hover:border-[#c3ccc7] disabled:opacity-60"}`}>{stage.label}</button>
                ))}
                {lead.stage === "lost" && <span className="rounded-full border border-[#c44d63] bg-[#c44d63] px-2.5 py-1 text-[12px] font-semibold text-white" title={lead.lostReason}>Lost{lead.lostReason ? `: ${lead.lostReason}` : ""}</span>}
              </div>
              {manage && (
                <div className="ml-auto flex flex-wrap gap-2">
                  {!lead.participantId && <button type="button" className="secondary-button" disabled={convert.isPending} onClick={() => convert.mutate()}><UserPlus className="size-3.5" />{convert.isPending ? "Adding…" : "Make participant"}</button>}
                  {lead.participantId && <a className="secondary-button no-underline" href={`#/participants?id=${lead.participantId}`}><ArrowRightLeft className="size-3.5" />Open participant</a>}
                  {lead.stage !== "lost" && lead.stage !== "won" && <button type="button" className="secondary-button" onClick={() => setDialog("lost")}><Ban className="size-3.5" />Mark lost</button>}
                </div>
              )}
            </div>
          )}
          {convert.isError && <p role="alert" className="m-0 text-[12.5px] font-medium text-danger">{problem(convert.error, "The participant could not be added.")}</p>}
        </header>

        {query.isLoading ? <div className="grid gap-3 p-6">{[0, 1, 2].map((row) => <Skeleton key={row} className="h-24 w-full" />)}</div>
          : query.isError || !lead ? <p role="alert" className="m-6 rounded-xl border border-warning/30 bg-warning/5 p-4 text-[13.5px] text-copy">{problem(query.error, "This lead could not be opened.")}</p>
          : (
            <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_340px]">
              <div className="grid min-h-0 content-start gap-4 overflow-y-auto p-5 sm:p-6">
                {overdue && <p className="m-0 flex items-center gap-2 rounded-xl border border-[#f2c9ad] bg-[#fffaf6] p-3 text-[13px] text-[#9a3a0a]"><Clock3 className="size-4 shrink-0" />Past your response time ({when(lead.respondBy!)}). Every hour lowers the chance they choose you.</p>}
                {drafts.length > 0 && <ul className="m-0 grid list-none gap-3 p-0">{drafts.map((message) => <Draft key={message.id} lead={lead} message={message} manage={manage} onSaved={saved} />)}</ul>}
                <section className="grid gap-2">
                  <h3 className="m-0 text-[12px]! font-semibold! uppercase tracking-[.06em] text-muted">Conversation</h3>
                  {history.length ? <ul className="m-0 grid list-none gap-2.5 p-0">{[...history].reverse().map((message) => <Entry key={message.id} lead={lead} message={message} manage={manage} onSaved={saved} />)}</ul>
                    : <p className="m-0 rounded-xl border border-dashed border-[#dfe4e1] p-5 text-center text-[13px] text-muted">Nothing yet. Log the first call or send an email.</p>}
                </section>
                {manage && <Composer lead={lead} onSaved={saved} />}
              </div>

              <div className="grid min-h-0 content-start gap-5 overflow-y-auto border-line bg-[#fbfcfb] p-5 max-lg:border-t lg:border-l">
                <section className="grid gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="m-0 flex items-center gap-1.5 text-[12px]! font-semibold! uppercase tracking-[.06em] text-muted"><Sparkles className="size-3.5" />Write-up</h3>
                    {manage && <button type="button" className="inline-flex items-center gap-1 border-0 bg-transparent p-0 text-[12px] font-semibold text-copy hover:text-ink" disabled={reread.isPending} onClick={() => reread.mutate()}><RefreshCw className={`size-3 ${reread.isPending ? "animate-spin" : ""}`} />{reread.isPending ? "Reading…" : "Read again"}</button>}
                  </div>
                  <p className="m-0 whitespace-pre-wrap text-[13px] leading-6 text-copy">{lead.summary || <span className="text-muted">No write-up yet.</span>}</p>
                  {lead.triagedBy === "rules" && <p className="m-0 text-[11.5px] text-muted">Read by rules, not Sage. Check the details against their message.</p>}
                </section>

                <section className="grid gap-2">
                  <button type="button" className="flex items-center justify-between gap-2 border-0 bg-transparent p-0 text-left" aria-expanded={showScore} onClick={() => setShowScore((value) => !value)}>
                    <span className="text-[12px] font-semibold uppercase tracking-[.06em] text-muted">Fit score</span>
                    <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-ink">{lead.score}<span className="font-normal text-muted">/100</span><ChevronDown className={`size-3.5 transition-transform ${showScore ? "rotate-180" : ""}`} /></span>
                  </button>
                  <div className="h-1.5 overflow-hidden rounded-full bg-[#e8ece9]"><div className="h-full rounded-full bg-[#343b30]" style={{ width: `${lead.score}%` }} /></div>
                  {showScore && <ul className="m-0 grid list-none gap-1.5 p-0">{lead.scoreReasons.map((reason) => (
                    <li key={reason.label} className="flex items-start justify-between gap-3 text-[12.5px] leading-5"><span className={reason.points === 0 ? "text-[#9a3a0a]" : "text-copy"}>{reason.label}</span><span className="shrink-0 tabular-nums text-muted">{reason.points}/{reason.max}</span></li>
                  ))}</ul>}
                </section>

                <section className="grid gap-2.5">
                  <div className="flex items-center justify-between"><h3 className="m-0 text-[12px]! font-semibold! uppercase tracking-[.06em] text-muted">Details</h3>{manage && <button type="button" className="inline-flex items-center gap-1 border-0 bg-transparent p-0 text-[12px] font-semibold text-copy hover:text-ink" onClick={() => setDialog("details")}><Pencil className="size-3" />Edit</button>}</div>
                  <dl className="m-0 grid grid-cols-2 gap-x-3 gap-y-3">
                    <Fact label="Supports">{lead.services.length ? lead.services.map((service) => options.data?.services.find((item) => item.value === service)?.label ?? service).join(", ") : none}</Fact>
                    <Fact label="Funding">{lead.funding === "unknown" ? none : fundingLabel[lead.funding]}</Fact>
                    <Fact label="NDIS number">{lead.ndisNumber ?? none}</Fact>
                    <Fact label="Wants to start">{lead.startTiming === "unknown" ? none : startLabel[lead.startTiming]}</Fact>
                    <Fact label="Hours a week">{lead.hoursPerWeek ?? none}</Fact>
                    <Fact label="Plan manager">{lead.planManager ?? none}</Fact>
                    <Fact label="Enquiry from">{relationshipLabel[lead.relationship]}</Fact>
                    <Fact label="Received">{when(lead.receivedAt)}</Fact>
                  </dl>
                  {lead.needs && <Fact label="Support needs"><span className="font-normal text-copy">{lead.needs}</span></Fact>}
                </section>

                <section className="grid gap-2">
                  <h3 className="m-0 flex items-center gap-1.5 text-[12px]! font-semibold! uppercase tracking-[.06em] text-muted"><CalendarClock className="size-3.5" />Next step</h3>
                  {manage ? <NextStep lead={lead} onSaved={saved} /> : <p className="m-0 text-[13px] text-copy">{lead.nextAction ?? "None set"}{lead.nextActionOn ? ` · ${day(lead.nextActionOn)}` : ""}</p>}
                </section>

                <section className="grid gap-2">
                  <h3 className="m-0 text-[12px]! font-semibold! uppercase tracking-[.06em] text-muted">Owner</h3>
                  {manage ? <Select value={lead.ownerUserId ?? ""} onChange={(value) => owner.mutate(value)} searchable placeholder="Nobody yet" ariaLabel="Owner" options={[{ value: "", label: "Nobody yet" }, ...(options.data?.owners ?? []).map((person) => ({ value: person.id, label: person.name }))]} />
                    : <p className="m-0 text-[13px] text-copy">{lead.ownerName ?? "Nobody yet"}</p>}
                </section>

                <section className="grid gap-1.5">
                  <h3 className="m-0 text-[12px]! font-semibold! uppercase tracking-[.06em] text-muted">Timeline</h3>
                  <ol className="m-0 grid list-none gap-1 p-0 text-[12px] text-muted">
                    <li>Arrived {when(lead.receivedAt)}</li>
                    {lead.firstResponseAt && <li>First answered {when(lead.firstResponseAt)} ({ago(lead.receivedAt, new Date(lead.firstResponseAt).getTime()).replace(" ago", "")} later)</li>}
                    {lead.stages.filter((change) => change.from).map((change) => <li key={change.at}>{stageLabel[change.to]} · {when(change.at)}{change.byName ? ` · ${change.byName}` : ""}</li>)}
                  </ol>
                </section>
                {manage && <button type="button" className="justify-self-start border-0 bg-transparent p-0 text-[12px] font-semibold text-muted hover:text-[#c44d63]" disabled={remove.isPending} onClick={() => { if (window.confirm("Delete this lead and its whole conversation? Use “Mark lost” instead to keep it in your reports.")) remove.mutate(); }}>Delete lead</button>}
              </div>
            </div>
          )}
      </aside>
      {lead && dialog === "details" && <LeadDetailsModal lead={lead} onClose={() => setDialog(undefined)} onSaved={(next) => { saved(next); setDialog(undefined); notify("Details saved. Score updated."); }} />}
      {lead && dialog === "lost" && <LostModal lead={lead} onClose={() => setDialog(undefined)} onSaved={(next) => { saved(next); setDialog(undefined); notify("Marked lost."); }} />}
    </div>
  );
}
