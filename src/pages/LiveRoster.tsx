import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AssistedTextarea } from "../components/AssistedTextarea";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CheckCircle2, Repeat, Sparkles, TriangleAlert } from "lucide-react";
import { Tip } from "../components/Tip";
import { ScheduleForm } from "../features/schedules/ScheduleForm";
import { SchedulesPanel } from "../features/schedules/SchedulesPanel";
import { PageHeader } from "../components/PageHeader";
import { RosterPage } from "../features/roster/RosterPage";
import { Select } from "../components/Select";
import { ApiError, availabilityApi, liveApi, schedulesApi, type Schedule, type ShiftUpdateInput } from "../liveApi";
import type { Shift } from "../types";

const field = "min-h-11 w-full rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-brand-500";
const pad = (value: number) => String(value).padStart(2, "0");
const toLocalInput = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
const format = (value: string) => new Intl.DateTimeFormat("en-AU", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

type FormState = { mode: "create"; startsAt?: Date; participantId?: string; employeeId?: string } | { mode: "edit"; shift: Shift };

export function LiveRoster({ role, canManage, createRequest }: { role: string; canManage?: boolean; createRequest: number }) {
  const manager = canManage ?? ["owner", "administrator", "roster_coordinator"].includes(role);
  const queryClient = useQueryClient();
  const roster = useQuery({ queryKey: ["shifts"], queryFn: liveApi.shifts });
  const people = useQuery({ queryKey: ["participants"], queryFn: liveApi.participants, enabled: manager });
  const workers = useQuery({ queryKey: ["workers"], queryFn: liveApi.workers, enabled: manager });
  const [form, setForm] = useState<FormState | null>(null);
  const [formError, setFormError] = useState("");
  const [panel, setPanel] = useState(false);
  const [changing, setChanging] = useState<Schedule | null>(null);
  // Repeating schedules (for the ↻ marker and "skip this one") and availability warnings (⚠ on the card).
  const schedules = useQuery({ queryKey: ["schedules", "all"], queryFn: () => schedulesApi.list(), enabled: manager, retry: false });
  const warnings = useQuery({ queryKey: ["availability-warnings"], queryFn: () => availabilityApi.warnings(), enabled: manager, retry: false, staleTime: 30_000 });
  const markers = useMemo(() => {
    const byId = new Map((schedules.data ?? []).map((item) => [item.id, item]));
    const found: Record<string, { repeats?: string; warning?: string }> = {};
    for (const shift of roster.data ?? []) if (shift.scheduleId) found[shift.id] = { repeats: `Repeats: ${byId.get(shift.scheduleId)?.summary ?? "from a repeating schedule"}` };
    for (const item of warnings.data ?? []) found[item.shiftId] = { ...found[item.shiftId], warning: `${item.workerName.split(" ")[0]}: ${item.reason.charAt(0).toLowerCase()}${item.reason.slice(1)}` };
    return found;
  }, [roster.data, schedules.data, warnings.data]);
  // The worker and times in the open form, so the worker can be checked against their availability as they are chosen.
  const [worker, setWorker] = useState("");
  const [times, setTimes] = useState({ start: "", end: "" });
  const [filter, setFilter] = useState("upcoming");
  const close = () => { setForm(null); setFormError(""); };
  const create = useMutation({ mutationFn: liveApi.createShift, onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["shifts"] }); queryClient.invalidateQueries({ queryKey: ["availability-warnings"] }); close(); } });
  const skip = useMutation({
    mutationFn: (shift: Shift) => schedulesApi.skip(shift.scheduleId!, shift.occursOn!),
    onSuccess: () => { window.dispatchEvent(new CustomEvent("provider-notice", { detail: "Skipped. This shift is cancelled and won't be added again." })); queryClient.invalidateQueries({ queryKey: ["shifts"] }); queryClient.invalidateQueries({ queryKey: ["schedules"] }); close(); },
    onError: (error) => setFormError(error instanceof ApiError ? error.message : "Could not skip this shift."),
  });
  // Optimistic update: apply the patch to the cached roster, roll back on failure, then refetch either way.
  const update = useMutation({
    mutationFn: ({ id, input }: { id: string; input: ShiftUpdateInput }) => liveApi.updateShift(id, input),
    onMutate: async ({ id, input }) => {
      await queryClient.cancelQueries({ queryKey: ["shifts"] });
      const previous = queryClient.getQueryData<Shift[]>(["shifts"]);
      queryClient.setQueryData<Shift[]>(["shifts"], (current) => current?.map((shift) => {
        if (shift.id !== id) return shift;
        const next: Shift = { ...shift, ...(input.startsAt && input.endsAt ? { startsAt: input.startsAt, endsAt: input.endsAt } : {}) };
        if (input.status) next.status = shift.status === "in_progress" ? shift.status : input.status;
        if (input.location !== undefined) next.location = input.location;
        if (input.notes !== undefined) next.notes = input.notes;
        if (input.employeeId !== undefined) {
          const worker = workers.data?.find((item) => item.id === input.employeeId);
          next.employeeId = input.employeeId ?? undefined;
          next.workerName = worker ? `${worker.firstName} ${worker.lastName}` : undefined;
        }
        return next;
      }));
      return { previous };
    },
    onError: (_error, _variables, context) => { if (context?.previous) queryClient.setQueryData(["shifts"], context.previous); },
    onSettled: () => { queryClient.invalidateQueries({ queryKey: ["shifts"] }); queryClient.invalidateQueries({ queryKey: ["availability-warnings"] }); },
  });
  const openCreate = (startsAt?: Date, prefill?: { participantId?: string; employeeId?: string }) => { create.reset(); setFormError(""); setForm({ mode: "create", startsAt, ...prefill }); };
  const openEdit = (shiftId: string) => {
    const shift = roster.data?.find((item) => item.id === shiftId);
    if (!shift) return;
    setFormError("");
    setForm({ mode: "edit", shift });
  };
  useEffect(() => { if (manager && createRequest > 0) openCreate(); }, [createRequest, manager]);
  useEffect(() => {
    if (!form) return;
    const start = form.mode === "edit" ? new Date(form.shift.startsAt) : form.startsAt;
    const end = form.mode === "edit" ? new Date(form.shift.endsAt) : start ? new Date(start.getTime() + 3 * 3_600_000) : undefined;
    setWorker(form.mode === "edit" ? form.shift.employeeId ?? "" : form.employeeId ?? "");
    setTimes({ start: start ? toLocalInput(start) : "", end: end ? toLocalInput(end) : "" });
  }, [form]);
  const formShift = form?.mode === "edit" ? form.shift : undefined;
  const validTimes = Boolean(times.start && times.end && new Date(times.end) > new Date(times.start));
  const check = useQuery({
    queryKey: ["availability-check", worker, times.start, times.end, formShift?.id],
    queryFn: () => availabilityApi.check({ employeeId: worker, startsAt: new Date(times.start).toISOString(), endsAt: new Date(times.end).toISOString(), shiftId: formShift?.id, participantId: formShift?.participantId }),
    enabled: manager && Boolean(form) && Boolean(worker) && validTimes, retry: false, staleTime: 15_000,
  });
  const matches = useQuery({
    queryKey: ["shift-matches", formShift?.id], queryFn: () => availabilityApi.matches(formShift!.id),
    enabled: manager && Boolean(formShift) && !["completed", "in_progress", "cancelled"].includes(formShift?.status ?? ""), retry: false, staleTime: 15_000,
  });
  const scheduleOf = formShift?.scheduleId ? schedules.data?.find((item) => item.id === formShift.scheduleId) : undefined;
  const now = Date.now();
  const visible = (roster.data ?? []).filter((shift) => filter === "all" || (filter === "upcoming" ? new Date(shift.endsAt).getTime() >= now && shift.status !== "cancelled" : shift.status === filter));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form) return;
    const data = new FormData(event.currentTarget);
    const startsAt = new Date(String(data.get("startsAt"))).toISOString();
    const endsAt = new Date(String(data.get("endsAt"))).toISOString();
    if (new Date(endsAt) <= new Date(startsAt)) return setFormError("End must be after the start.");
    // Creating: the button pressed decides (draft or publish). Editing: the Visibility field does.
    const pressed = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("data-status");
    const status = (pressed || (data.get("status") ? String(data.get("status")) : undefined)) as "draft" | "published" | undefined;
    const details = { startsAt, endsAt, location: String(data.get("location")).trim(), notes: String(data.get("notes")).trim() };
    if (form.mode === "create") {
      create.mutate({ ...details, participantId: String(data.get("participantId")), employeeId: String(data.get("employeeId")) || undefined, status: status ?? "published" });
      return;
    }
    try {
      await update.mutateAsync({ id: form.shift.id, input: { ...details, employeeId: String(data.get("employeeId")) || null, ...(status ? { status } : {}) } });
      close();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not save the shift.");
    }
  }

  const editing = form?.mode === "edit" ? form.shift : undefined;
  const prefillStart = editing ? new Date(editing.startsAt) : form?.mode === "create" ? form.startsAt : undefined;
  const prefillEnd = editing ? new Date(editing.endsAt) : prefillStart ? new Date(prefillStart.getTime() + 3 * 3_600_000) : undefined;
  const saving = create.isPending || (editing ? update.isPending : false);
  const createForm = form && <div className="fixed inset-0 z-[130] grid place-items-center overflow-y-auto app-backdrop p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
    <form key={editing?.id ?? "new"} onSubmit={submit} className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-xl">
      <div className="flex justify-between"><h2 className="text-xl font-semibold">{editing ? "Edit shift" : "Create shift"}</h2><button type="button" aria-label="Close" onClick={close}>✕</button></div>
      {editing?.scheduleId && (
        <div className="grid gap-2 rounded-xl border border-[#e6eae8] bg-[#f4f6f5]/60 p-3 text-[12.5px] text-copy">
          <span className="flex items-start gap-2"><Repeat className="mt-0.5 size-4 shrink-0 text-ink" /><span><strong className="font-semibold text-ink">From a repeating schedule.</strong> {scheduleOf?.summary ?? ""}{scheduleOf ? "." : ""} Changes here only affect this shift.</span></span>
          {!["completed", "in_progress", "cancelled"].includes(editing.status) && <span className="flex flex-wrap gap-2">
            <Tip text="Cancel this one shift. The schedule carries on, and this date won't be added again."><button type="button" className="secondary-button min-h-9!" disabled={skip.isPending} onClick={() => skip.mutate(editing)}>{skip.isPending ? "Skipping…" : "Skip this one"}</button></Tip>
            {scheduleOf && <Tip text="Change the days, time or usual worker for every shift from now on"><button type="button" className="secondary-button min-h-9!" onClick={() => { setChanging(scheduleOf); close(); }}>Change all future</button></Tip>}
          </span>}
        </div>
      )}
      {editing
        ? <div className="text-xs font-medium">Participant<p className="mt-1 rounded-xl border border-line bg-canvas px-3 py-3 text-sm">{editing.participantName}</p></div>
        : <label className="block text-xs font-medium">Participant<Select className="mt-1.5" name="participantId" required defaultValue={form?.mode === "create" ? form.participantId : undefined} searchable placeholder="Select participant" searchPlaceholder="Search participants…" options={(people.data ?? []).filter((person) => person.status === "active").map((person) => ({ value: person.id, label: `${person.firstName} ${person.lastName}`, detail: person.ndisNumber ? `NDIS ${person.ndisNumber}` : undefined }))} /></label>}
      <label className="block text-xs font-medium">Worker<Select className="mt-1.5" name="employeeId" value={worker} onChange={setWorker} searchable searchPlaceholder="Search workers…" options={[{ value: "", label: "Unassigned (open shift)" }, ...(workers.data ?? []).filter((worker) => worker.status === "active" || worker.id === editing?.employeeId).map((worker) => ({ value: worker.id, label: `${worker.firstName} ${worker.lastName}`, detail: worker.jobTitle }))]} />
        {worker && check.data && (check.data.ok
          ? <span className="mt-1.5 flex items-center gap-1.5 text-[12px] font-medium text-[#16815e]"><CheckCircle2 className="size-3.5" />{check.data.availabilitySet ? "Available then, with no clash" : "No clash. They haven't said when they can work yet"}</span>
          : <span role="status" className="mt-1.5 flex items-start gap-1.5 rounded-lg bg-[#fdf8e7] px-2.5 py-1.5 text-[12px] font-medium text-[#6f5510]"><TriangleAlert className="mt-0.5 size-3.5 shrink-0" />{check.data.reason}. You can still assign them; the roster will flag it.</span>)}
        {matches.data && matches.data.matches.length > 0 && (
          <span className="mt-2 flex flex-wrap items-center gap-1.5"><span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-ink"><Sparkles className="size-3.5" />Best matches</span>
            {matches.data.matches.slice(0, 3).map((match) => <Tip key={match.id} text={match.why}><button type="button" onClick={() => setWorker(match.id)} className={`min-h-8 rounded-full border px-2.5 text-[12px] font-medium transition-colors ${worker === match.id ? "border-brand-500 bg-[#f4f6f5] text-ink" : "border-line bg-white text-copy hover:border-[#dfe4e1]"}`}>{match.name}{match.supportedBefore ? " ★" : ""}</button></Tip>)}
          </span>
        )}
      </label>
      <div className="grid gap-3 sm:grid-cols-2"><label className="text-xs font-medium">Start<input className={field} name="startsAt" type="datetime-local" defaultValue={prefillStart && toLocalInput(prefillStart)} required onChange={(event) => setTimes((value) => ({ ...value, start: event.target.value }))} /></label><label className="text-xs font-medium">End<input className={field} name="endsAt" type="datetime-local" defaultValue={prefillEnd && toLocalInput(prefillEnd)} required onChange={(event) => setTimes((value) => ({ ...value, end: event.target.value }))} /></label></div>
      <label className="block text-xs font-medium">Location<input className={field} name="location" maxLength={200} defaultValue={editing?.location} /></label>
      <label className="block text-xs font-medium">Worker brief<AssistedTextarea kind="note" className={`${field} min-h-20 py-3`} name="notes" maxLength={1000} defaultValue={editing?.notes} /></label>
      {!editing ? null : editing.status === "in_progress"
        ? <p className="rounded-xl bg-canvas p-3 text-xs text-muted">This shift is in progress, so its visibility can't change.</p>
        : <label className="block text-xs font-medium">Visibility<Select className="mt-1.5" name="status" defaultValue={editing?.status === "draft" ? "draft" : "published"} options={[{ value: "published", label: editing ? "Published" : "Publish now", detail: "Visible to the assigned worker" }, { value: "draft", label: editing ? "Draft" : "Save draft", detail: "Hidden from workers until published" }]} /></label>}
      {(formError || create.isError) && <p role="alert" className="text-sm text-red-700">{formError || create.error?.message}</p>}
      {(people.isError || workers.isError) && <p role="alert" className="text-sm text-red-700">Could not load participants or workers. Close and retry.</p>}
      {editing
        ? <button className="primary-button w-full justify-center" disabled={saving || people.isError || workers.isError}>{saving ? "Saving…" : "Save changes"}</button>
        : <div className="grid gap-2">
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="submit" data-status="draft" className="secondary-button justify-center" disabled={saving || people.isError || workers.isError}>{saving ? "Saving…" : "Create as draft"}</button>
            <button type="submit" data-status="published" className="primary-button justify-center" disabled={saving || people.isError || workers.isError}>{saving ? "Saving…" : "Create and publish"}</button>
          </div>
          <p className="m-0 text-[11.5px] leading-4 text-muted">A draft stays hidden from the worker, even once assigned, until you publish it here or with “Publish drafts” on the roster.</p>
        </div>}
    </form>
  </div>;

  if (manager) {
    const notice = roster.isError
      ? <div className="mb-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">Could not load the roster. <button className="underline" onClick={() => roster.refetch()}>Retry</button></div>
      : roster.data?.length === 0
        ? <p className="mb-3 rounded-xl border border-line bg-white p-4 text-sm text-muted">No shifts yet. Use Create shift or click an empty time slot to add one.</p>
        : null;
    return <>{panel && <SchedulesPanel onClose={() => setPanel(false)} />}{changing && <ScheduleForm schedule={changing} onClose={() => setChanging(null)} />}<RosterPage live={{
      shifts: roster.data ?? [],
      loading: roster.isLoading,
      notice,
      overlay: createForm,
      onCreate: openCreate,
      onEdit: openEdit,
      onUpdate: (id, patch) => update.mutateAsync({ id, input: patch }),
      markers,
      workerDetails: Object.fromEntries((workers.data ?? []).map((worker) => [worker.id, worker.email ?? worker.jobTitle ?? ""]).filter(([, detail]) => detail)),
      headerActions: <Tip text="Support that repeats every week or fortnight, and how the roster builds itself"><button className="secondary-button" onClick={() => setPanel(true)}><Repeat className="size-4" />Repeating schedules{schedules.data?.length ? <span className="rounded-full bg-[#f4f6f5] px-1.5 text-[11px] font-semibold text-ink tabular-nums">{schedules.data.filter((item) => !item.paused).length}</span> : null}</button></Tip>,
    }} /></>;
  }

  return <section className="mx-auto max-w-6xl space-y-5 p-4 sm:p-8">
    <PageHeader category="Care delivery" title="Roster" description="Plan support and track worker completion.">{manager && <button className="primary-button" onClick={() => openCreate()}>Create shift</button>}</PageHeader>
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex gap-2">{["upcoming", "all", "completed"].map((item) => <button key={item} className={`min-h-10 rounded-full px-4 text-xs font-semibold capitalize ${filter === item ? "bg-brand-700 text-white" : "border border-line bg-white text-muted"}`} onClick={() => setFilter(item)}>{item}</button>)}</div><button className="text-xs font-semibold text-ink" onClick={() => roster.refetch()}>Refresh</button></div>
    {roster.isLoading ? <p className="p-6 text-sm text-muted">Loading roster…</p> : roster.isError ? <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">Could not load the roster. <button className="underline" onClick={() => roster.refetch()}>Retry</button></div> : visible.length === 0 ? <div className="rounded-xl border border-line bg-white p-8 text-center text-sm text-muted">No shifts in this view.</div> : <div className="grid gap-3">{visible.map((shift) => <article key={shift.id} className="grid gap-3 rounded-xl border border-line bg-white p-5 sm:grid-cols-[1fr_auto]"><div><span className="text-xs font-semibold text-ink">{format(shift.startsAt)} – {format(shift.endsAt)}</span><h2 className="mt-2 text-base font-semibold">{shift.participantName}</h2><p className="mt-1 text-xs text-muted">{shift.workerName ?? "Unassigned"} · {shift.location || "Location to be confirmed"}</p>{shift.completionNote && <p className="mt-3 max-w-2xl rounded-lg bg-canvas p-3 text-sm leading-6">{shift.completionNote}</p>}</div><span className="h-fit rounded-full bg-canvas px-3 py-1.5 text-xs capitalize text-muted">{shift.status.replaceAll("_", " ")}</span></article>)}</div>}
    {createForm}
  </section>;
}
