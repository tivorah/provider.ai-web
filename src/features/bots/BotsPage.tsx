import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, BookOpen, Check, ExternalLink, Mail, Pencil, Play, Plus, Sparkles, Trash2, TriangleAlert, X, Zap } from "lucide-react";
import { openAiCredits } from "../ai-usage/open";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AssistedTextarea } from "../../components/AssistedTextarea";
import { PageHeader } from "../../components/PageHeader";
import { Select } from "../../components/Select";
import { Skeleton } from "../../components/Skeleton";
import { ApiError, aiUsageApi, botsApi, type Bot, type BotFinding, type BotKind, type BotNotify, type BotOptions, type BotRun, type BotSchedule } from "../../liveApi";
import type { Page } from "../../types";
import { fieldLabel, Modal } from "../access/live/shared";
import { BotFace, PersonalityPicker, type BotMood } from "./BotFace";
import { poll } from "../../realtime/liveUpdates";

/** What each ready-made bot is for, what "acting" means for it, and the steps it works through (★ = only when it acts). */
const jobs: Record<BotKind, { role: string; does: string; acts?: string; steps: string[] }> = {
  shift_filler: { role: "Open shift filler", does: "Finds shifts in the next 7 days with no worker and matches each to someone free.", acts: "Offers each shift to the best match by email, with a time limit. If they decline or do not answer in time, it asks the next person, and tells you when a shift is filled or when nobody is left.", steps: ["Finds open shifts", "Picks the best free worker", "★Offers it with a countdown", "★Asks the next person if needed", "Tells you what needs you"] },
  timesheet_chaser: { role: "Timesheet chaser", does: "Lists timesheets still waiting for approval, so pay day is not held up.", acts: "Approves the clean ones (clocked in and out, hours match the roster) and leaves only the ones that need your eye.", steps: ["Finds waiting timesheets", "Checks each against the roster", "★Approves the clean ones", "Tells you which need a look"] },
  invoice_run: { role: "Invoice run", does: "Works out what can be invoiced for the last 14 days.", acts: "Drafts the invoices, then keeps reminding you until someone approves them.", steps: ["Adds up unbilled shifts", "Flags missing billing details", "★Drafts the invoices", "Reminds you until approved"] },
  overdue_followup: { role: "Overdue follow-up", does: "Flags invoices past their due date and who to contact about each.", acts: "Emails the payer a polite reminder: at most one a week and three in all. After that it asks you to phone them.", steps: ["Finds overdue invoices", "★Emails the payer a reminder", "★Waits a week, reminds again", "Asks you to phone after three"] },
  note_checker: { role: "Shift note checker", does: "Flags completed shifts with no note after 24 hours, notes too short to rely on, and notes that mention an incident with no incident report.", acts: "Sends a thin note back to its author with what to add, so they can edit it and send it again, reminds workers about missing notes, and asks a worker to report an incident their note mentions. Each happens once; after that a supervisor is asked.", steps: ["Reads each new note", "★Sends thin notes back", "★Asks for missing incident reports", "★Reminds about missing notes", "Asks a supervisor if still short"] },
  news_watch: { role: "Sector news", does: "Reads official NDIS, government and peak-body websites for changes that affect disability providers, and writes a short read-up with a link to each source.", steps: ["Searches trusted sites", "Keeps what is new", "Writes a short read-up", "Shows it to your team"] },
  roster_builder: { role: "Roster builder", does: "Works out the shifts your repeating schedules need over the next few weeks, who would usually take each, and which schedules end soon.", acts: "Adds those shifts to the roster (as drafts, or published: your choice in Roster settings), gives each to the usual worker when they are free and available, and leaves the rest open for the open-shift filler to offer.", steps: ["Reads every repeating schedule", "Checks the usual worker is free", "★Adds the shifts to the roster", "★Leaves the rest open for the open-shift filler", "Warns when a schedule ends soon"] },
  budget_watch: { role: "Plan budget watch", does: "Checks every active participant's current NDIS plan: budgets booked past the money left, spending fast enough to run out before the plan ends, and plans that are hardly used.", acts: "Adds a review task to your planner for each plan that needs one, one at a time per participant. Nothing changes on the roster or an invoice without a person.", steps: ["Checks every current plan's budget", "Flags plans booked past what is left", "★Adds a review task for each one", "Warns when a review is still open after 2 weeks", "Points out plans that are hardly used"] },
  policy_watch: { role: "Policy keeper", does: "Checks your policies and procedures: reviews due in the next 30 days or overdue, and people who have not read and acknowledged the documents they need to.", acts: "Adds a review task for each document's owner, and emails each person a list of what they still have to read, once a week and three times at most. Nothing is published or changed without a person.", steps: ["Checks every policy's review date", "★Adds a review task for its owner", "Finds who has not read what they must", "★Emails each of them once a week", "Hands over anyone still behind after 3 reminders"] },
  lead_triage: { role: "Lead follow-up", does: "Checks every open lead: enquiries nobody has answered within your response time, leads who have gone quiet, and next steps that are due. New enquiries are read and answered in Leads the moment they arrive.", acts: "Drafts the follow-up for each quiet lead, for you to approve in Leads. Nothing is ever sent to a lead without a person.", steps: ["Checks every open lead", "Flags enquiries past your response time", "★Drafts follow-ups for quiet leads", "Asks you to call when they stay quiet", "Reminds you of next steps due"] },
  custom: { role: "Your bot", does: "", steps: ["Reads your instructions", "Looks things up", "Reports back to you"] },
};
const schedules: { value: BotSchedule; label: string }[] = [{ value: "daily", label: "Every day" }, { value: "weekdays", label: "Monday to Friday" }, { value: "weekly", label: "Every Monday" }, { value: "fortnightly", label: "Every second Monday" }, { value: "manual", label: "No set time" }];
const notifyChoices: { value: BotNotify; label: string }[] = [{ value: "attention", label: "When it does something or needs you" }, { value: "always", label: "After every run" }, { value: "off", label: "Never" }];
const hours = Array.from({ length: 24 }, (_, hour) => ({ value: String(hour), label: new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit" }).format(new Date(2026, 0, 1, hour)) }));
const hourLabel = (hour: number) => hours[hour]?.label ?? `${hour}:00`;
const scheduleLine = (bot: Pick<Bot, "schedule" | "runHour" | "events">) => (bot.schedule === "manual" ? (bot.events.length ? "Runs when something happens" : "Runs only when you press Run") : `${schedules.find((item) => item.value === bot.schedule)?.label} at ${hourLabel(bot.runHour)}`);
const relative = new Intl.RelativeTimeFormat("en-AU", { numeric: "auto" });
function ago(iso: string) { const minutes = Math.round((new Date(iso).getTime() - Date.now()) / 60_000); return Math.abs(minutes) < 1 ? "just now" : Math.abs(minutes) < 60 ? relative.format(minutes, "minute") : Math.abs(minutes) < 1440 ? relative.format(Math.round(minutes / 60), "hour") : relative.format(Math.round(minutes / 1440), "day"); }
const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
const problem = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);
const examples = ["Tell me which workers have the fewest hours rostered this week, and who is over 38 hours.", "List active participants with no shifts booked in the next 7 days.", "Summarise what needs my attention today across the roster and finance."];
const startedBy: Record<BotRun["trigger"], string> = { manual: "run by hand", schedule: "on schedule", answer: "after a worker answered", event: "when something happened" };
const emailLine = (run: BotRun) => (run.emailStatus === "sent" ? `Owners emailed${run.emailCount && run.emailCount > 1 ? ` (${run.emailCount})` : ""}` : run.emailStatus === "not_set_up" ? "No email sent: email is not set up" : run.emailStatus === "failed" ? "The email could not be sent" : run.emailStatus === "no_recipient" ? "No email sent: no owner to send to" : "");
const openReadUp = () => window.dispatchEvent(new CustomEvent("provider-readup"));

/** Words that write themselves out, for a bot's answer as it arrives. */
function Typed({ text }: { text: string }) {
  const [shown, setShown] = useState(() => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? text.length : 0));
  useEffect(() => { if (shown >= text.length) return; const timer = window.setTimeout(() => setShown((count) => Math.min(text.length, count + Math.max(2, Math.ceil((text.length - count) / 24)))), 22); return () => window.clearTimeout(timer); }, [shown, text]);
  return <>{text.slice(0, shown)}{shown < text.length && <span aria-hidden className="ml-0.5 inline-block h-3.5 w-[2px] translate-y-0.5 animate-pulse bg-current" />}</>;
}

function Findings({ run }: { run: BotRun }) {
  const tone = { info: "bg-[#f4f6f5] text-ink", warning: "bg-[#fff3d6] text-[#8a5a00]", done: "bg-[#e3f5ec] text-[#16815e]" } as const;
  const list = run.findings.filter((finding) => finding.title);
  if (!list.length) return null;
  const card = "group flex w-full items-start gap-3 rounded-xl border border-line bg-white p-3 text-left transition-colors";
  return <ul className="stagger m-0 grid list-none gap-1.5 p-0">{list.map((finding: BotFinding, index) => {
    const body = <><span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full ${tone[finding.tone ?? "info"]}`}>{finding.url ? <ExternalLink className="size-3.5" /> : finding.tone === "done" ? <Check className="size-3.5" /> : finding.tone === "warning" ? <TriangleAlert className="size-3.5" /> : <ArrowRight className="size-3.5" />}</span>
      <span className="min-w-0 flex-1"><strong className="block text-[13.5px] font-semibold text-ink">{finding.title}</strong><span className="block text-[13px] leading-5 text-muted">{finding.detail}</span>{finding.source && <span className="mt-1 block text-[12px] font-medium text-ink">{finding.source}</span>}</span></>;
    return <li key={`${finding.title}-${index}`}>{finding.url
      ? <a href={finding.url} target="_blank" rel="noopener noreferrer" className={`${card} no-underline hover:border-[#dfe4e1]`}>{body}</a>
      : <button type="button" disabled={!finding.page} onClick={() => finding.page && window.dispatchEvent(new CustomEvent("provider-navigate", { detail: finding.page as Page }))} className={`${card} enabled:hover:border-[#dfe4e1] disabled:cursor-default`}>{body}</button>}</li>;
  })}</ul>;
}

/** The steps a bot works through. Steps it only takes when set to "Acts" are faded until then. */
function Workflow({ kind, acting }: { kind: BotKind; acting: boolean }) {
  return <ol className="bot-steps stagger m-0 flex list-none flex-wrap gap-x-1.5 gap-y-2 p-0">{jobs[kind].steps.map((step, index, all) => {
    const onlyWhenActing = step.startsWith("★");
    return <li key={step} className={`inline-flex items-center gap-1.5 text-[12.5px] font-medium before:grid before:size-5 before:place-items-center before:rounded-full before:bg-brand-600 before:text-[11px] before:font-semibold before:text-[#fff] ${onlyWhenActing && !acting ? "opacity-45" : ""}`} title={onlyWhenActing && !acting ? "Only when set to Acts" : undefined}><span className="text-ink">{step.replace("★", "")}</span>{index < all.length - 1 && <ArrowRight aria-hidden className="size-3.5 text-muted" />}</li>;
  })}</ol>;
}

/** "Also start it when…": pick a part of the workspace, then tick what should set the bot off. */
function Triggers({ kind, options, value, onChange }: { kind: BotKind; options?: BotOptions; value: string[]; onChange: (events: string[]) => void }) {
  const offered = (options?.events ?? []).filter((event) => options?.eventsFor[kind]?.includes(event.key));
  const areas = [...new Set(offered.map((event) => event.area))];
  const [area, setArea] = useState("");
  if (!offered.length) return null;
  const shownArea = areas.includes(area) ? area : (offered.find((event) => value.includes(event.key))?.area ?? areas[0]!);
  const toggle = (key: string) => onChange(value.includes(key) ? value.filter((item) => item !== key) : [...value, key]);
  return (
    <div className={fieldLabel}>Also start it when something happens
      <div className="grid gap-2.5 rounded-xl border border-line bg-canvas p-3">
        {areas.length > 1 && <Select ariaLabel="Part of the workspace" value={shownArea} onChange={setArea} options={areas.map((item) => ({ value: item, label: item }))} />}
        <div className="flex flex-wrap gap-1.5">{offered.filter((event) => event.area === shownArea).map((event) => { const on = value.includes(event.key); return (
          <button key={event.key} type="button" aria-pressed={on} onClick={() => toggle(event.key)} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors ${on ? "border-brand-500 bg-[#f4f6f5] text-ink" : "border-line bg-white text-copy hover:border-[#dfe4e1]"}`}>{on ? <Check className="size-3.5" /> : <Zap className="size-3.5" />}{event.label}</button>
        ); })}</div>
        {value.length > 0 && areas.length > 1 && <p className="m-0 text-[12.5px] font-normal text-muted">Chosen: {offered.filter((event) => value.includes(event.key)).map((event) => event.label.replace(/^When /, "when ")).join("; ")}.</p>}
      </div>
    </div>
  );
}

/** Name, face, schedule, triggers, alerts and (for your own bots) the instructions. Also where a bot's past runs are read. */
function BotDrawer({ bot, options, onClose }: { bot: Bot; options?: BotOptions; onClose: () => void }) {
  const queryClient = useQueryClient();
  const runs = useQuery({ queryKey: ["bots", "runs", bot.id], queryFn: () => botsApi.runs(bot.id) });
  const [draft, setDraft] = useState({ name: bot.name, persona: bot.persona, schedule: bot.schedule, runHour: bot.runHour, prompt: bot.prompt, notify: bot.notify, answerHours: bot.answerHours, events: bot.events });
  const [confirming, setConfirming] = useState(false);
  const refresh = () => { void queryClient.invalidateQueries({ queryKey: ["bots"] }); void queryClient.invalidateQueries({ queryKey: ["bots-presence"] }); };
  const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((item) => b.includes(item));
  const save = useMutation({
    // The newer settings are only sent when they changed, so older workspaces can still save a name or a schedule.
    mutationFn: () => botsApi.update(bot.id, { name: draft.name.trim(), persona: draft.persona, schedule: draft.schedule, runHour: draft.runHour, ...(bot.kind === "custom" ? { prompt: draft.prompt.trim() } : {}),
      ...(draft.notify !== bot.notify ? { notify: draft.notify } : {}), ...(draft.answerHours !== bot.answerHours ? { answerHours: draft.answerHours } : {}), ...(!sameList(draft.events, bot.events) ? { events: draft.events } : {}) }),
    onSuccess: (next) => { refresh(); notify(`${next.name} saved.`); onClose(); },
  });
  const remove = useMutation({ mutationFn: () => botsApi.remove(bot.id), onSuccess: () => { refresh(); notify(`${bot.name} moved to Trash.`); onClose(); } });
  const test = useMutation({ mutationFn: botsApi.testEmail, onSuccess: (result) => notify(`Test email sent to ${result.sentTo}.`), onError: (cause) => notify(problem(cause, "The test email could not be sent.")) });
  const submit = (event: FormEvent) => { event.preventDefault(); save.mutate(); };
  const job = jobs[bot.kind];
  return (
    <div className="fixed inset-0 z-[110] flex justify-end app-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside role="dialog" aria-label={`${bot.name} settings`} className="drawer-in flex h-full w-full max-w-[620px] flex-col bg-white shadow-2xl">
        <header className="flex items-center justify-between gap-4 border-b border-line p-6"><div className="flex min-w-0 items-center gap-4"><BotFace persona={draft.persona} mood={bot.enabled ? "idle" : "sleeping"} size={64} /><div className="min-w-0"><h2 className="m-0 truncate text-[20px]! font-semibold!">{draft.name || bot.name}</h2><p className="m-0 mt-0.5 text-[13px] text-muted">{job.role}</p></div></div><button className="icon-button" aria-label="Close" onClick={onClose}><X className="size-4" /></button></header>
        <div className="grid content-start gap-6 overflow-y-auto p-6">
          <form id="bot-settings" onSubmit={submit} className="grid gap-5">
            <label className={fieldLabel}>Name<input className="workspace-field" value={draft.name} minLength={2} maxLength={40} required onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
            <div className={fieldLabel}>Personality<PersonalityPicker value={draft.persona} onChange={(persona) => setDraft({ ...draft, persona })} /></div>
            {bot.kind === "custom" ? <label className={fieldLabel}>What should it do?<AssistedTextarea kind="general" className="workspace-field min-h-28 py-2.5 leading-6" value={draft.prompt} minLength={10} maxLength={2000} required onChange={(event) => setDraft({ ...draft, prompt: event.target.value })} /></label>
              : <div className="grid gap-3 rounded-xl bg-canvas p-3.5"><p className="m-0 text-[13.5px] leading-6 text-copy">{job.does}{job.acts && <> When set to <strong className="font-semibold text-ink">Acts</strong>: {job.acts}</>}</p><Workflow kind={bot.kind} acting={bot.mode === "act"} /></div>}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className={fieldLabel}>When it runs<Select ariaLabel="When it runs" value={draft.schedule} onChange={(value) => setDraft({ ...draft, schedule: value as BotSchedule })} options={schedules} /></div>
              {draft.schedule !== "manual" && <div className={fieldLabel}>At<Select ariaLabel="Time of day" value={String(draft.runHour)} onChange={(value) => setDraft({ ...draft, runHour: Number(value) })} options={hours} /></div>}
            </div>
            <Triggers kind={bot.kind} options={options} value={draft.events} onChange={(events) => setDraft({ ...draft, events })} />
            {bot.kind === "shift_filler" && <div className={fieldLabel}>How long a worker has to answer<Select ariaLabel="How long a worker has to answer" value={String(draft.answerHours)} onChange={(value) => setDraft({ ...draft, answerHours: Number(value) })} options={(options?.answerHours ?? [2, 4, 12, 24, 48]).map((value) => ({ value: String(value), label: value < 24 ? `${value} hours` : value === 24 ? "1 day" : `${value / 24} days` }))} /><span className="text-[12.5px] font-normal text-muted">After that the shift is offered to the next person. An offer always closes at least an hour before the shift starts.</span></div>}
            <div className={fieldLabel}>Email the owners
              <Select ariaLabel="Email the owners" value={draft.notify} onChange={(value) => setDraft({ ...draft, notify: value as BotNotify })} options={notifyChoices} />
              {options && (options.emailReady
                ? <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] font-normal text-muted"><Mail className="size-3.5" />Goes to {options.recipients.length ? options.recipients.map((person) => person.email).join(", ") : "the owners of your organisation"}.<button type="button" disabled={test.isPending} onClick={() => test.mutate()} className="border-0 bg-transparent p-0 font-semibold text-ink underline">{test.isPending ? "Sending…" : "Send me a test"}</button></span>
                : <span className="rounded-lg border border-warning/30 bg-warning/5 p-2.5 text-[12.5px] font-normal leading-5 text-copy">Email is not set up for this VivaWorkbench yet, so nothing is sent. Bots still report here and in the notification bell.</span>)}
              <span className="text-[12.5px] font-normal text-muted">Emails say what happened in outline and link back here. Names of participants are never put in an email.</span>
            </div>
            {save.isError && <p role="alert" className="m-0 text-[13px] font-medium text-danger">{problem(save.error, "Could not save this bot.")}</p>}
          </form>
          <section className="grid gap-3"><h3 className="m-0 text-[15px] font-semibold text-ink">Recent runs</h3>
            {runs.isLoading ? <Skeleton className="h-20 rounded-xl" /> : !runs.data?.length ? <p className="m-0 rounded-xl border border-line p-4 text-[13.5px] text-muted">{bot.name} has not run yet. Press Run on its card to try it.</p> : runs.data.map((run) => (
              <article key={run.id} className="grid gap-2.5 rounded-xl border border-line bg-canvas p-3.5"><p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-muted"><span className={`font-semibold ${run.status === "ok" ? "text-[#16815e]" : "text-danger"}`}>{run.status === "ok" ? "Finished" : "Could not finish"}</span><span>{ago(run.startedAt)}</span><span>· {startedBy[run.trigger]}</span>{emailLine(run) && <span className="inline-flex items-center gap-1">· <Mail className="size-3" />{emailLine(run)}</span>}</p><p className="m-0 whitespace-pre-wrap text-[13.5px] leading-6 text-ink">{run.summary}</p><Findings run={run} /></article>
            ))}
          </section>
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line p-4">
          {bot.kind === "custom" ? (confirming ? <span className="flex flex-wrap items-center gap-2 text-[13px] text-copy">{bot.name} and its history move to Trash, where you can put them back for 30 days.<button className="secondary-button" onClick={() => setConfirming(false)}>Keep</button><button className="primary-button bg-danger!" disabled={remove.isPending} onClick={() => remove.mutate()}>Move to Trash</button></span> : <button className="secondary-button text-danger" onClick={() => setConfirming(true)}><Trash2 className="size-4" />Delete</button>) : <span className="text-[12.5px] text-muted">Ready-made bots can be paused but not deleted.</span>}
          {!confirming && <div className="flex gap-2"><button className="secondary-button" onClick={onClose}>Cancel</button><button form="bot-settings" className="primary-button" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save"}</button></div>}
        </footer>
      </aside>
    </div>
  );
}

function NewBot({ options, onClose }: { options?: BotOptions; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [persona, setPersona] = useState("apple:orange");
  const [schedule, setSchedule] = useState<BotSchedule>("weekly");
  const [runHour, setRunHour] = useState(8);
  const [events, setEvents] = useState<string[]>([]);
  const [prompt, setPrompt] = useState("");
  const [fault, setFault] = useState("");
  const create = useMutation({ mutationFn: botsApi.create, onSuccess: (bot) => { void queryClient.invalidateQueries({ queryKey: ["bots"] }); notify(`${bot.name} is ready. Switch it on, or press Run to try it.`); onClose(); }, onError: (cause) => setFault(problem(cause, "Could not create the bot.")) });
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setFault(""); const name = new FormData(event.currentTarget).get("name")?.toString().trim() ?? ""; if (prompt.trim().length < 10) return setFault("Describe what the bot should do, in a sentence or two."); create.mutate({ name, persona, prompt: prompt.trim(), schedule, runHour, ...(events.length ? { events } : {}) }); };
  return (
    <Modal title="Create a bot" description="Describe a routine check in your own words. The bot looks it up in your workspace when you choose and reports back. It can suggest changes but never makes them itself." icon={Plus} busy={create.isPending} onClose={onClose} onSubmit={submit} width="max-w-[660px]"
      footer={<><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button" disabled={create.isPending}>{create.isPending ? "Creating…" : "Create bot"}</button></>}>
      <div className="grid gap-4">
        <label className={fieldLabel}>Name<input name="name" className="workspace-field" required minLength={2} maxLength={40} placeholder="e.g. Scout" autoFocus /></label>
        <div className={fieldLabel}>Personality<span className="text-[12.5px] font-normal text-muted">Pick a shape, then a colour.</span><PersonalityPicker value={persona} onChange={setPersona} /></div>
        <label className={fieldLabel}>What should it do?<AssistedTextarea kind="general" className="workspace-field min-h-28 py-2.5 leading-6" value={prompt} maxLength={2000} onChange={(event) => setPrompt(event.target.value)} placeholder="e.g. Tell me which workers have no shifts next week." /></label>
        <div className="flex flex-wrap gap-1.5">{examples.map((example) => <button key={example} type="button" onClick={() => setPrompt(example)} className="rounded-full border border-line bg-white px-3 py-1.5 text-left text-[12.5px] text-copy transition-colors hover:border-[#dfe4e1] hover:bg-[#f4f6f5]">{example}</button>)}</div>
        <div className="grid gap-4 sm:grid-cols-2"><div className={fieldLabel}>When it runs<Select ariaLabel="When it runs" value={schedule} onChange={(value) => setSchedule(value as BotSchedule)} options={schedules} /></div>{schedule !== "manual" && <div className={fieldLabel}>At<Select ariaLabel="Time of day" value={String(runHour)} onChange={(value) => setRunHour(Number(value))} options={hours} /></div>}</div>
        <Triggers kind="custom" options={options?.ready ? options : undefined} value={events} onChange={setEvents} />
        {fault && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] font-medium text-danger">{fault}</p>}
      </div>
    </Modal>
  );
}

/** What a bot is expected to use in AI credits, and what switching it on would do to this month's forecast. */
interface BotCredits { perMonth: number; perRun: number; measured: boolean; projected: number; allowance: number; remainingShare: number }
const creditWords = (value: number) => Math.round(value).toLocaleString("en-AU");

function BotCard({ bot, order, eventLabels, onOpen, credits }: { bot: Bot; order: number; eventLabels: Record<string, string>; onOpen: () => void; credits?: BotCredits }) {
  const queryClient = useQueryClient();
  const [fresh, setFresh] = useState<BotRun | null>(null);
  const [mood, setMood] = useState<BotMood | null>(null);
  const settle = useRef(0);
  useEffect(() => () => window.clearTimeout(settle.current), []);
  const refresh = () => { void queryClient.invalidateQueries({ queryKey: ["bots"] }); void queryClient.invalidateQueries({ queryKey: ["bots-presence"] }); };
  // The switch and the Suggests/Acts choice move the moment they are pressed; they only go back if the save is refused.
  const change = useMutation({
    mutationFn: (input: Partial<Pick<Bot, "enabled" | "mode">>) => botsApi.update(bot.id, input),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: ["bots"], exact: true });
      const previous = queryClient.getQueryData<Bot[]>(["bots"]);
      queryClient.setQueryData<Bot[]>(["bots"], (list) => list?.map((item) => (item.id === bot.id ? { ...item, ...input } : item)));
      if (input.enabled !== undefined) {
        // Switching on a bot that uses AI says what it adds to the month's AI credits, so there are no surprises.
        const adds = credits && credits.perMonth > 0 ? credits.perMonth : 0;
        const forecastLine = adds ? ` It uses about ${creditWords(adds)} AI credits a month; this month's forecast goes from about ${creditWords(credits!.projected)} to ${creditWords(credits!.projected + adds * credits!.remainingShare)} of ${creditWords(credits!.allowance)}.` : "";
        notify(input.enabled ? `${bot.name} is on. ${scheduleLine(bot)}.${forecastLine}` : `${bot.name} is paused.${adds ? ` That saves about ${creditWords(adds)} AI credits a month.` : ""}`);
      }
      return { previous };
    },
    onSuccess: (next) => queryClient.setQueryData<Bot[]>(["bots"], (list) => list?.map((item) => (item.id === next.id ? { ...item, ...next, lastRun: item.lastRun } : item))),
    onError: (cause, _input, context) => { if (context?.previous) queryClient.setQueryData(["bots"], context.previous); notify(problem(cause, `Could not change ${bot.name}. It has been put back.`)); },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ["bots-presence"] }),
  });
  const run = useMutation({
    mutationFn: () => botsApi.run(bot.id),
    onMutate: () => { setFresh(null); setMood("working"); },
    onSuccess: (result) => { setFresh(result); setMood(result.status === "ok" ? "happy" : "worried"); settle.current = window.setTimeout(() => setMood(null), 2600); refresh(); },
    onError: () => { setMood("worried"); settle.current = window.setTimeout(() => setMood(null), 2600); },
  });
  const job = jobs[bot.kind];
  const shownRun = fresh ?? bot.lastRun;
  const works = bot.schedule !== "manual" || bot.events.length > 0;
  const face: BotMood = mood ?? (bot.enabled || !works ? "idle" : "sleeping");
  const state = run.isPending ? "Working…" : mood === "happy" ? "Done" : !works ? "Ready" : bot.enabled ? "On" : "Paused";
  const items = shownRun?.findings.filter((finding) => finding.title).length ?? 0;
  const description = bot.kind === "custom" ? bot.prompt : bot.mode === "act" && job.acts ? job.acts : job.does;
  const dot = run.isPending ? "animate-pulse bg-brand-500" : state === "Paused" ? "bg-[#c9d1cd]" : state === "Ready" ? "bg-[#9aa3ad]" : "bg-[#16815e]";
  return (
    <article className="bot-card group/card flex flex-col rounded-2xl border border-line bg-white p-4 transition-shadow duration-200 hover:shadow-[0_10px_30px_-18px_rgba(20,24,32,.35)]">
      <header className="flex items-start gap-3">
        <BotFace persona={bot.persona} mood={face} size={44} delay={order * 0.35} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <h2 className="m-0 truncate text-[15.5px]! font-semibold! tracking-[-.01em]">{bot.name}</h2>
            <button onClick={onOpen} aria-label={`Rename or change ${bot.name}`} title="Rename or change settings" className="grid size-6 shrink-0 place-items-center rounded-md border-0 bg-transparent text-muted opacity-0 transition-opacity hover:bg-canvas hover:text-ink focus-visible:opacity-100 group-hover/card:opacity-100"><Pencil className="size-3.5" /></button>
          </div>
          <p className="m-0 text-[12.5px] text-muted">{job.role}</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 pt-0.5 text-[12px] font-medium text-copy"><span className={`size-2 rounded-full ${dot}`} />{state}</span>
      </header>

      {description && <p className="m-0 mt-3 line-clamp-2 text-[13px] leading-5 text-muted">{description}</p>}

      <p className="m-0 mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
        <span>{scheduleLine(bot)}</span>
        {bot.enabled && bot.nextRunAt && <span>Next {ago(bot.nextRunAt)}</span>}
        {credits && credits.perMonth > 0 && <span className="inline-flex items-center gap-1" title={`About ${credits.perRun.toLocaleString("en-AU", { maximumFractionDigits: 1 })} credits a run${credits.measured ? ", measured from its runs" : " (an estimate until it has run a few times)"}`}><Sparkles className="size-3 text-brand-600" />≈ {creditWords(credits.perMonth)} AI credits a month{bot.enabled ? "" : " when on"}</span>}
        {bot.schedule !== "manual" && bot.events.map((key) => <span key={key} className="inline-flex items-center gap-1"><Zap className="size-3" />{(eventLabels[key] ?? key).replace(/^When /, "Also when ")}</span>)}
      </p>

      {shownRun && (
        <button type="button" onClick={onOpen} key={shownRun.id} className="step-in mt-3 rounded-lg border-0 border-l-2 border-[#dfe4e1] bg-[#f6f7f6] py-2 pl-3 pr-2.5 text-left transition-colors hover:bg-[#f0f2f1]">
          <span className="block text-[12.5px] leading-5 text-copy">{fresh ? <Typed text={shownRun.summary} /> : <span className="line-clamp-1">{shownRun.summary}</span>}</span>
          <span className="mt-0.5 block text-[11.5px] text-muted">{shownRun.status === "failed" ? "Could not finish · " : ""}{ago(shownRun.startedAt)}{items ? ` · ${items} ${items === 1 ? "item" : "items"} to look at` : ""}</span>
        </button>
      )}
      {run.isError && <p role="alert" className="m-0 mt-3 text-[12.5px] font-medium text-danger">{problem(run.error, "Could not run this bot.")}</p>}

      <span aria-hidden className="min-h-3.5 flex-1" />
      <footer className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#eef1ef] pt-3.5">
        <div className="flex items-center gap-2.5">
          {works && <button type="button" role="switch" aria-checked={bot.enabled} aria-label={`${bot.name} is ${bot.enabled ? "on" : "paused"}`} title={bot.enabled ? "On: runs by itself" : "Paused"} onClick={() => change.mutate({ enabled: !bot.enabled })} className={`relative h-5 w-9 shrink-0 rounded-full border-0 transition-colors duration-200 ${bot.enabled ? "bg-brand-600" : "bg-[#d5dbd8]"}`}><span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left] duration-200 ${bot.enabled ? "left-[18px]" : "left-0.5"}`} /></button>}
          {job.acts && <div role="group" aria-label="What it may do" className="inline-flex rounded-md bg-[#f1f3f2] p-0.5 text-[11.5px] font-medium">{(["suggest", "act"] as const).map((mode) => <button key={mode} type="button" aria-pressed={bot.mode === mode} title={mode === "act" ? job.acts : "Only reports what it finds"} onClick={() => bot.mode !== mode && change.mutate({ mode })} className={`min-h-6 rounded-[5px] border-0 px-2 transition-colors duration-150 ${bot.mode === mode ? "bg-white text-ink shadow-[0_1px_2px_rgba(16,24,40,.08)]" : "bg-transparent text-muted hover:text-ink"}`}>{mode === "act" ? "Acts" : "Suggests"}</button>)}</div>}
          {bot.kind === "news_watch" && bot.enabled && shownRun && items > 0 && <button type="button" className="inline-flex min-h-7 items-center gap-1 rounded-md border-0 bg-transparent px-1.5 text-[12px] font-medium text-copy hover:bg-[#f1f3f2]" onClick={openReadUp}><BookOpen className="size-3.5" />Read-up</button>}
        </div>
        <button type="button" disabled={run.isPending} onClick={() => run.mutate()} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[#dfe4e1] bg-white px-3 text-[12.5px] font-medium text-ink transition-colors hover:border-[#cfd6d2] hover:bg-[#f6f7f6] disabled:opacity-60"><Play className="size-3.5" />{run.isPending ? "Working…" : "Run now"}</button>
      </footer>
    </article>
  );
}

/** The Bots screen: ready-made helpers and any the organisation has made for itself. */
export function BotsPage() {
  const bots = useQuery({ queryKey: ["bots"], queryFn: botsApi.list, refetchInterval: poll(60_000) });
  const credits = useQuery({ queryKey: ["ai-usage-bots"], queryFn: aiUsageApi.bots, staleTime: 60_000, retry: false });
  const creditsFor = (botId: string): BotCredits | undefined => { const data = credits.data; const estimate = data?.bots.find((item) => item.id === botId); return data && estimate ? { ...estimate, projected: data.projected, allowance: data.allowance, remainingShare: data.remainingShare } : undefined; };
  const options = useQuery({ queryKey: ["bots-options"], queryFn: botsApi.options, staleTime: 60_000, retry: false });
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [show, setShow] = useState<"all" | "on" | "off" | "own">("all");
  const list = bots.data ?? [];
  const open = list.find((bot) => bot.id === openId);
  const eventLabels = Object.fromEntries((options.data?.events ?? []).map((event) => [event.key, event.label]));
  // "Working for you": switched on, or a bot that only runs when you press Run (nothing to switch on).
  const working = (bot: Bot) => bot.enabled || (bot.schedule === "manual" && bot.events.length === 0);
  const onList = list.filter(working);
  const offList = list.filter((bot) => !working(bot));
  const own = list.filter((bot) => bot.kind === "custom");
  const next = list.filter((bot) => bot.enabled && bot.nextRunAt).map((bot) => bot.nextRunAt!).sort()[0];
  const filters = [
    { id: "all" as const, label: "All", count: list.length },
    { id: "on" as const, label: "On", count: onList.length },
    { id: "off" as const, label: "Paused", count: offList.length },
    ...(own.length ? [{ id: "own" as const, label: "Your own", count: own.length }] : []),
  ];
  const card = (bot: Bot, index: number) => <BotCard key={bot.id} bot={bot} order={index} eventLabels={eventLabels} onOpen={() => setOpenId(bot.id)} credits={creditsFor(bot.id)} />;
  const createCard = <button key="create" onClick={() => setCreating(true)} className="group grid min-h-44 place-items-center rounded-2xl border border-dashed border-[#cfd6d2] bg-transparent p-5 text-center transition-colors hover:border-[#aab3ae] hover:bg-white"><span className="grid justify-items-center gap-2"><span className="grid size-10 place-items-center rounded-full border border-line bg-white text-ink transition-transform group-hover:scale-105"><Plus className="size-5" /></span><strong className="text-[14px] font-semibold text-ink">Create your own bot</strong><span className="max-w-[28ch] text-[12.5px] text-muted">Describe a routine check in a sentence and it does the rest.</span></span></button>;
  const group = (title: string, items: Bot[], withCreate = false) => (items.length || withCreate) ? (
    <section key={title} className="grid gap-3">
      <h2 className="m-0 flex items-center gap-2 text-[13px]! font-semibold! text-ink">{title}<span className="text-[12px] font-normal text-muted tabular-nums">{items.length}</span></h2>
      <div className="stagger grid gap-3 md:grid-cols-2 xl:grid-cols-3">{items.map(card)}{withCreate && createCard}</div>
    </section>
  ) : null;

  return (
    <section className="page w-full max-w-none px-[clamp(12px,1.5vw,24px)] pb-14 pt-8">
      <PageHeader category="Workspace" title="Bots" description="Helpers that do routine checks and jobs for you, on a schedule or the moment something happens. Set one to Acts and it does the safe part itself, tells the right person, and hands over to you only when it is stuck."><button className="primary-button max-sm:min-h-11" onClick={() => setCreating(true)}><Plus className="size-4" />Create a bot</button></PageHeader>

      {!bots.isLoading && !bots.isError && list.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <p className="m-0 flex items-center gap-2.5 text-[13px] text-copy">
            <span className="flex -space-x-2" aria-hidden>{onList.slice(0, 4).map((bot, index) => <span key={bot.id} className="rounded-full ring-2 ring-[var(--color-canvas)]"><BotFace persona={bot.persona} mood="idle" size={24} delay={index * 0.4} follow={false} /></span>)}</span>
            <span><strong className="font-semibold text-ink">{onList.length} of {list.length}</strong> working for you{next ? <> · next run {ago(next)}</> : null}{credits.data && credits.data.botsPerMonth > 0 ? <> · <button type="button" onClick={openAiCredits} className="border-0 bg-transparent p-0 text-[13px] text-copy underline decoration-[#cfd6d2] underline-offset-2 hover:text-ink">≈ {creditWords(credits.data.botsPerMonth)} AI credits a month</button></> : null}</span>
          </p>
          <div role="group" aria-label="Show bots" className="flex flex-wrap gap-1.5">
            {filters.map((filter) => (
              <button key={filter.id} type="button" aria-pressed={show === filter.id} onClick={() => setShow(filter.id)}
                className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium transition-colors ${show === filter.id ? "border-[#343b30] bg-[#343b30] text-white" : "border-line bg-white text-copy hover:border-[#cfd6d2]"}`}>
                {filter.label}<span className={`tabular-nums ${show === filter.id ? "text-white/70" : "text-muted"}`}>{filter.count}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {options.data && !options.data.ready && <div role="status" className="mb-4 rounded-2xl border border-warning/30 bg-warning/5 p-4 text-[13.5px] leading-6 text-copy"><strong className="font-semibold text-ink">A database update is waiting.</strong> Until it is applied, bots can report but cannot offer shifts with a time limit, send reminders, email you, or start when something happens.</div>}
      {bots.isLoading ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-52 rounded-2xl" />)}</div>
        : bots.isError ? <div role="alert" className="rounded-2xl border border-warning/30 bg-warning/5 p-6 text-[14px] leading-6 text-copy"><strong className="font-semibold text-ink">Bots are not available yet.</strong> {problem(bots.error, "They could not be loaded.")} <button className="border-0 bg-transparent p-0 font-semibold text-ink underline" onClick={() => bots.refetch()}>Try again</button></div>
        : <div className="grid gap-7">
            {show === "all" && <>{group("Working for you", onList)}{group("Switched off", offList, offList.length > 0)}</>}
            {show === "on" && group("Working for you", onList, !offList.length)}
            {show === "off" && group("Switched off", offList, true)}
            {show === "own" && group("Your own bots", own, true)}
            {show !== "all" && !(show === "on" ? onList : show === "off" ? offList : own).length && <p className="m-0 rounded-2xl border border-dashed border-line p-8 text-center text-[13px] text-muted">{show === "on" ? "No bots are on yet. Switch one on below its name, or press Run now to try it." : show === "off" ? "Every bot is on." : "You haven’t made a bot yet."}</p>}
            {show === "all" && !offList.length && <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{createCard}</div>}
          </div>}
      {open && <BotDrawer key={open.id} bot={open} options={options.data} onClose={() => setOpenId(null)} />}
      {creating && <NewBot options={options.data} onClose={() => setCreating(false)} />}
    </section>
  );
}
