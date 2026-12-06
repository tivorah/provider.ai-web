import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, MapPin, Pencil, Plus, Repeat, RotateCcw, Trash2, UserRound, X } from "lucide-react";
import { useState } from "react";
import { Skeleton } from "../../components/Skeleton";
import { Tip } from "../../components/Tip";
import { ApiError, schedulesApi, type Schedule } from "../../liveApi";
import { dayLabel, longDay } from "./model";
import { ScheduleForm } from "./ScheduleForm";

const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const keyFor = (participantId?: string) => ["schedules", participantId ?? "all"];

/** One repeating schedule: what it is, who usually does it, its next dates (each can be skipped), and its controls. */
export function ScheduleCard({ schedule, showParticipant, canManage, onEdit }: { schedule: Schedule; showParticipant?: boolean; canManage: boolean; onEdit: () => void }) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [removeFuture, setRemoveFuture] = useState(true);
  const refresh = () => { void queryClient.invalidateQueries({ queryKey: ["schedules"] }); void queryClient.invalidateQueries({ queryKey: ["shifts"] }); };
  const fail = (cause: unknown, fallback: string) => notify(cause instanceof ApiError ? cause.message : fallback);
  // The switch moves the moment it is pressed, and goes back only if the save is refused.
  const pause = useMutation({
    mutationFn: (paused: boolean) => schedulesApi.update(schedule.id, { paused, applyToFuture: false }),
    onMutate: async (paused) => {
      await queryClient.cancelQueries({ queryKey: ["schedules"] });
      const snapshots = queryClient.getQueriesData<Schedule[]>({ queryKey: ["schedules"] });
      queryClient.setQueriesData<Schedule[]>({ queryKey: ["schedules"] }, (list) => list?.map((item) => (item.id === schedule.id ? { ...item, paused } : item)));
      return { snapshots };
    },
    onError: (cause, _paused, context) => { for (const [key, value] of context?.snapshots ?? []) queryClient.setQueryData(key, value); fail(cause, "The schedule could not be changed."); },
    onSuccess: (result, paused) => notify(paused ? "Paused. No new shifts are added; shifts already on the roster stay." : `Running again.${result.added ? ` ${plural(result.added, "shift")} added.` : ""}`),
    onSettled: refresh,
  });
  const skip = useMutation({ mutationFn: (date: string) => schedulesApi.skip(schedule.id, date), onSuccess: (result, date) => { notify(`${dayLabel(date)} skipped.${result.cancelled ? " Its shift was cancelled." : ""} It won't be added again.`); refresh(); }, onError: (cause) => fail(cause, "That date could not be skipped.") });
  const unskip = useMutation({ mutationFn: (date: string) => schedulesApi.unskip(schedule.id, date), onSuccess: (_result, date) => { notify(`${dayLabel(date)} is back on the roster.`); refresh(); }, onError: (cause) => fail(cause, "That date could not be put back.") });
  const remove = useMutation({ mutationFn: () => schedulesApi.remove(schedule.id, removeFuture), onSuccess: (result) => { notify(`Schedule deleted.${result.cancelled ? ` ${plural(result.cancelled, "upcoming shift")} cancelled.` : ""}`); refresh(); }, onError: (cause) => fail(cause, "The schedule could not be deleted.") });
  const busy = skip.isPending || unskip.isPending || remove.isPending;
  const waitingForIntake = schedule.participantStatus !== "active";

  return (
    <article className={`rounded-2xl border bg-white p-4 transition-[border-color,opacity] ${schedule.paused ? "border-dashed border-line opacity-80" : "border-line hover:border-[#dfe4e1]"}`}>
      <div className="flex flex-wrap items-start gap-3">
        <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${schedule.paused ? "bg-canvas text-muted" : "bg-[#f4f6f5] text-ink"}`}><Repeat className="size-[18px]" /></span>
        <div className="min-w-0 flex-1">
          {showParticipant && <strong className="block truncate text-[14.5px] font-semibold text-ink">{schedule.participantName}</strong>}
          <p className={`m-0 ${showParticipant ? "text-[13px] text-copy" : "text-[14px] font-semibold text-ink"}`}>{schedule.summary}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
            <span className="inline-flex items-center gap-1"><UserRound className="size-3.5" />{schedule.preferredWorkerName ? `Usually ${schedule.preferredWorkerName}` : "No usual worker"}</span>
            {schedule.location && <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{schedule.location}</span>}
            {schedule.supportRateName && <span>{schedule.supportRateName}</span>}
            {schedule.paused ? <span className="font-semibold text-[#9a6b00]">Paused</span>
              : waitingForIntake ? <Tip text="Shifts are added once they are an active participant."><span className="cursor-help font-semibold text-[#9a6b00]">Waits for intake to finish</span></Tip>
                : schedule.endsOn ? <span className="font-semibold text-copy">Ends {longDay(schedule.endsOn)}</span>
                  : <span className="font-semibold text-[#16815e]">Running</span>}
            {schedule.upcoming > 0 && <span>{plural(schedule.upcoming, "upcoming shift")}</span>}
          </div>
        </div>
        {canManage && (
          <div className="flex items-center gap-1.5">
            <Tip text={schedule.paused ? "Start adding shifts again" : "Stop adding new shifts. Shifts already on the roster stay."}>
              <button type="button" role="switch" aria-checked={!schedule.paused} aria-label={schedule.paused ? "Paused. Turn on" : "Running. Pause"} onClick={() => pause.mutate(!schedule.paused)}
                className={`relative h-6 w-10 rounded-full border-0 transition-colors duration-200 ${schedule.paused ? "bg-[#cfd5d2]" : "bg-brand-600"}`}><span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left] duration-200 ${schedule.paused ? "left-0.5" : "left-[18px]"}`} /></button>
            </Tip>
            <Tip text="Change the days, times or usual worker"><button type="button" className="icon-button" aria-label="Change schedule" onClick={onEdit}><Pencil className="size-4" /></button></Tip>
            <Tip text="Delete this schedule"><button type="button" className="icon-button" aria-label="Delete schedule" onClick={() => setConfirming((value) => !value)}><Trash2 className="size-4" /></button></Tip>
          </div>
        )}
      </div>
      {(schedule.nextDates.length > 0 || schedule.skips.length > 0) && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
          <span className="mr-1 text-[11.5px] font-semibold uppercase tracking-[.06em] text-muted">Next</span>
          {schedule.nextDates.map((date) => (
            <span key={date} className="inline-flex items-center gap-1 rounded-full bg-canvas py-1 pl-2.5 pr-1 text-[12px] font-medium text-ink">{dayLabel(date)}
              {canManage && <Tip text="Skip this one: its shift is cancelled and it won't be added again"><button type="button" disabled={busy} aria-label={`Skip ${dayLabel(date)}`} onClick={() => skip.mutate(date)} className="grid size-5 place-items-center rounded-full border-0 bg-transparent text-muted hover:bg-white hover:text-danger"><X className="size-3" /></button></Tip>}
            </span>
          ))}
          {schedule.skips.map((date) => (
            <span key={`skip-${date}`} className="inline-flex items-center gap-1 rounded-full border border-dashed border-line py-1 pl-2.5 pr-1 text-[12px] text-muted"><span className="line-through">{dayLabel(date)}</span>
              {canManage && <Tip text="Put this date back on the roster"><button type="button" disabled={busy} aria-label={`Put back ${dayLabel(date)}`} onClick={() => unskip.mutate(date)} className="grid size-5 place-items-center rounded-full border-0 bg-transparent text-muted hover:bg-white hover:text-ink"><RotateCcw className="size-3" /></button></Tip>}
            </span>
          ))}
        </div>
      )}
      {confirming && (
        <div className="pop-in mt-3 grid gap-2 rounded-xl border border-danger/25 bg-danger/5 p-3 text-[13px] text-copy">
          <strong className="font-semibold text-ink">Delete this schedule?</strong>
          {schedule.upcoming > 0 && <label className="flex cursor-pointer items-center gap-2"><input type="checkbox" className="size-4 accent-[var(--color-brand-600)]" checked={removeFuture} onChange={(event) => setRemoveFuture(event.target.checked)} />Also cancel its {plural(schedule.upcoming, "upcoming shift")} (ones changed by hand stay)</label>}
          <div className="flex flex-wrap gap-2"><button type="button" className="secondary-button min-h-9!" onClick={() => setConfirming(false)}>Keep it</button><button type="button" className="primary-button min-h-9! bg-danger!" disabled={remove.isPending} onClick={() => remove.mutate()}>{remove.isPending ? "Deleting…" : "Delete schedule"}</button></div>
        </div>
      )}
    </article>
  );
}

/** Every repeating schedule for one participant (or everyone), with a way to add another. */
export function ScheduleList({ participantId, canManage, showParticipant = !participantId, compact = false }: { participantId?: string; canManage: boolean; showParticipant?: boolean; compact?: boolean }) {
  const schedules = useQuery({ queryKey: keyFor(participantId), queryFn: () => schedulesApi.list(participantId), retry: false });
  const [editing, setEditing] = useState<Schedule | "new" | null>(null);
  const list = schedules.data ?? [];
  return (
    <div className="grid gap-2.5">
      {schedules.isLoading ? (
        <div className="grid gap-2.5" aria-label="Loading schedules">{[0, 1].map((row) => <div key={row} className="flex gap-3 rounded-2xl border border-line bg-white p-4"><Skeleton className="size-10 rounded-xl" /><div className="grid flex-1 gap-2"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-1/2" /><Skeleton className="h-6 w-3/4 rounded-full" /></div></div>)}</div>
      ) : schedules.isError ? (
        <p role="alert" className="m-0 rounded-xl border border-danger/20 bg-danger/5 p-4 text-[13px] text-danger">{schedules.error instanceof ApiError ? schedules.error.message : "Schedules could not be loaded."} <button type="button" className="border-0 bg-transparent p-0 font-semibold underline" onClick={() => void schedules.refetch()}>Try again</button></p>
      ) : list.length === 0 ? (
        <div className="grid justify-items-center gap-2 rounded-2xl border border-dashed border-line bg-white px-5 py-7 text-center">
          <span className="grid size-11 place-items-center rounded-2xl bg-[#f4f6f5] text-ink"><CalendarClock className="size-5" /></span>
          <strong className="text-[14px] font-semibold text-ink">No repeating schedule yet</strong>
          <p className="m-0 max-w-[380px] text-[12.5px] leading-5 text-muted">Support that happens every week (or every second week) can be set once. The roster adds the shifts for the weeks ahead and keeps adding them.</p>
        </div>
      ) : (
        <div className={`stagger grid gap-2.5 ${compact ? "" : "xl:grid-cols-2"}`}>{list.map((item) => <ScheduleCard key={item.id} schedule={item} showParticipant={showParticipant} canManage={canManage} onEdit={() => setEditing(item)} />)}</div>
      )}
      {canManage && <button type="button" className="secondary-button justify-self-start" onClick={() => setEditing("new")}><Plus className="size-4" />Add repeating schedule</button>}
      {editing && <ScheduleForm schedule={editing === "new" ? undefined : editing} participantId={participantId} onClose={() => setEditing(null)} />}
    </div>
  );
}
