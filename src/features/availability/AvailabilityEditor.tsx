import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarOff, Clock, Copy, Plus, Trash2, TriangleAlert, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Select } from "../../components/Select";
import { Skeleton } from "../../components/Skeleton";
import { Tip } from "../../components/Tip";
import { ApiError, availabilityApi, type Availability, type AvailabilityChange, type AvailabilityWindow, type TimeOffInput, type TimeOffResult } from "../../liveApi";
import { fieldLabel } from "../access/live/shared";
import { addDays, availabilityPresets, clock, longDay, todayLocal, weekdays, windowsSummary } from "../schedules/model";

const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
const when = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const span = (startsOn: string, endsOn: string) => (startsOn === endsOn ? longDay(startsOn) : `${longDay(startsOn)} to ${longDay(endsOn)}`);
/** The time box can't say 24:00, so a finish of 00:00 means midnight at the end of the day. */
const toInput = (time: string) => (time === "24:00" ? "00:00" : time);
const fromInput = (time: string, isEnd: boolean) => (isEnd && time === "00:00" ? "24:00" : time);
const same = (a: AvailabilityWindow[], b: AvailabilityWindow[]) => JSON.stringify(a) === JSON.stringify(b);

/**
 * When someone can work: their weekly hours, and dates they are away. Workers set their own; coordinators can set it
 * for their staff. Matching (the open-shift bot, Sage and repeating schedules) only picks people who are available.
 */
export function AvailabilityEditor({ employeeId, canEdit = true, title }: { employeeId?: string; canEdit?: boolean; title?: string }) {
  const own = !employeeId;
  const queryClient = useQueryClient();
  const key = ["availability", employeeId ?? "me"];
  const current = useQuery({ queryKey: key, queryFn: () => (own ? availabilityApi.mine() : availabilityApi.of(employeeId!)), retry: false });
  const [draft, setDraft] = useState<AvailabilityWindow[] | null>(null);
  const [problem, setProblem] = useState("");
  useEffect(() => { if (current.data) setDraft(current.data.windows.map((window) => ({ ...window }))); }, [current.data]);
  const done = (next: Availability) => { queryClient.setQueryData(key, next); void queryClient.invalidateQueries({ queryKey: ["availability"] }); void queryClient.invalidateQueries({ queryKey: ["availability-warnings"] }); };
  const save = useMutation({
    mutationFn: (input: AvailabilityChange) => (own ? availabilityApi.saveMine(input) : availabilityApi.save(employeeId!, input)),
    onSuccess: (next, input) => { done(next); setProblem(""); notify("notSet" in input ? "Cleared. Matching treats them as available any time." : own ? "Saved. Shifts are offered to you in these hours." : "Saved."); },
    onError: (cause) => setProblem(cause instanceof ApiError ? cause.message : "Could not save. Check each finish is after its start."),
  });
  const windows = draft ?? [];
  const dirty = Boolean(current.data && draft && !(current.data.set && same(current.data.windows, draft)));
  const byDay = useMemo(() => weekdays.map(({ day }) => windows.map((window, index) => ({ window, index })).filter(({ window }) => window.weekday === day)), [windows]);
  const change = (index: number, patch: Partial<AvailabilityWindow>) => setDraft(windows.map((window, at) => (at === index ? { ...window, ...patch } : window)));
  const addWindow = (weekday: number) => { const theirs = windows.filter((window) => window.weekday === weekday); const last = theirs.at(-1); setDraft([...windows, last && last.ends !== "24:00" ? { weekday, starts: last.ends, ends: "24:00" } : { weekday, starts: "09:00", ends: "17:00" }].sort((a, b) => a.weekday - b.weekday || a.starts.localeCompare(b.starts))); };
  const copyMonday = () => { const monday = windows.filter((window) => window.weekday === 1); setDraft([...monday, ...[2, 3, 4, 5].flatMap((weekday) => monday.map((window) => ({ ...window, weekday }))), ...windows.filter((window) => window.weekday >= 6)]); };
  const invalid = windows.some((window) => window.ends <= window.starts);
  const name = own ? "You" : current.data?.name.split(" ")[0] ?? "They";

  if (current.isLoading) return <div className="grid gap-3 rounded-2xl border border-line bg-white p-4" aria-label="Loading availability"><Skeleton className="h-5 w-1/3" />{[0, 1, 2, 3].map((row) => <div key={row} className="flex gap-3"><Skeleton className="h-9 w-16 rounded-lg" /><Skeleton className="h-9 flex-1 rounded-lg" /></div>)}</div>;
  if (current.isError) return <p role="alert" className="m-0 rounded-xl border border-danger/20 bg-danger/5 p-4 text-[13px] text-danger">{current.error instanceof ApiError ? current.error.message : "Availability could not be loaded."} <button type="button" className="border-0 bg-transparent p-0 font-semibold underline" onClick={() => void current.refetch()}>Try again</button></p>;
  const data = current.data!;

  return (
    <div className="grid gap-4">
      <section aria-label="Weekly hours" className="grid gap-3 rounded-2xl border border-line bg-white p-4">
        <header className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <strong className="flex items-center gap-2 text-[14.5px] font-semibold text-ink"><Clock className="size-4 text-ink" />{title ?? (own ? "When you can work" : "Weekly hours")}</strong>
            <p className="m-0 mt-0.5 text-[12.5px] text-muted">{data.set ? (windowsSummary(data.windows).join(" · ") || `${name} said ${own ? "you're" : "they're"} not available on any day.`) : `${own ? "You haven't" : `${name} hasn't`} said yet, so ${own ? "you're" : "they're"} treated as available any time.`}</p>
          </div>
          {data.set ? <span className="text-[12px] font-semibold text-[#16815e]">Set</span> : <Tip text="Until hours are set, the open-shift bot and Sage can offer shifts at any time."><span className="cursor-help text-[12px] font-semibold text-[#9a6b00]">Not set</span></Tip>}
        </header>
        {canEdit && (
          <div className="flex flex-wrap gap-1.5">
            {availabilityPresets.map((preset) => <button key={preset.label} type="button" className="min-h-8 rounded-full border border-line bg-canvas px-3 text-[12px] font-medium text-copy hover:border-[#dfe4e1]" onClick={() => setDraft(preset.windows.map((window) => ({ ...window })))}>{preset.label}</button>)}
            <button type="button" className="inline-flex min-h-8 items-center gap-1 rounded-full border border-line bg-canvas px-3 text-[12px] font-medium text-copy hover:border-[#dfe4e1] disabled:opacity-50" disabled={!windows.some((window) => window.weekday === 1)} onClick={copyMonday}><Copy className="size-3" />Copy Monday to weekdays</button>
          </div>
        )}
        <ul className="m-0 grid list-none gap-1.5 p-0">
          {weekdays.map((item, dayIndex) => {
            const theirs = byDay[dayIndex]!;
            return (
              <li key={item.day} className="grid grid-cols-[52px_1fr] items-start gap-2 rounded-xl px-1 py-1 sm:grid-cols-[64px_1fr]">
                <span className={`pt-2 text-[13px] font-semibold ${theirs.length ? "text-ink" : "text-muted"}`}>{item.short}</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {theirs.length === 0 && <span className="pt-2 text-[12.5px] text-muted">Not available</span>}
                  {theirs.map(({ window, index }) => canEdit ? (
                    <span key={index} className={`inline-flex items-center gap-1 rounded-xl border bg-white p-1 ${window.ends <= window.starts && window.ends !== "24:00" ? "border-danger/60" : "border-line"}`}>
                      <input type="time" aria-label={`${item.long} from`} className="h-8 rounded-lg border-0 bg-canvas px-1.5 text-[12.5px]" value={toInput(window.starts)} step={900} onChange={(event) => change(index, { starts: event.target.value })} />
                      <span className="text-[12px] text-muted">to</span>
                      <input type="time" aria-label={`${item.long} until`} className="h-8 rounded-lg border-0 bg-canvas px-1.5 text-[12.5px]" value={toInput(window.ends)} step={900} onChange={(event) => change(index, { ends: fromInput(event.target.value, true) })} />
                      <button type="button" className="grid size-7 place-items-center rounded-lg border-0 bg-transparent text-muted hover:text-danger" aria-label={`Remove ${item.long} ${clock(window.starts)} to ${clock(window.ends)}`} onClick={() => setDraft(windows.filter((_, at) => at !== index))}><X className="size-3.5" /></button>
                    </span>
                  ) : <span key={index} className="rounded-full bg-canvas px-2.5 py-1 text-[12.5px] text-ink">{clock(window.starts)} to {clock(window.ends)}</span>)}
                  {canEdit && <button type="button" className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-dashed border-line px-2.5 text-[12px] font-medium text-muted hover:border-[#dfe4e1] hover:text-ink" onClick={() => addWindow(item.day)}><Plus className="size-3.5" />{theirs.length ? "Add hours" : "Available"}</button>}
                </div>
              </li>
            );
          })}
        </ul>
        {canEdit && <p className="m-0 text-[12px] text-muted">A finish of 12:00 am means midnight. For overnight work, add the evening and the next morning.</p>}
        {problem && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-2.5 text-[12.5px] font-medium text-danger">{problem}</p>}
        {canEdit && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <button type="button" className="primary-button" disabled={!dirty || invalid || save.isPending} onClick={() => save.mutate({ windows })}>{save.isPending ? "Saving…" : "Save hours"}</button>
            {dirty && <button type="button" className="secondary-button" onClick={() => setDraft(data.windows.map((window) => ({ ...window })))}>Undo changes</button>}
            {data.set && <Tip text="Go back to 'not set': treated as available any time"><button type="button" className="ml-auto border-0 bg-transparent p-0 text-[12.5px] font-semibold text-muted underline-offset-2 hover:underline" onClick={() => save.mutate({ notSet: true })}>Clear hours</button></Tip>}
          </div>
        )}
      </section>
      <TimeOff availability={data} employeeId={employeeId} canEdit={canEdit} onChanged={done} />
    </div>
  );
}

/** Dates someone is away (leave) or can't work (a one-off). Adding one says which of their shifts fall in it. */
function TimeOff({ availability, employeeId, canEdit, onChanged }: { availability: Availability; employeeId?: string; canEdit: boolean; onChanged: (next: Availability) => void }) {
  const own = !employeeId;
  const [adding, setAdding] = useState(false);
  const [input, setInput] = useState<TimeOffInput>({ startsOn: addDays(todayLocal(), 1), endsOn: addDays(todayLocal(), 1), kind: "leave", note: "" });
  const [clashes, setClashes] = useState<TimeOffResult["clashes"]>([]);
  const [problem, setProblem] = useState("");
  const add = useMutation({
    mutationFn: () => (own ? availabilityApi.addMyTimeOff(input) : availabilityApi.addTimeOff(employeeId!, input)),
    onSuccess: (result) => { onChanged(result.availability); setClashes(result.clashes); setAdding(false); setProblem(""); notify(result.clashes.length ? `Saved. ${result.clashes.length === 1 ? "There's a shift" : `There are ${result.clashes.length} shifts`} in that time${own ? ": your coordinator can see it on the roster." : "."}` : "Saved."); },
    onError: (cause) => setProblem(cause instanceof ApiError ? cause.message : "Could not save those dates."),
  });
  const remove = useMutation({
    mutationFn: (id: string) => (own ? availabilityApi.removeMyTimeOff(id) : availabilityApi.removeTimeOff(employeeId!, id)),
    onSuccess: (next) => { onChanged(next); setClashes([]); notify("Removed."); },
    onError: (cause) => notify(cause instanceof ApiError ? cause.message : "Could not remove it."),
  });
  const upcoming = availability.leave.filter((item) => item.endsOn >= todayLocal());
  return (
    <section aria-label="Time off" className="grid gap-3 rounded-2xl border border-line bg-white p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <strong className="flex items-center gap-2 text-[14.5px] font-semibold text-ink"><CalendarOff className="size-4 text-ink" />{own ? "Leave and days you can't work" : "Leave and unavailable days"}</strong>
        {canEdit && !adding && <button type="button" className="secondary-button min-h-9!" onClick={() => setAdding(true)}><Plus className="size-4" />Add dates</button>}
      </header>
      {upcoming.length === 0 && !adding && <p className="m-0 text-[12.5px] text-muted">Nothing coming up.</p>}
      {upcoming.length > 0 && <ul className="m-0 grid list-none gap-1.5 p-0">{upcoming.map((item) => (
        <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-canvas px-3 py-2 text-[13px]">
          <span className={`text-[12px] font-semibold ${item.kind === "leave" ? "text-ink" : "text-[#9a6b00]"}`}>{item.kind === "leave" ? "On leave" : "Unavailable"}</span>
          <span className="font-medium text-ink">{span(item.startsOn, item.endsOn)}</span>
          {item.note && <span className="text-muted">{item.note}</span>}
          {canEdit && <button type="button" className="ml-auto grid size-8 place-items-center rounded-lg border-0 bg-transparent text-muted hover:bg-white hover:text-danger" aria-label={`Remove ${span(item.startsOn, item.endsOn)}`} disabled={remove.isPending} onClick={() => remove.mutate(item.id)}><Trash2 className="size-4" /></button>}
        </li>
      ))}</ul>}
      {adding && (
        <form className="pop-in grid gap-3 rounded-xl border border-[#e6eae8] bg-[#f4f6f5]/50 p-3" onSubmit={(event) => { event.preventDefault(); if (input.endsOn < input.startsOn) return setProblem("The last day must be on or after the first."); add.mutate(); }}>
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_1.2fr]">
            <label className={fieldLabel}>First day<input type="date" className="workspace-field" value={input.startsOn} min={todayLocal()} required onChange={(event) => setInput({ ...input, startsOn: event.target.value, endsOn: input.endsOn < event.target.value ? event.target.value : input.endsOn })} /></label>
            <label className={fieldLabel}>Last day<input type="date" className="workspace-field" value={input.endsOn} min={input.startsOn} required onChange={(event) => setInput({ ...input, endsOn: event.target.value })} /></label>
            <label className={fieldLabel}>What it is<Select ariaLabel="What it is" value={input.kind} onChange={(value) => setInput({ ...input, kind: value as TimeOffInput["kind"] })} options={[{ value: "leave", label: "Leave", detail: "Holiday, sick leave and the like" }, { value: "unavailable", label: "Can't work", detail: "A one-off: study, an appointment" }]} /></label>
          </div>
          <label className={fieldLabel}><span>Note <span className="font-normal text-muted">(optional, seen by coordinators)</span></span><input className="workspace-field" maxLength={120} value={input.note} onChange={(event) => setInput({ ...input, note: event.target.value })} placeholder="e.g. Annual leave" /></label>
          {problem && <p role="alert" className="m-0 text-[12.5px] font-medium text-danger">{problem}</p>}
          <div className="flex flex-wrap gap-2"><button className="primary-button" disabled={add.isPending}>{add.isPending ? "Saving…" : "Save dates"}</button><button type="button" className="secondary-button" onClick={() => { setAdding(false); setProblem(""); }}>Cancel</button></div>
        </form>
      )}
      {clashes.length > 0 && (
        <div className="pop-in flex gap-2 rounded-xl border border-[#ecdcae] bg-[#fdf8e7] p-3 text-[12.5px] leading-5 text-[#6f5510]"><TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <div><strong className="font-semibold">{own ? "You have shifts in that time" : `${availability.name.split(" ")[0]} has shifts in that time`}</strong>
            <ul className="m-0 mt-1 list-disc pl-4">{clashes.map((clash) => <li key={clash.shiftId}>{when.format(new Date(clash.startsAt))}{clash.participantName ? ` · ${clash.participantName}` : ""}</li>)}</ul>
            <span>{own ? "Your coordinator sees a warning on the roster and will find someone else." : "They're flagged on the roster. Reassign them, or leave them for the open-shift filler."}</span></div>
        </div>
      )}
    </section>
  );
}
