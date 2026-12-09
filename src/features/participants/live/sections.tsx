import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AssistedTextarea } from "../../../components/AssistedTextarea";
import { ArrowUpRight, CalendarCheck2, CalendarClock, CalendarDays, CalendarPlus, CalendarX2, CircleUserRound, FileSignature, FileText, FolderOpen, HeartHandshake, History, House, Mail, MessageSquareText, Pencil, Phone, Plus, Star, StickyNote, Trash2, UserRoundPen, WalletCards, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Select } from "../../../components/Select";
import { homesApi, liveApi } from "../../../liveApi";
import type { NoteCategory, ParticipantContact, ParticipantNote, ParticipantPlan, ParticipantRecord, ServiceAgreement, Shift, TimelineItem, TimelineKind } from "../../../types";
import { AgreementModal, ConfirmModal, ContactModal, PlanModal, SignAgreementModal } from "./forms";
import { PlanBudgetCard } from "../../budgets/PlanBudgetCard";
import { agreementNext, calendarDate, Card, EmptyState, endsIn, Fact, formatDate, formatDayTime, formatLongDay, formatMoney, formatTime, hoursOf, initialsOf, managementLabel, navigate, noteCategories, notify, planState, plural, problemFrom, sentence, startOfToday, StatusPill, todayIso, trimNumber, Unavailable, useRecordMutation } from "./shared";

export type RecordTab = "overview" | "plan" | "shifts" | "schedules" | "documents" | "contacts" | "agreements" | "notes" | "timeline";
interface TabProps { record: ParticipantRecord; canManage: boolean }
const DAY_MS = 86_400_000;

/** The plan covering today, else the next one to start, else the most recent. */
export function currentPlanOf(plans: ParticipantPlan[]) {
  const today = todayIso();
  return plans.find((plan) => plan.startsOn <= today && plan.endsOn >= today) ?? [...plans].filter((plan) => plan.startsOn > today).sort((a, b) => a.startsOn.localeCompare(b.startsOn))[0] ?? plans[0];
}
export function splitShifts(shifts: Shift[]) {
  const now = Date.now();
  const upcoming = shifts.filter((shift) => shift.status !== "cancelled" && shift.status !== "completed" && new Date(shift.endsAt).getTime() > now).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const upcomingIds = new Set(upcoming.map((shift) => shift.id));
  const recent = shifts.filter((shift) => !upcomingIds.has(shift.id) && new Date(shift.startsAt).getTime() <= now).sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  return { upcoming, recent };
}
const textButton = "inline-flex items-center gap-1 border-0 bg-transparent p-0 text-[12.5px] font-semibold text-ink hover:underline";

/* ── Plan card (overview and plan tab) ────────────────────────────────────── */
function PlanProgress({ plan }: { plan: ParticipantPlan }) {
  const { state, remaining } = planState(plan);
  const total = Math.max(1, Math.round((calendarDate(plan.endsOn).getTime() - calendarDate(plan.startsOn).getTime()) / DAY_MS) + 1);
  const elapsed = state === "upcoming" ? 0 : Math.min(total, Math.max(0, total - Math.max(0, remaining)));
  const share = Math.round((elapsed / total) * 100);
  const tone = state === "ended" ? "bg-[#c44d63]" : state === "ending" ? "bg-[#d4a72c]" : "bg-brand-500";
  return (
    <div className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="text-[12px] font-medium text-muted">Total plan budget</span>
          <strong className="mt-1 block text-[30px] font-semibold leading-none tracking-[-.035em] text-ink tabular-nums">{formatMoney(plan.totalBudget)}</strong>
          <span className="mt-2 block text-[12.5px] text-muted">{managementLabel[plan.management]}{plan.planNumber ? ` · Plan ${plan.planNumber}` : ""}</span>
        </div>
        <StatusPill status={state}>{state === "current" ? "Current plan" : state === "ending" ? sentence(endsIn(remaining)) : state === "ended" ? "Plan ended" : "Starts soon"}</StatusPill>
      </div>
      <div className="mt-5">
        <div className="flex items-baseline justify-between text-[12.5px]"><span className="font-medium text-ink">{state === "ended" ? `Ended ${plural(Math.abs(remaining), "day")} ago` : state === "upcoming" ? `Starts ${formatDate(plan.startsOn)}` : `${plural(remaining, "day")} remaining`}</span><span className="text-muted tabular-nums">{share}% of the plan period used</span></div>
        <span className="mt-2 block h-2 overflow-hidden rounded-full bg-[#ebf0ed]" role="progressbar" aria-label="Plan period used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={share}><i className={`bar-grow block h-full rounded-full ${tone}`} style={{ width: `${Math.max(share ? 2 : 0, share)}%` }} /></span>
        <div className="mt-2 flex justify-between text-[12px] text-muted"><span>{formatDate(plan.startsOn)}</span><span>{formatDate(plan.endsOn)}</span></div>
      </div>
    </div>
  );
}

/* ── Shifts ───────────────────────────────────────────────────────────────── */
function ShiftRow({ shift }: { shift: Shift }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[#ecf0ed] px-5 py-3 first:border-t-0">
      <span className="grid w-12 shrink-0 justify-items-center rounded-lg bg-[#f4f7f5] py-1.5 leading-none"><span className="text-[10.5px] font-semibold uppercase tracking-[.04em] text-muted">{new Intl.DateTimeFormat("en-AU", { month: "short" }).format(new Date(shift.startsAt))}</span><strong className="mt-1 text-[16px] font-semibold text-ink tabular-nums">{new Date(shift.startsAt).getDate()}</strong></span>
      <span className="min-w-0 flex-1 basis-[200px]">
        <strong className="block truncate text-[13.5px] font-semibold text-ink">{new Intl.DateTimeFormat("en-AU", { weekday: "long" }).format(new Date(shift.startsAt))}, {formatTime(shift.startsAt)} – {formatTime(shift.endsAt)}</strong>
        <span className="block truncate text-[12px] text-muted">{trimNumber(hoursOf(shift))}h{shift.location ? ` · ${shift.location}` : ""}</span>
      </span>
      <span className="min-w-0 basis-[150px] truncate text-[13px]">{shift.workerName ? <span className="text-ink">{shift.workerName}</span> : <span className="font-medium text-[#8a6a12]">No worker assigned</span>}</span>
      <StatusPill status={shift.status} />
    </li>
  );
}

export function ShiftsTab({ record, canRoster }: TabProps & { canRoster: boolean }) {
  if (!record.available.shifts) return <Unavailable icon={CalendarDays} title="Shifts are part of the roster" body="Your role can view this participant’s record but not the roster, so their shifts are not shown here." />;
  const { upcoming, recent } = splitShifts(record.shifts);
  const completedHours = recent.filter((shift) => shift.status === "completed").reduce((sum, shift) => sum + hoursOf(shift), 0);
  const createShift = canRoster && <button className="secondary-button" onClick={() => navigate({ page: "roster", action: "create-shift" })}><CalendarPlus size={15} />Create shift</button>;
  return (
    <div className="grid gap-5">
      <Card title="Upcoming" count={upcoming.length} action={<>{createShift}{canRoster && <button className="secondary-button" onClick={() => navigate("roster")}><CalendarDays size={15} />Open roster<ArrowUpRight size={14} /></button>}</>}>
        {upcoming.length ? <ul className="m-0 list-none p-0">{upcoming.map((shift) => <ShiftRow key={shift.id} shift={shift} />)}</ul> : <EmptyState compact icon={CalendarClock} title="Nothing booked in the next 60 days" body={canRoster ? "Create a shift on the roster to schedule support." : undefined} />}
      </Card>
      <Card title="Last 60 days" count={recent.length} action={recent.length > 0 ? <span className="text-[12.5px] text-muted">{trimNumber(completedHours)}h of support delivered</span> : undefined}>
        {recent.length ? <ul className="m-0 list-none p-0">{recent.map((shift) => <ShiftRow key={shift.id} shift={shift} />)}</ul> : <EmptyState compact icon={CalendarCheck2} title="No shifts in the last 60 days" />}
      </Card>
    </div>
  );
}

/* ── Notes ────────────────────────────────────────────────────────────────── */
const noteTone: Record<NoteCategory, string> = { general: "bg-[#f1f5f3] text-copy", support: "bg-[#f4f6f5] text-ink", health: "bg-[#e3f5ec] text-[#16815e]", incident: "bg-[#fbe6ea] text-[#c44d63]", family: "bg-[#fbf3d9] text-[#8a6a12]" };
function NoteItem({ note, onDelete }: { note: ParticipantNote; onDelete?: () => void }) {
  return (
    <li className="border-t border-[#ecf0ed] px-5 py-4 first:border-t-0">
      <div className="flex items-center gap-2">
        <span className={`rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${noteTone[note.category] ?? noteTone.general}`}>{sentence(note.category)}</span>
        <span className="min-w-0 flex-1 truncate text-[12px] text-muted">{note.authorName ?? "Former team member"} · {formatDayTime(note.createdAt)}</span>
        {onDelete && <button type="button" className="icon-button size-7!" aria-label="Delete note" onClick={onDelete}><Trash2 className="size-3.5" /></button>}
      </div>
      <p className="m-0 mt-2 whitespace-pre-wrap break-words text-[13.5px] leading-6 text-copy">{note.body}</p>
    </li>
  );
}

export function NotesTab({ record, canManage, viewer, focusRequest }: TabProps & { viewer: { id?: string; admin: boolean }; focusRequest: number }) {
  const participantId = record.participant.id;
  const queryClient = useQueryClient();
  const [category, setCategory] = useState<NoteCategory>("general");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string>();
  const [removing, setRemoving] = useState<ParticipantNote>();
  const [removeError, setRemoveError] = useState<string>();
  const composer = useRef<HTMLTextAreaElement>(null);
  const add = useRecordMutation(participantId, (input: { category: NoteCategory; body: string }) => liveApi.createParticipantNote(participantId, input), "Note added.");
  const remove = useRecordMutation(participantId, (note: ParticipantNote) => liveApi.deleteParticipantNote(participantId, note.id), "Note deleted.");
  useEffect(() => { if (focusRequest > 0) composer.current?.focus(); }, [focusRequest]);

  if (!record.available.notes) return <Unavailable icon={StickyNote} title="Notes are not switched on yet" body="This workspace’s database needs its latest update before case notes can be stored. Ask your administrator to apply it." />;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) return setError("Write the note before saving.");
    setError(undefined);
    add.mutate({ category, body: trimmed }, { onSuccess: () => setBody(""), onError: (problem) => { const parsed = problemFrom(problem); setError(parsed.fields.body ?? parsed.message); } });
  }
  function confirmRemove(note: ParticipantNote) {
    // Take the note out straight away; put the list back if the API refuses.
    const key = ["participant-record", participantId];
    const previous = queryClient.getQueryData<ParticipantRecord>(key);
    if (previous) queryClient.setQueryData<ParticipantRecord>(key, { ...previous, notes: previous.notes.filter((item) => item.id !== note.id) });
    remove.mutate(note, { onSuccess: () => setRemoving(undefined), onError: (problem) => { if (previous) queryClient.setQueryData(key, previous); setRemoveError(problemFrom(problem, "We couldn’t delete this note.").message); } });
  }

  return (
    <div className="grid gap-5">
      {canManage && (
        <Card>
          <form onSubmit={submit} className="grid gap-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="m-0 text-[14px]! font-semibold! text-ink">Add a note</h3><Select size="sm" className="w-[170px]" ariaLabel="Note category" value={category} onChange={(next) => setCategory(next as NoteCategory)} options={noteCategories} /></div>
            <AssistedTextarea kind="note" ref={composer} value={body} onChange={(event) => setBody(event.target.value)} maxLength={4000} rows={4} aria-label="Note" aria-invalid={Boolean(error)} placeholder="What happened, what was agreed, what needs to happen next…" className="workspace-field min-h-28 resize-y py-3 leading-6" />
            <div className="flex flex-wrap items-center justify-between gap-3">
              {error ? <span role="alert" className="text-[12.5px] font-medium text-danger">{error}</span> : <span className="text-[12px] text-muted">Notes are visible to everyone who can open this record. <span className="tabular-nums">{body.length.toLocaleString("en-AU")} / 4,000</span></span>}
              <button className="primary-button" disabled={add.isPending || !body.trim()}><Plus size={15} />{add.isPending ? "Saving…" : "Add note"}</button>
            </div>
          </form>
        </Card>
      )}
      <Card title="Notes" count={record.notes.length}>
        {record.notes.length ? <ul className="m-0 list-none p-0">{record.notes.map((note) => <NoteItem key={note.id} note={note} onDelete={canManage && (viewer.admin || note.authorUserId === viewer.id) ? () => { setRemoveError(undefined); setRemoving(note); } : undefined} />)}</ul>
          : <EmptyState icon={StickyNote} title="No notes yet" body={canManage ? "Record conversations, observations and follow-ups so the whole team has the same picture." : "Nothing has been written on this record."} />}
      </Card>
      {removing && <ConfirmModal title="Delete this note?" body="The note is removed from the record and moved to Trash. You can put it back from Trash for 30 days; after that it is deleted for good." confirmLabel="Delete note" busy={remove.isPending} error={removeError} onClose={() => setRemoving(undefined)} onConfirm={() => confirmRemove(removing)} />}
    </div>
  );
}

/* ── Plan & funding ───────────────────────────────────────────────────────── */
export function PlanTab({ record, canManage }: TabProps) {
  const [editing, setEditing] = useState<ParticipantPlan | "new">();
  const current = currentPlanOf(record.plans);
  const others = record.plans.filter((plan) => plan.id !== current?.id);
  const addButton = canManage && <button className="secondary-button" onClick={() => setEditing("new")}><Plus size={15} />Add plan</button>;
  return (
    <div className="grid gap-5">
      {current ? (<>
        <Card title={planState(current).state === "upcoming" ? "Next plan" : planState(current).state === "ended" ? "Most recent plan" : "Current plan"} action={<>{canManage && <button className="secondary-button" onClick={() => setEditing(current)}><Pencil size={15} />Edit plan</button>}{addButton}</>}>
          <PlanProgress plan={current} />
        </Card>
        <PlanBudgetCard participantId={record.participant.id} planId={current.id} Card={Card} />
      </>) : (
        <Card><EmptyState icon={WalletCards} title="No plan on file" body={canManage ? "Add the participant’s NDIS plan to track its dates and total funding." : "No NDIS plan has been recorded for this participant."} action={addButton || undefined} /></Card>
      )}
      {record.plans.length > 0 && (
        <Card title="Other plans" count={others.length}>
          {others.length ? (
            <div className="overflow-x-auto"><div className="min-w-[620px]">
              <div className="grid grid-cols-[1.5fr_1fr_1fr_.9fr_40px] items-center gap-4 bg-[#fbfcfb] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[.04em] text-muted"><span>Period</span><span>Management</span><span>Budget</span><span>Status</span><span /></div>
              {others.map((plan) => (
                <div key={plan.id} className="grid grid-cols-[1.5fr_1fr_1fr_.9fr_40px] items-center gap-4 border-t border-[#ecf0ed] px-5 py-3">
                  <span className="min-w-0"><span className="block truncate text-[13px] font-medium text-ink">{formatDate(plan.startsOn)} – {formatDate(plan.endsOn)}</span>{plan.planNumber && <span className="block truncate text-[12px] text-muted">Plan {plan.planNumber}</span>}</span>
                  <span className="truncate text-[13px] text-ink">{managementLabel[plan.management]}</span>
                  <span className="truncate text-[13px] text-ink tabular-nums">{formatMoney(plan.totalBudget)}</span>
                  <span><StatusPill status={planState(plan).state} /></span>
                  {canManage ? <button type="button" className="icon-button" aria-label={`Edit plan ${formatDate(plan.startsOn)} to ${formatDate(plan.endsOn)}`} onClick={() => setEditing(plan)}><Pencil className="size-4" /></button> : <span />}
                </div>
              ))}
            </div></div>
          ) : <p className="m-0 px-5 py-6 text-[13px] text-muted">No earlier or future plans on file.</p>}
        </Card>
      )}
      {editing && <PlanModal participantId={record.participant.id} plan={editing === "new" ? undefined : editing} onClose={() => setEditing(undefined)} />}
    </div>
  );
}

/* ── Contacts ─────────────────────────────────────────────────────────────── */
function ContactLines({ contact }: { contact: ParticipantContact }) {
  return <div className="mt-3 grid gap-1.5 text-[13px]">
    {contact.phone ? <a className="flex items-center gap-2 truncate text-ink no-underline hover:underline" href={`tel:${contact.phone.replace(/\s+/g, "")}`}><Phone size={13} className="shrink-0 text-muted" />{contact.phone}</a> : <span className="flex items-center gap-2 text-muted"><Phone size={13} />No phone recorded</span>}
    {contact.email ? <a className="flex items-center gap-2 truncate text-ink no-underline hover:underline" href={`mailto:${contact.email}`}><Mail size={13} className="shrink-0 text-muted" /><span className="truncate">{contact.email}</span></a> : <span className="flex items-center gap-2 text-muted"><Mail size={13} />No email recorded</span>}
  </div>;
}
const PrimaryBadge = () => <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#f4f6f5] px-2 py-0.5 text-[11px] font-semibold text-ink"><Star className="size-3 fill-current" />Primary</span>;

export function ContactsTab({ record, canManage }: TabProps) {
  const participantId = record.participant.id;
  const [editing, setEditing] = useState<ParticipantContact | "new">();
  const [removing, setRemoving] = useState<ParticipantContact>();
  const [removeError, setRemoveError] = useState<string>();
  const remove = useRecordMutation(participantId, (contact: ParticipantContact) => liveApi.deleteParticipantContact(participantId, contact.id), (_result, contact) => `${contact.name} removed.`);
  const makePrimary = useRecordMutation(participantId, (contact: ParticipantContact) => liveApi.updateParticipantContact(participantId, contact.id, { isPrimary: true }), (contact) => `${contact.name} is now the primary contact.`);
  const addButton = canManage && <button className="secondary-button" onClick={() => setEditing("new")}><Plus size={15} />Add contact</button>;
  return (
    <>
      <Card title="Contacts" count={record.contacts.length} action={addButton || undefined}>
        {record.contacts.length ? (
          <ul className="m-0 grid list-none gap-3 p-5 md:grid-cols-2">
            {record.contacts.map((contact) => (
              <li key={contact.id} className="flex flex-col rounded-xl border border-line p-4">
                <div className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#f1f5f3] text-[12px] font-semibold text-pine-700">{initialsOf(contact.name)}</span>
                  <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><strong className="truncate text-[14px] font-semibold text-ink">{contact.name}</strong>{contact.isPrimary && <PrimaryBadge />}</div><span className="block truncate text-[12.5px] text-muted">{contact.relationship}</span></div>
                </div>
                <ContactLines contact={contact} />
                {canManage && <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#ecf0ed] pt-3">
                  <button type="button" className="secondary-button" onClick={() => setEditing(contact)} aria-label={`Edit ${contact.name}`}><Pencil size={15} />Edit</button>
                  {!contact.isPrimary && <button type="button" className="secondary-button" disabled={makePrimary.isPending} onClick={() => makePrimary.mutate(contact, { onError: (error) => notify(problemFrom(error).message) })}><Star size={15} />Make primary</button>}
                  <button type="button" className="icon-button ml-auto" aria-label={`Remove ${contact.name}`} onClick={() => { setRemoveError(undefined); setRemoving(contact); }}><Trash2 className="size-4" /></button>
                </div>}
              </li>
            ))}
          </ul>
        ) : <EmptyState icon={HeartHandshake} title="No contacts yet" body={canManage ? "Add family, representatives and the professionals involved, and mark who to call first." : "No contacts have been recorded for this participant."} action={addButton || undefined} />}
      </Card>
      {editing && <ContactModal participantId={participantId} contact={editing === "new" ? undefined : editing} hasPrimary={record.contacts.some((contact) => contact.isPrimary)} onClose={() => setEditing(undefined)} />}
      {removing && <ConfirmModal title={`Remove ${removing.name}?`} body={removing.isPrimary ? "They are the primary contact. This participant will have no primary contact until you choose another. They move to Trash, where you can put them back for 30 days." : "They will no longer appear on this participant’s record. They move to Trash, where you can put them back for 30 days."} confirmLabel="Remove contact" busy={remove.isPending} error={removeError} onClose={() => setRemoving(undefined)}
        onConfirm={() => remove.mutate(removing, { onSuccess: () => setRemoving(undefined), onError: (error) => setRemoveError(problemFrom(error, "We couldn’t remove this contact.").message) })} />}
    </>
  );
}

/* ── Agreements ───────────────────────────────────────────────────────────── */
export function AgreementsTab({ record, canManage }: TabProps) {
  const participantId = record.participant.id;
  const [creating, setCreating] = useState(false);
  const [signing, setSigning] = useState<ServiceAgreement>();
  const [ending, setEnding] = useState<ServiceAgreement>();
  const [problem, setProblem] = useState<string>();
  const advance = useRecordMutation(participantId, (input: { agreement: ServiceAgreement; status: "sent" | "ended" }) => liveApi.setServiceAgreementStatus(participantId, input.agreement.id, { status: input.status }), (agreement) => `Service agreement ${agreement.version} marked ${agreement.status}.`);
  const primary = record.contacts.find((contact) => contact.isPrimary);
  const addButton = canManage && <button className="secondary-button" onClick={() => setCreating(true)}><Plus size={15} />New agreement</button>;
  const steps = ["draft", "sent", "active", "ended"] as const;
  function act(agreement: ServiceAgreement) {
    const next = agreementNext[agreement.status];
    if (!next) return;
    setProblem(undefined);
    if (next.status === "active") setSigning(agreement);
    else if (next.status === "ended") setEnding(agreement);
    else advance.mutate({ agreement, status: "sent" }, { onError: (error) => setProblem(problemFrom(error).message) });
  }
  return (
    <>
      <Card title="Service agreements" count={record.agreements.length} action={addButton || undefined}>
        {problem && <p role="alert" className="m-0 border-b border-danger/20 bg-danger/5 px-5 py-3 text-[13px] text-danger">{problem}</p>}
        {record.agreements.length ? (
          <ul className="m-0 list-none p-0">
            {record.agreements.map((agreement) => {
              const next = agreementNext[agreement.status];
              const plan = record.plans.find((item) => item.id === agreement.planId);
              const reached = steps.indexOf(agreement.status as (typeof steps)[number]);
              return (
                <li key={agreement.id} className="grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 border-t border-[#ecf0ed] px-5 py-4 first:border-t-0">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#f4f7f5] text-pine-700"><FileSignature className="size-[18px]" /></span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2"><strong className="truncate text-[14px] font-semibold text-ink">Version {agreement.version}</strong><StatusPill status={agreement.status} /></span>
                    <span className="block truncate text-[12.5px] text-muted">{formatDate(agreement.startsOn)} – {formatDate(agreement.endsOn)}{plan ? ` · ${managementLabel[plan.management]} plan` : ""}</span>
                    <span className="block truncate text-[12px] text-muted">{agreement.signedAt ? `Signed ${formatDate(agreement.signedAt)}${agreement.signedByName ? ` by ${agreement.signedByName}` : ""}` : "Not signed yet"}</span>
                  </span>
                  {canManage && next ? <button type="button" className={next.status === "ended" ? "secondary-button" : "primary-button"} disabled={advance.isPending} onClick={() => act(agreement)}>{next.label}</button> : <span />}
                  {reached >= 0 && <ol className="col-start-2 col-end-4 m-0 flex list-none flex-wrap items-center gap-1.5 p-0" aria-label={`Progress: ${agreement.status}`}>
                    {steps.map((step, index) => <li key={step} className="flex items-center gap-1.5"><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${index === reached ? "bg-pine-800 text-white" : index < reached ? "bg-[#e3f5ec] text-[#16815e]" : "bg-[#f1f5f3] text-muted"}`}>{sentence(step)}</span>{index < steps.length - 1 && <span className={`h-px w-3 ${index < reached ? "bg-[#16815e]" : "bg-[#d5dcd8]"}`} />}</li>)}
                  </ol>}
                </li>
              );
            })}
          </ul>
        ) : <EmptyState icon={FileSignature} title="No service agreements yet" body={canManage ? "Create a draft agreement, then track it as it is sent and signed." : "No service agreement has been recorded for this participant."} action={addButton || undefined} />}
      </Card>
      {creating && <AgreementModal participantId={participantId} plans={record.plans} agreements={record.agreements} onClose={() => setCreating(false)} />}
      {signing && <SignAgreementModal participantId={participantId} agreement={signing} suggestedSigner={primary?.name} onClose={() => setSigning(undefined)} />}
      {ending && <ConfirmModal title={`End agreement ${ending.version}?`} body="An ended agreement stays on the record but cannot be reopened. Create a new version to continue supports." confirmLabel="End agreement" icon={FileSignature} busy={advance.isPending} error={problem} onClose={() => setEnding(undefined)}
        onConfirm={() => advance.mutate({ agreement: ending, status: "ended" }, { onSuccess: () => setEnding(undefined), onError: (error) => setProblem(problemFrom(error).message) })} />}
    </>
  );
}

/* ── Timeline ─────────────────────────────────────────────────────────────── */
const timelineStyle: Record<TimelineKind, { icon: LucideIcon; tone: string }> = {
  note: { icon: MessageSquareText, tone: "bg-[#fbf3d9] text-[#8a6a12]" },
  shift_completed: { icon: CalendarCheck2, tone: "bg-[#e3f5ec] text-[#16815e]" },
  shift_cancelled: { icon: CalendarX2, tone: "bg-[#fbe6ea] text-[#c44d63]" },
  shift_upcoming: { icon: CalendarClock, tone: "bg-[#f4f6f5] text-ink" },
  document: { icon: FileText, tone: "bg-[#f1eafa] text-[#7a4bb5]" },
  agreement: { icon: FileSignature, tone: "bg-[#e3f0fb] text-[#1a6fb0]" },
  plan: { icon: WalletCards, tone: "bg-[#ebf0ed] text-pine-700" },
  contact: { icon: HeartHandshake, tone: "bg-[#f4f7f5] text-pine-700" },
  record: { icon: UserRoundPen, tone: "bg-[#f4f7f5] text-pine-700" },
};
const filters: Array<{ value: string; label: string; kinds?: TimelineKind[] }> = [
  { value: "all", label: "Everything" }, { value: "shifts", label: "Shifts", kinds: ["shift_completed", "shift_cancelled", "shift_upcoming"] }, { value: "notes", label: "Notes", kinds: ["note"] },
  { value: "documents", label: "Documents", kinds: ["document"] }, { value: "plans", label: "Plans & agreements", kinds: ["plan", "agreement"] }, { value: "changes", label: "Record changes", kinds: ["record", "contact"] },
];

function TimelineRow({ item }: { item: TimelineItem }) {
  const style = timelineStyle[item.kind] ?? timelineStyle.record;
  return (
    <li className="relative flex gap-3.5 pb-5 last:pb-0 [&:last-child>span[aria-hidden]]:hidden">
      <span className="absolute bottom-0 left-[17px] top-9 w-px bg-[#e5eae7]" aria-hidden />
      <span className={`relative grid size-9 shrink-0 place-items-center rounded-full ${style.tone}`}><style.icon className="size-4" /></span>
      <div className="min-w-0 flex-1 pt-0.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3"><strong className="text-[13.5px] font-semibold text-ink">{item.title}</strong><time dateTime={item.at} className="shrink-0 text-[12px] text-muted tabular-nums">{formatTime(item.at)}</time></div>
        {item.detail && <p className="m-0 mt-0.5 break-words text-[13px] leading-5 text-copy">{item.detail}</p>}
        {item.actor && <span className="mt-0.5 block text-[12px] text-muted">{item.kind.startsWith("shift") ? "Worker" : "By"} {item.actor}</span>}
      </div>
    </li>
  );
}

export function TimelineTab({ record }: TabProps) {
  const [filter, setFilter] = useState("all");
  const kinds = filters.find((item) => item.value === filter)?.kinds;
  const items = kinds ? record.timeline.filter((item) => kinds.includes(item.kind)) : record.timeline;
  // What has not happened yet reads soonest-first under "Coming up"; everything else is grouped by calendar day in the viewer's own time zone, newest first.
  const now = Date.now();
  const today = startOfToday().getTime();
  const groups: Array<{ key: string; label: string; items: TimelineItem[] }> = [];
  const comingUp = items.filter((item) => new Date(item.at).getTime() > now).sort((a, b) => a.at.localeCompare(b.at));
  if (comingUp.length) groups.push({ key: "coming-up", label: "Coming up", items: comingUp });
  for (const item of items) {
    if (new Date(item.at).getTime() > now) continue;
    const day = new Date(item.at); day.setHours(0, 0, 0, 0);
    const offset = Math.round((day.getTime() - today) / DAY_MS);
    const key = String(day.getTime());
    const group = groups.at(-1)?.key === key ? groups.at(-1)! : (groups.push({ key, label: offset === 0 ? "Today" : offset === -1 ? "Yesterday" : formatLongDay(day), items: [] }), groups.at(-1)!);
    group.items.push(item);
  }
  return (
    <Card title="Timeline" action={<Select size="sm" className="w-[200px]" ariaLabel="Filter timeline" value={filter} onChange={setFilter} options={filters.filter((item) => item.value !== "shifts" || record.available.shifts).map(({ value, label }) => ({ value, label }))} />}>
      {groups.length ? (
        <div className="grid gap-6 p-5">
          {groups.map((group) => (
            <section key={group.key} aria-label={group.label}>
              <h4 className="m-0 mb-3 text-[11.5px]! font-semibold! uppercase tracking-[.05em] text-muted">{group.label}</h4>
              <ol className="m-0 list-none p-0">{group.items.map((item) => <TimelineRow key={item.id} item={item} />)}</ol>
            </section>
          ))}
          {record.timeline.length >= 60 && <p className="m-0 text-[12px] text-muted">Showing the 60 most recent events.</p>}
        </div>
      ) : <EmptyState icon={History} title="Nothing here yet" body={filter === "all" ? "Activity appears as notes, shifts, documents and changes are recorded." : "No activity of this kind has been recorded."} compact={filter !== "all"} />}
    </Card>
  );
}

/* ── Overview ─────────────────────────────────────────────────────────────── */
export function OverviewTab({ record, canManage, canRoster, onTab, onAddNote }: TabProps & { canRoster: boolean; onTab: (tab: RecordTab) => void; onAddNote: () => void }) {
  const [addingPlan, setAddingPlan] = useState(false);
  const plan = currentPlanOf(record.plans);
  const { upcoming } = splitShifts(record.shifts);
  const more = (label: string, tab: RecordTab): ReactNode => <button type="button" className={textButton} onClick={() => onTab(tab)}>{label}<ArrowUpRight size={13} /></button>;
  return (
    <div className="grid gap-5">
      <Card title={plan && planState(plan).state === "ended" ? "Most recent plan" : plan && planState(plan).state === "upcoming" ? "Next plan" : "Current plan"} action={more("Plan & funding", "plan")}>
        {plan ? <PlanProgress plan={plan} /> : <EmptyState compact icon={WalletCards} title="No plan on file" body={canManage ? "Add the NDIS plan to track its dates and funding." : undefined} action={canManage ? <button className="secondary-button" onClick={() => setAddingPlan(true)}><Plus size={15} />Add plan</button> : undefined} />}
      </Card>

      {record.available.shifts && (
        <Card title="Next shifts" count={upcoming.length} action={more("All shifts", "shifts")}>
          {upcoming.length ? <ul className="m-0 list-none p-0">{upcoming.slice(0, 4).map((shift) => <ShiftRow key={shift.id} shift={shift} />)}</ul>
            : <EmptyState compact icon={CalendarClock} title="Nothing booked in the next 60 days" action={canRoster ? <button className="secondary-button" onClick={() => navigate({ page: "roster", action: "create-shift" })}><CalendarPlus size={15} />Create shift</button> : undefined} />}
        </Card>
      )}

      {record.available.notes && (
        <Card title="Latest notes" count={record.notes.length} action={<>{canManage && <button type="button" className={textButton} onClick={onAddNote}><Plus size={13} />Add note</button>}{more("All notes", "notes")}</>}>
          {record.notes.length ? <ul className="m-0 list-none p-0">{record.notes.slice(0, 3).map((note) => <NoteItem key={note.id} note={note} />)}</ul>
            : <EmptyState compact icon={StickyNote} title="No notes yet" body={canManage ? "Write the first note so the team shares the same picture." : undefined} />}
        </Card>
      )}
      {addingPlan && <PlanModal participantId={record.participant.id} onClose={() => setAddingPlan(false)} />}
    </div>
  );
}

/* ── Side rail: the same on every tab, so the right-hand side is never empty ── */
const preferenceLabel: Record<string, string> = { phone: "Phone call", sms: "Text message", email: "Email", in_person: "In person", representative: "Through their primary contact" };
const homeDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const showHomeDate = (date: string) => homeDate.format(new Date(`${date}T00:00:00Z`));
/** Where the participant lives (one of the provider's homes), with a link to the home. Hidden when homes are not set up. */
function HomeCard({ participantId }: { participantId: string }) {
  const homes = useQuery({ queryKey: ["homes", "participant", participantId], queryFn: () => homesApi.forParticipant(participantId), staleTime: 60_000, retry: false });
  const stays = homes.data ?? [];
  if (homes.isError || (homes.isSuccess && !stays.length)) return null;
  const current = stays.find((stay) => stay.when === "current");
  const next = stays.find((stay) => stay.when === "upcoming");
  const last = stays.find((stay) => stay.when === "past");
  const shown = current ?? next ?? last;
  const open = (homeId: string) => { window.location.hash = `#/homes?id=${homeId}`; };
  return (
    <Card title="Home" action={shown ? <button type="button" className={textButton} onClick={() => open(shown.homeId)}>Open<ArrowUpRight size={13} /></button> : undefined}>
      {homes.isLoading || !shown ? <div className="h-16" /> : (
        <button type="button" onClick={() => open(shown.homeId)} className="flex w-full items-center gap-3 border-0 bg-transparent p-4 text-left">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#f4f6f5] text-ink"><House className="size-[18px]" /></span>
          <span className="min-w-0">
            <strong className="block truncate text-[14px] font-semibold text-ink">{shown.roomName}, {shown.homeName}</strong>
            <span className="block text-[12.5px] text-muted">{current ? `Since ${showHomeDate(current.movesInOn)}${current.movesOutOn ? ` · moves out ${showHomeDate(current.movesOutOn)}` : ""}` : next ? `Moves in ${showHomeDate(next.movesInOn)}` : `Lived here until ${showHomeDate(last!.movesOutOn!)}`}</span>
            {current && next && <span className="block text-[12px] text-muted">Then {next.roomName}, {next.homeName} from {showHomeDate(next.movesInOn)}</span>}
          </span>
        </button>
      )}
    </Card>
  );
}

export function RecordRail({ record, canRoster, onTab }: { record: ParticipantRecord; canRoster: boolean; onTab: (tab: RecordTab) => void }) {
  const { participant } = record;
  const primary = record.contacts.find((contact) => contact.isPrimary) ?? record.contacts[0];
  const preferences = participant.communicationPreferences ?? {};
  const method = typeof preferences.preferredMethod === "string" ? preferenceLabel[preferences.preferredMethod] ?? sentence(preferences.preferredMethod) : undefined;
  const language = typeof preferences.language === "string" ? preferences.language : undefined;
  const activeAgreement = record.agreements.find((agreement) => agreement.status === "active");
  const { upcoming } = splitShifts(record.shifts);
  return (
    <aside className="grid content-start gap-5" aria-label="Record summary">
      <Card title="Key details">
        <dl className="m-0 grid gap-2.5 p-4">
          <Fact label="Phone" icon={Phone}>{participant.phone ? <a className="text-ink no-underline hover:underline" href={`tel:${participant.phone.replace(/\s+/g, "")}`}>{participant.phone}</a> : "Not recorded"}</Fact>
          <Fact label="Email" icon={Mail}>{participant.email ? <a className="text-ink no-underline hover:underline" href={`mailto:${participant.email}`}>{participant.email}</a> : "Not recorded"}</Fact>
          <div className="grid grid-cols-2 gap-2.5">
            <Fact label="Date of birth">{formatDate(participant.dateOfBirth)}</Fact>
            <Fact label="On file since">{formatDate(participant.createdAt)}</Fact>
          </div>
          <Fact label="Prefers to be contacted" icon={MessageSquareText}>{method ?? "No preference recorded"}{language ? ` · ${language}` : ""}{preferences.interpreterRequired === true ? " · interpreter required" : ""}</Fact>
        </dl>
        {typeof preferences.notes === "string" && preferences.notes && <p className="m-0 mx-4 mb-4 rounded-xl border border-line px-4 py-3 text-[12.5px] leading-5 text-copy">{preferences.notes}</p>}
      </Card>

      <HomeCard participantId={participant.id} />

      <Card title="Primary contact" action={<button type="button" className={textButton} onClick={() => onTab("contacts")}>{plural(record.contacts.length, "contact")}<ArrowUpRight size={13} /></button>}>
        {primary ? (
          <div className="p-4">
            <div className="flex items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#f1f5f3] text-[12px] font-semibold text-pine-700">{initialsOf(primary.name)}</span><div className="min-w-0"><strong className="block truncate text-[14px] font-semibold text-ink">{primary.name}</strong><span className="block truncate text-[12.5px] text-muted">{primary.relationship}{primary.isPrimary ? "" : " · not marked primary"}</span></div></div>
            <ContactLines contact={primary} />
          </div>
        ) : <EmptyState compact icon={CircleUserRound} title="No contact on file" />}
      </Card>

      <Card title="On the record">
        <ul className="m-0 list-none p-2">
          {([
            ["agreements", FileSignature, "Service agreement", activeAgreement ? `Version ${activeAgreement.version} active to ${formatDate(activeAgreement.endsOn)}` : record.agreements.length ? "None active" : "None on file"],
            ["documents", FolderOpen, "Documents", record.available.documents ? plural(record.documents.length, "file") : "Not available"],
            ...(canRoster || record.available.shifts ? [["shifts", CalendarDays, "Next shift", upcoming[0] ? formatDayTime(upcoming[0].startsAt) : "Nothing scheduled"] as const] : []),
            ["timeline", History, "Last activity", record.timeline.find((item) => new Date(item.at).getTime() <= Date.now()) ? formatDate(record.timeline.find((item) => new Date(item.at).getTime() <= Date.now())!.at) : "None"],
          ] as ReadonlyArray<readonly [RecordTab, LucideIcon, string, string]>).map(([tab, Icon, label, value]) => (
            <li key={tab}><button type="button" onClick={() => onTab(tab)} className="flex w-full items-center gap-3 rounded-lg border-0 bg-transparent px-2.5 py-2 text-left transition-colors hover:bg-[#f4f7f5]"><Icon className="size-4 shrink-0 text-muted" /><span className="min-w-0 flex-1"><span className="block text-[12px] text-muted">{label}</span><span className="block truncate text-[13px] font-medium text-ink">{value}</span></span><ArrowUpRight className="size-3.5 shrink-0 text-[#b4bdb8]" /></button></li>
          ))}
        </ul>
      </Card>
    </aside>
  );
}
