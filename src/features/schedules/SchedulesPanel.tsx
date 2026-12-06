import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CalendarClock, Hammer, Repeat, TriangleAlert } from "lucide-react";
import { createPortal } from "react-dom";
import { Select } from "../../components/Select";
import { Skeleton } from "../../components/Skeleton";
import { Tip } from "../../components/Tip";
import { ApiError, schedulesApi, type RosterSettings } from "../../liveApi";
import { fieldLabel, Modal } from "../access/live/shared";
import { longDay } from "./model";
import { ScheduleList } from "./ScheduleList";

const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const when = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/**
 * From the Roster: every repeating schedule in one place, how far ahead the roster builds itself and whether new
 * shifts start as drafts, what is due right now, and a button to add it.
 */
export function SchedulesPanel({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: ["roster-settings"], queryFn: schedulesApi.settings, retry: false });
  const preview = useQuery({ queryKey: ["schedules", "due"], queryFn: () => schedulesApi.build({ dryRun: true }), retry: false });
  // Settings change on screen straight away and go back only if the save is refused.
  const save = useMutation({
    mutationFn: schedulesApi.saveSettings,
    onMutate: async (input: Partial<RosterSettings>) => {
      const previous = queryClient.getQueryData<RosterSettings>(["roster-settings"]);
      queryClient.setQueryData<RosterSettings>(["roster-settings"], (current) => (current ? { ...current, ...input } : current));
      return { previous };
    },
    onError: (cause, _input, context) => { if (context?.previous) queryClient.setQueryData(["roster-settings"], context.previous); notify(cause instanceof ApiError ? cause.message : "The setting could not be saved."); },
    onSettled: () => { void queryClient.invalidateQueries({ queryKey: ["schedules", "due"] }); },
  });
  const build = useMutation({
    mutationFn: () => schedulesApi.build({}),
    onSuccess: (result) => {
      notify(result.count ? `Added ${plural(result.count, "shift")} to the roster${result.open ? `. ${result.open} still ${result.open === 1 ? "needs" : "need"} a worker` : ""}.` : "Nothing new to add: the roster is already built.");
      void queryClient.invalidateQueries({ queryKey: ["shifts"] }); void queryClient.invalidateQueries({ queryKey: ["schedules"] });
    },
    onError: (cause) => notify(cause instanceof ApiError ? cause.message : "The roster could not be built. Try again."),
  });
  const due = preview.data;
  const rules = settings.data;

  return createPortal(
    <Modal title="Repeating schedules" icon={Repeat} onClose={onClose} width="max-w-[1040px]" busy={build.isPending}
      description="Support that repeats every week or fortnight. The roster adds these shifts for the weeks ahead, gives each to the usual worker when they can take it, and leaves the rest open.">
      <div className="grid gap-3 lg:grid-cols-[1.1fr_1fr]">
        <section aria-label="What's due" className="grid content-start gap-3 rounded-2xl border border-[#e6eae8] bg-[#f4f6f5]/60 p-4">
          {preview.isLoading ? <div className="grid gap-2"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-3.5 w-full" /><Skeleton className="h-3.5 w-5/6" /><Skeleton className="h-10 w-40 rounded-xl" /></div>
            : preview.isError ? <p className="m-0 text-[13px] text-danger">{preview.error instanceof ApiError ? preview.error.message : "Could not work out what's due."}</p>
              : due && (<>
                <div>
                  <strong className="block text-[15px] font-semibold text-ink">{due.count ? `${plural(due.count, "shift")} to add for the next ${plural(due.weeks, "week")}` : `The roster is built for the next ${plural(due.weeks, "week")}`}</strong>
                  <p className="m-0 mt-0.5 text-[12.5px] text-muted">{due.count ? `${due.count - due.open} with the usual worker${due.open ? `, ${due.open} would be left open` : ""}.` : `From ${plural(due.schedules, "running schedule")}. New dates are added as the weeks go by.`}</p>
                </div>
                {due.count > 0 && <ul className="m-0 grid max-h-44 list-none gap-1 overflow-y-auto p-0 text-[12.5px]">{due.shifts.slice(0, 30).map((shift) => (
                  <li key={`${shift.scheduleId}:${shift.occursOn}`} className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-lg bg-white px-2.5 py-1.5"><span className="font-medium text-ink">{shift.participantName} · {when.format(new Date(shift.startsAt))}</span>
                    {shift.workerName ? <span className="text-[#16815e]">{shift.workerName}</span> : <Tip text={shift.why ?? "No usual worker"}><span className="cursor-help font-semibold text-[#9a6b00]">Open</span></Tip>}</li>
                ))}</ul>}
                {due.endingSoon.map((item) => <p key={item.participantName + item.endsOn} className="m-0 flex gap-2 rounded-lg bg-[#fdf8e7] p-2.5 text-[12.5px] text-[#6f5510]"><TriangleAlert className="mt-0.5 size-4 shrink-0" /><span><strong className="font-semibold">{item.participantName}</strong>: {item.summary} ends {longDay(item.endsOn)}. Change its last day if support carries on.</span></p>)}
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="primary-button" disabled={build.isPending || !due.count} onClick={() => build.mutate()}><Hammer className="size-4" />{build.isPending ? "Adding…" : due.count ? `Add ${plural(due.count, "shift")} now` : "Nothing to add"}</button>
                  <button type="button" className="inline-flex items-center gap-1 border-0 bg-transparent p-0 text-[12.5px] font-semibold text-ink" onClick={() => { onClose(); window.dispatchEvent(new CustomEvent("provider-navigate", { detail: "bots" })); }}>Let Mason do this every morning<ArrowRight className="size-3.5" /></button>
                </div>
              </>)}
        </section>
        <section aria-label="Settings" className="grid content-start gap-3 rounded-2xl border border-line bg-white p-4">
          <strong className="flex items-center gap-2 text-[14px] font-semibold text-ink"><CalendarClock className="size-4 text-ink" />How the roster builds itself</strong>
          {!rules ? <div className="grid gap-2"><Skeleton className="h-11 w-full rounded-xl" /><Skeleton className="h-11 w-full rounded-xl" /></div> : (<>
            <label className={fieldLabel}>How far ahead
              <Select ariaLabel="How far ahead" value={String(rules.buildWeeks)} onChange={(value) => save.mutate({ buildWeeks: Number(value) })} options={[1, 2, 3, 4, 5, 6, 7, 8].map((weeks) => ({ value: String(weeks), label: plural(weeks, "week"), detail: weeks === 2 ? "Recommended" : undefined }))} />
            </label>
            <div className={fieldLabel}><span>New shifts start as</span>
              <div role="radiogroup" aria-label="New shifts start as" className="grid min-h-11 grid-cols-2 rounded-xl border border-line bg-canvas p-1">
                {(["draft", "published"] as const).map((value) => <button key={value} type="button" role="radio" aria-checked={rules.buildStatus === value} onClick={() => save.mutate({ buildStatus: value })}
                  className={`rounded-lg text-[12.5px] font-semibold transition-colors ${rules.buildStatus === value ? "bg-white text-ink shadow-[0_1px_3px_rgba(0,0,0,.12)]" : "text-muted"}`}>{value === "draft" ? "Drafts to check" : "Published to workers"}</button>)}
              </div>
              <span className="text-[12px] font-normal text-muted">{rules.buildStatus === "draft" ? "You publish them when you're happy. Workers can't see drafts." : "Workers see their shifts as soon as they're added."}</span>
            </div>
          </>)}
        </section>
      </div>
      <ScheduleList canManage showParticipant />
    </Modal>,
    document.body,
  );
}
