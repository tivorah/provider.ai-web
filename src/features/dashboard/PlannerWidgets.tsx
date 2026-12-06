/**
 * The Tasks and Appointments widgets. They use the dashboard's own card, row and form styles.
 *
 * Ticking a task off, or marking an appointment done, shows at once and is put back with a notice if the server says
 * no. Everyone keeps their own task list; managers also give tasks out, see the team's, and book appointments.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck2, Check, ChevronDown, ListChecks, MapPin, Pencil, Plus, Trash2, UserRound, X } from "lucide-react";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { liveApi } from "../../liveApi";
import type { AppointmentKind, DashboardData, DashboardPlanner, PlannerAppointment, PlannerTask } from "../../types";
import { Empty, Rows, WidgetCard, asDate, rowClass, shortDate, when } from "./InsightWidgets";

const DAY = 86_400_000;
/** YYYY-MM-DD in the viewer's own time zone. */
const dayKey = (date: Date) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
const daysFrom = (today: string, day: string) => Math.round((asDate(day).getTime() - asDate(today).getTime()) / DAY);
const time = new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit" });
const timeValue = (date: Date) => `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
const fieldLabel = "grid gap-1 text-[11.5px] font-medium text-muted";
const iconButton = "grid size-8 shrink-0 place-items-center rounded-lg border-0 bg-transparent text-muted transition-opacity hover:bg-[#f4f7f5] hover:text-ink focus-visible:opacity-100 group-hover:opacity-100";

/** Changes the dashboard's cached planner at once and hands back what to put back if the server refuses. */
function usePlannerCache() {
  const client = useQueryClient();
  return {
    async change(update: (planner: DashboardPlanner) => DashboardPlanner) {
      await client.cancelQueries({ queryKey: ["dashboard"] });
      const previous = client.getQueryData<DashboardData>(["dashboard"]);
      if (previous?.planner) client.setQueryData<DashboardData>(["dashboard"], { ...previous, planner: update(previous.planner) });
      return previous;
    },
    restore(previous?: DashboardData) { if (previous) client.setQueryData(["dashboard"], previous); },
    refresh() { return Promise.all([client.invalidateQueries({ queryKey: ["dashboard"] }), client.invalidateQueries({ queryKey: ["notifications"] })]); },
  };
}

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: Array<[T, string, number]>; onChange: (value: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="mx-6 mb-2 inline-flex w-fit gap-1 rounded-full border border-line bg-[#fafbfa] p-1">
      {options.map(([key, name, count]) => (
        <button key={key} type="button" role="radio" aria-checked={value === key} onClick={() => onChange(key)} className={`rounded-full border-0 px-3 py-1 text-[12px] font-medium transition-colors ${value === key ? "bg-white text-ink shadow-[0_1px_2px_rgba(20,22,26,.12)]" : "bg-transparent text-muted hover:text-ink"}`}>
          {name} <span className="tabular-nums text-muted">{count}</span>
        </button>
      ))}
    </div>
  );
}

function Notice({ text, onClose }: { text: string; onClose: () => void }) {
  return text ? (
    <p role="alert" className="mx-3 mb-2 flex items-start justify-between gap-2 rounded-lg border border-danger/20 bg-danger/5 p-2.5 text-[12.5px] text-danger">
      {text}<button onClick={onClose} aria-label="Dismiss" className="border-0 bg-transparent p-0 text-danger"><X size={14} /></button>
    </p>
  ) : null;
}

const FormShell = ({ onSubmit, children }: { onSubmit: (event: FormEvent<HTMLFormElement>) => void; children: ReactNode }) => (
  <form onSubmit={onSubmit} className="mx-3 mb-3 grid gap-2 rounded-xl border border-[#dfe4e1] bg-[#fafbfa] p-3">{children}</form>
);
const FormButtons = ({ busy, label, onCancel, error }: { busy: boolean; label: string; onCancel: () => void; error: string }) => (
  <>
    <span className="flex justify-end gap-2"><button type="button" onClick={onCancel} className="secondary-button">Cancel</button><button type="submit" disabled={busy} className="primary-button">{busy ? "Saving…" : label}</button></span>
    {error && <p role="alert" className="m-0 text-[12.5px] text-danger">{error}</p>}
  </>
);
const value = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

// ── Tasks ────────────────────────────────────────────────────────────────────
function TaskForm({ planner, task, onDone }: { planner: DashboardPlanner; task?: PlannerTask; onDone: () => void }) {
  const cache = usePlannerCache();
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: (input: Parameters<typeof liveApi.addTask>[0]) => (task ? liveApi.updateTask(task.id, input) : liveApi.addTask(input)),
    onSuccess: () => { onDone(); return cache.refresh(); },
    onError: (problem: Error) => setError(problem.message || "The task couldn’t be saved"),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const assignee = form.get("assigneeId");
    save.mutate({
      title: value(form, "title"), notes: value(form, "notes") || null, dueOn: value(form, "dueOn") || null,
      ...(assignee === null ? {} : { assigneeId: String(assignee) || null }),
      ...(planner.participants.length ? { participantId: value(form, "participantId") || null } : {}),
    });
  };
  const others = planner.people.filter((person) => person.id !== planner.me);
  return (
    <FormShell onSubmit={submit}>
      <input name="title" required minLength={2} maxLength={200} defaultValue={task?.title} autoFocus placeholder="What needs doing? e.g. Call Mari’s GP about her new medication" className="workspace-field" />
      <div className="grid gap-2 sm:grid-cols-2">
        <label className={fieldLabel}>Due<input type="date" name="dueOn" defaultValue={task?.dueOn ?? ""} className="workspace-field" /></label>
        {planner.canPlan && (
          <label className={fieldLabel}>For
            <select name="assigneeId" defaultValue={task ? task.assigneeId ?? "" : planner.me} className="workspace-field">
              <option value={planner.me}>Me</option>
              {others.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
              {task?.assigneeId && task.assigneeId !== planner.me && !others.some((person) => person.id === task.assigneeId) && <option value={task.assigneeId}>{task.assigneeName ?? "Former member"}</option>}
              <option value="">Anyone on the team</option>
            </select>
          </label>
        )}
        {planner.participants.length > 0 && (
          <label className={`${fieldLabel} sm:col-span-2`}>About
            <select name="participantId" defaultValue={task?.participantId ?? ""} className="workspace-field">
              <option value="">No participant</option>
              {planner.participants.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
        )}
      </div>
      <textarea name="notes" rows={2} maxLength={2000} defaultValue={task?.notes} placeholder="Notes (optional)" className="workspace-field min-h-14" />
      <FormButtons busy={save.isPending} label={task ? "Save task" : "Add task"} onCancel={onDone} error={error} />
    </FormShell>
  );
}

export function TasksWidget({ planner }: { planner: DashboardPlanner }) {
  const cache = usePlannerCache();
  const [view, setView] = useState<"mine" | "team">("mine");
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const today = dayKey(new Date());

  const mine = planner.tasks.filter((task) => task.assigneeId === planner.me || (!planner.canPlan && task.createdById === planner.me));
  const shown = view === "mine" || !planner.canPlan ? mine : planner.tasks;
  const openCount = (tasks: PlannerTask[]) => tasks.filter((task) => !task.doneAt).length;

  const toggle = useMutation({
    mutationFn: ({ id, done }: { id: string; done: boolean }) => liveApi.updateTask(id, { done }),
    onMutate: async ({ id, done }) => ({ previous: await cache.change((current) => ({ ...current, tasks: current.tasks.map((task) => (task.id === id ? { ...task, doneAt: done ? new Date().toISOString() : undefined } : task)) })) }),
    onError: (problem: Error, _input, context) => { cache.restore(context?.previous); setNotice(problem.message || "That task couldn’t be updated. It has been put back."); },
    onSettled: () => cache.refresh(),
  });
  const remove = useMutation({
    mutationFn: liveApi.removeTask,
    onMutate: async (id: string) => ({ previous: await cache.change((current) => ({ ...current, tasks: current.tasks.filter((task) => task.id !== id) })) }),
    onError: (problem: Error, _id, context) => { cache.restore(context?.previous); setNotice(problem.message || "That task couldn’t be deleted. It has been put back."); },
    onSettled: () => cache.refresh(),
  });

  const canChange = (task: PlannerTask) => planner.canPlan || task.createdById === planner.me;
  return (
    <WidgetCard title="Tasks" subtitle={planner.canPlan ? "Your to-do list, and what you’ve given the team" : "Your to-do list"} count={openCount(shown)}
      action={!adding ? <button onClick={() => { setAdding(true); setEditing(null); }} className="secondary-button"><Plus size={15} />Add</button> : undefined}>
      {planner.canPlan && <Segmented label="Whose tasks" value={view} onChange={setView} options={[["mine", "Mine", openCount(mine)], ["team", "Everyone", openCount(planner.tasks)]]} />}
      <Notice text={notice} onClose={() => setNotice("")} />
      {adding && <TaskForm planner={planner} onDone={() => setAdding(false)} />}
      {shown.length === 0 && !adding ? <Empty icon={ListChecks} good={planner.tasks.length > 0} title={view === "team" ? "No open tasks on the team" : "Nothing on your list"} copy={planner.canPlan ? "Add a task for yourself, or give one to someone on the team." : "Add a task to keep track of something you need to do."} />
        : <Rows items={shown} limit={6} render={(task) => {
          const done = Boolean(task.doneAt);
          const days = task.dueOn ? daysFrom(today, task.dueOn) : undefined;
          const overdue = !done && days !== undefined && days < 0;
          const who = task.assigneeId === planner.me ? (view === "team" ? "You" : undefined) : task.assigneeName ?? (task.assigneeId ? "Former member" : "Anyone");
          const meta = [who, task.participantName, task.createdById && task.createdById !== planner.me ? `From ${task.createdByName}` : undefined, done && task.doneByName && task.assigneeId !== planner.me ? `Done by ${task.doneByName}` : undefined].filter(Boolean).join(" · ");
          if (editing === task.id) return <li key={task.id} className="list-none"><TaskForm planner={planner} task={task} onDone={() => setEditing(null)} /></li>;
          return (
            <li key={task.id} className={`${rowClass} ${overdue ? "border-[#f6d9df]! bg-[#fef3f5]" : ""}`}>
              <button type="button" role="checkbox" aria-checked={done} onClick={() => toggle.mutate({ id: task.id, done: !done })} aria-label={done ? `Mark “${task.title}” not done` : `Mark “${task.title}” done`}
                className={`grid size-9 place-items-center rounded-full border-2 transition-colors ${done ? "border-[#16815e] bg-[#16815e] text-[#fff]" : "border-[#cfd6d2] bg-white text-transparent hover:border-[#16815e] hover:text-[#16815e]"}`}>
                <Check size={16} strokeWidth={2.6} />
              </button>
              <button type="button" onClick={() => setOpen(open === task.id ? null : task.id)} aria-expanded={open === task.id} className="min-w-0 border-0 bg-transparent p-0 text-left">
                <strong className={`flex items-center gap-1 text-sm font-medium ${done ? "text-muted line-through" : "text-ink"}`}><span className="truncate">{task.title}</span>{task.notes && <ChevronDown size={14} className={`shrink-0 text-muted transition-transform ${open === task.id ? "rotate-180" : ""}`} />}</strong>
                {meta && <span className="block truncate text-xs leading-5 text-muted">{meta}</span>}
                {open === task.id && task.notes && <span className="mt-1.5 block whitespace-pre-line text-[12.5px] leading-5 text-copy">{task.notes}</span>}
              </button>
              <span className="flex items-center gap-1">
                {canChange(task) && !done && <button onClick={() => { setEditing(task.id); setAdding(false); }} aria-label={`Edit “${task.title}”`} title="Edit" className={`${iconButton} opacity-0`}><Pencil size={14} /></button>}
                {canChange(task) && <button onClick={() => remove.mutate(task.id)} aria-label={`Delete “${task.title}”`} title="Delete" className={`${iconButton} opacity-0 hover:text-danger`}><Trash2 size={14} /></button>}
                {done ? <span className="rounded-full bg-[#e3f5ec] px-2.5 py-1 text-[11px] font-medium text-[#16815e]">Done</span>
                  : days !== undefined && <span title={shortDate.format(asDate(task.dueOn!))} className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${overdue ? "bg-[#fbe6ea] text-[#c44d63]" : days === 0 ? "bg-brand-600 text-[#fff]" : "bg-[#f4f7f5] text-copy"}`}>{overdue ? "Overdue" : days > 6 ? shortDate.format(asDate(task.dueOn!)) : when(days)}</span>}
              </span>
            </li>
          );
        }} />}
    </WidgetCard>
  );
}

// ── Appointments ─────────────────────────────────────────────────────────────
export const appointmentKindNames: Record<AppointmentKind, string> = { meeting: "Meeting", plan_review: "Plan review", medical: "Medical", home_visit: "Home visit", interview: "Interview", training: "Training", other: "Other" };
const kindTone: Record<AppointmentKind, string> = {
  meeting: "bg-[#eceeed] text-ink", plan_review: "bg-[#fee1c9] text-[#9a3712]", medical: "bg-[#fce7f3] text-[#a8326b]", home_visit: "bg-[#e3f5ec] text-[#16815e]",
  interview: "bg-[#dbeafe] text-[#1a5f9c]", training: "bg-[#ede9fe] text-[#6d3fb0]", other: "bg-[#f4f7f5] text-copy",
};
const duration = (from: string, to?: string) => {
  if (!to) return "";
  const minutes = Math.round((Date.parse(to) - Date.parse(from)) / 60_000);
  return minutes < 60 ? `${minutes} min` : minutes % 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes / 60} h`;
};

function AppointmentForm({ planner, appointment, onDone }: { planner: DashboardPlanner; appointment?: PlannerAppointment; onDone: () => void }) {
  const cache = usePlannerCache();
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: (input: Parameters<typeof liveApi.bookAppointment>[0]) => (appointment ? liveApi.updateAppointment(appointment.id, input) : liveApi.bookAppointment(input)),
    onSuccess: () => { onDone(); return cache.refresh(); },
    onError: (problem: Error) => setError(problem.message || "The appointment couldn’t be saved"),
  });
  const starts = appointment ? new Date(appointment.startsAt) : (() => { const next = new Date(Date.now() + 3_600_000); next.setMinutes(0, 0, 0); return next; })();
  const ends = appointment?.endsAt ? new Date(appointment.endsAt) : appointment ? undefined : new Date(starts.getTime() + 3_600_000);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const day = value(form, "day");
    const from = new Date(`${day}T${value(form, "from")}`);
    const toTime = value(form, "to");
    if (Number.isNaN(from.getTime())) return setError("Choose a day and a start time");
    const to = toTime ? new Date(`${day}T${toTime}`) : undefined;
    if (to && to <= from) return setError("The end is before the start");
    setError("");
    save.mutate({
      title: value(form, "title"), kind: value(form, "kind") as AppointmentKind, startsAt: from.toISOString(), endsAt: to ? to.toISOString() : null,
      location: value(form, "location") || null, attendeeId: value(form, "attendeeId") || null, notes: value(form, "notes") || null,
      ...(planner.participants.length ? { participantId: value(form, "participantId") || null } : {}),
    });
  };
  return (
    <FormShell onSubmit={submit}>
      <input name="title" required minLength={2} maxLength={160} defaultValue={appointment?.title} autoFocus placeholder="What is it? e.g. Plan review with Mari" className="workspace-field" />
      <div className="grid gap-2 sm:grid-cols-2">
        <label className={fieldLabel}>Kind
          <select name="kind" defaultValue={appointment?.kind ?? "meeting"} className="workspace-field">{(Object.keys(appointmentKindNames) as AppointmentKind[]).map((kind) => <option key={kind} value={kind}>{appointmentKindNames[kind]}</option>)}</select>
        </label>
        <label className={fieldLabel}>Day<input type="date" name="day" required defaultValue={dayKey(starts)} className="workspace-field" /></label>
        <label className={fieldLabel}>From<input type="time" name="from" required defaultValue={timeValue(starts)} className="workspace-field" /></label>
        <label className={fieldLabel}>To<input type="time" name="to" defaultValue={ends ? timeValue(ends) : ""} className="workspace-field" /></label>
        <label className={fieldLabel}>Who’s going
          <select name="attendeeId" defaultValue={appointment ? appointment.attendeeId ?? "" : planner.me} className="workspace-field">
            <option value="">Nobody yet</option>
            {planner.people.map((person) => <option key={person.id} value={person.id}>{person.id === planner.me ? `${person.name} (me)` : person.name}</option>)}
          </select>
        </label>
        {planner.participants.length > 0 && (
          <label className={fieldLabel}>Participant
            <select name="participantId" defaultValue={appointment?.participantId ?? ""} className="workspace-field">
              <option value="">None</option>
              {planner.participants.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
        )}
        <label className={`${fieldLabel} sm:col-span-2`}>Where<input name="location" maxLength={200} defaultValue={appointment?.location} placeholder="Address, room or video link" className="workspace-field" /></label>
      </div>
      <textarea name="notes" rows={2} maxLength={2000} defaultValue={appointment?.notes} placeholder="Notes (optional)" className="workspace-field min-h-14" />
      <FormButtons busy={save.isPending} label={appointment ? "Save appointment" : "Book appointment"} onCancel={onDone} error={error} />
    </FormShell>
  );
}

export function AppointmentsWidget({ planner }: { planner: DashboardPlanner }) {
  const cache = usePlannerCache();
  const [view, setView] = useState<"all" | "mine">("all");
  const [booking, setBooking] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [notice, setNotice] = useState("");
  const now = new Date();
  const today = dayKey(now);

  const upcoming = useMemo(() => planner.appointments.filter((item) => item.status !== "cancelled" && dayKey(new Date(item.startsAt)) >= today), [planner.appointments, today]);
  const mine = upcoming.filter((item) => item.attendeeId === planner.me);
  const shown = planner.canPlan && view === "all" ? upcoming : mine;
  const visible = all ? shown : shown.slice(0, 6);
  const days = visible.reduce<Array<[string, PlannerAppointment[]]>>((groups, item) => {
    const key = dayKey(new Date(item.startsAt));
    const last = groups.at(-1);
    if (last?.[0] === key) last[1].push(item); else groups.push([key, [item]]);
    return groups;
  }, []);

  const update = useMutation({
    mutationFn: ({ id, status }: { id: string; status: PlannerAppointment["status"] }) => liveApi.updateAppointment(id, { status }),
    onMutate: async ({ id, status }) => ({ previous: await cache.change((current) => ({ ...current, appointments: current.appointments.map((item) => (item.id === id ? { ...item, status } : item)) })) }),
    onError: (problem: Error, _input, context) => { cache.restore(context?.previous); setNotice(problem.message || "That appointment couldn’t be updated. It has been put back."); },
    onSettled: () => cache.refresh(),
  });
  const todayCount = upcoming.filter((item) => dayKey(new Date(item.startsAt)) === today && item.status === "scheduled").length;

  return (
    <WidgetCard title="Appointments" subtitle={todayCount ? `${todayCount} today · next two weeks` : "Meetings, reviews and visits · next two weeks"} count={shown.filter((item) => item.status === "scheduled").length}
      action={planner.canPlan && !booking ? <button onClick={() => { setBooking(true); setEditing(null); }} className="secondary-button"><Plus size={15} />Book</button> : undefined}>
      {planner.canPlan && <Segmented label="Whose appointments" value={view} onChange={setView} options={[["all", "Everyone", upcoming.length], ["mine", "Mine", mine.length]]} />}
      <Notice text={notice} onClose={() => setNotice("")} />
      {booking && <AppointmentForm planner={planner} onDone={() => setBooking(false)} />}
      {shown.length === 0 && !booking ? <Empty icon={CalendarCheck2} title="No appointments coming up" copy={planner.canPlan ? "Book plan reviews, home visits, medical appointments and meetings, and choose who goes." : "Appointments you’re going to appear here."} />
        : (
          <>
            <div className="stagger grid gap-1 p-3 pt-1">
              {days.map(([key, items]) => {
                const offset = daysFrom(today, key);
                return (
                  <section key={key} aria-label={shortDate.format(asDate(key))}>
                    <p className="m-0 px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[.06em] text-muted">{offset <= 1 ? `${when(offset)} · ` : ""}{shortDate.format(asDate(key))}</p>
                    <ul className="m-0 grid list-none gap-1.5 p-0">
                      {items.map((item) => {
                        if (editing === item.id) return <li key={item.id}><AppointmentForm planner={planner} appointment={item} onDone={() => setEditing(null)} /></li>;
                        const done = item.status === "done";
                        const past = !done && Date.parse(item.endsAt ?? item.startsAt) < now.getTime();
                        const canMark = planner.canPlan || item.attendeeId === planner.me;
                        const meta = [item.attendeeId === planner.me ? "You’re going" : item.attendeeName ? `${item.attendeeName} going` : planner.canPlan ? "Nobody going yet" : undefined, item.participantName ? `For ${item.participantName}` : undefined].filter(Boolean).join(" · ");
                        return (
                          <li key={item.id} className={`group grid grid-cols-[68px_1fr_auto] items-center gap-3 rounded-xl border border-transparent p-3 transition-colors hover:border-line hover:bg-[#faf9f8] ${done || past ? "opacity-70" : ""}`}>
                            <span className="text-center">
                              <strong className="block whitespace-nowrap text-[13px] font-semibold tabular-nums text-ink">{time.format(new Date(item.startsAt))}</strong>
                              <span className="block text-[11px] text-muted">{duration(item.startsAt, item.endsAt)}</span>
                            </span>
                            <span className="min-w-0">
                              <span className="flex items-center gap-2"><strong className={`truncate text-sm font-medium ${done ? "text-muted line-through" : "text-ink"}`}>{item.title}</strong><span className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${kindTone[item.kind]}`}>{appointmentKindNames[item.kind]}</span></span>
                              {meta && <span className="mt-0.5 flex items-center gap-1 truncate text-xs leading-5 text-muted"><UserRound size={12} className="shrink-0" />{meta}</span>}
                              {item.location && <span className="flex items-center gap-1 truncate text-xs leading-5 text-muted"><MapPin size={12} className="shrink-0" /><span className="truncate">{item.location}</span></span>}
                              {item.notes && <span className="mt-0.5 line-clamp-2 block whitespace-pre-line text-[12px] leading-5 text-copy">{item.notes}</span>}
                            </span>
                            <span className="flex items-center gap-1">
                              {cancelling === item.id ? (
                                <span className="flex items-center gap-1 text-[12px] text-copy">Cancel it?
                                  <button onClick={() => { setCancelling(null); update.mutate({ id: item.id, status: "cancelled" }); }} className="rounded-lg border-0 bg-[#fbe6ea] px-2 py-1 text-[12px] font-medium text-[#c44d63]">Yes</button>
                                  <button onClick={() => setCancelling(null)} className="rounded-lg border-0 bg-[#f4f7f5] px-2 py-1 text-[12px] font-medium text-copy">No</button>
                                </span>
                              ) : (
                                <>
                                  {planner.canPlan && !done && <button onClick={() => { setEditing(item.id); setBooking(false); }} aria-label={`Edit ${item.title}`} title="Edit" className={`${iconButton} opacity-0`}><Pencil size={14} /></button>}
                                  {planner.canPlan && !done && <button onClick={() => setCancelling(item.id)} aria-label={`Cancel ${item.title}`} title="Cancel appointment" className={`${iconButton} opacity-0 hover:text-danger`}><X size={15} /></button>}
                                  {done ? <button onClick={() => canMark && update.mutate({ id: item.id, status: "scheduled" })} disabled={!canMark} title={canMark ? "Mark not done" : undefined} className="rounded-full border-0 bg-[#e3f5ec] px-2.5 py-1 text-[11px] font-medium text-[#16815e]">Done</button>
                                    : canMark && <button onClick={() => update.mutate({ id: item.id, status: "done" })} className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-2.5 py-1 text-[11px] font-medium text-copy transition-colors hover:border-[#16815e] hover:text-[#16815e]"><Check size={12} />Done</button>}
                                </>
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
            </div>
            {shown.length > 6 && <button onClick={() => setAll((current) => !current)} className="mt-auto w-full border-0 border-t border-line bg-[#fbfcfb] py-3 text-[13px] font-medium text-ink transition-colors hover:bg-[#f4f6f5]">{all ? "Show fewer" : `Show all ${shown.length}`}</button>}
          </>
        )}
    </WidgetCard>
  );
}
