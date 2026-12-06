import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Moon, Repeat, TriangleAlert } from "lucide-react";
import { useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Select } from "../../components/Select";
import { Tip } from "../../components/Tip";
import { ApiError, availabilityApi, financeApi, liveApi, schedulesApi, type Schedule } from "../../liveApi";
import { fieldLabel, Modal } from "../access/live/shared";
import { addDays, availabilityGaps, clock, length, longDay, overnight, todayLocal, weekdays } from "./model";

const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/**
 * Add or change a repeating schedule: which days, what time, how often, from when, and who usually does it.
 * Saving a new one adds its shifts to the roster straight away. Changing one moves the upcoming shifts it made,
 * unless the coordinator says to leave them.
 */
export function ScheduleForm({ schedule, participantId, onClose }: { schedule?: Schedule; participantId?: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [person, setPerson] = useState(schedule?.participantId ?? participantId ?? "");
  const [days, setDays] = useState<number[]>(schedule?.days ?? []);
  const [startTime, setStartTime] = useState(schedule?.startTime ?? "09:00");
  const [endTime, setEndTime] = useState(schedule?.endTime ?? "12:00");
  const [everyWeeks, setEveryWeeks] = useState<1 | 2>(schedule?.everyWeeks ?? 1);
  const [startsOn, setStartsOn] = useState(schedule?.startsOn ?? todayLocal());
  const [endsOn, setEndsOn] = useState(schedule?.endsOn ?? "");
  const [location, setLocation] = useState(schedule?.location ?? "");
  const [notes, setNotes] = useState(schedule?.notes ?? "");
  const [rate, setRate] = useState(schedule?.supportRateId ?? "");
  const [worker, setWorker] = useState(schedule?.preferredEmployeeId ?? "");
  const [applyToFuture, setApplyToFuture] = useState(true);
  const [problem, setProblem] = useState("");
  const [fields, setFields] = useState<Record<string, string[]>>({});

  const participants = useQuery({ queryKey: ["participants"], queryFn: liveApi.participants, enabled: !schedule && !participantId });
  const workers = useQuery({ queryKey: ["workers"], queryFn: liveApi.workers });
  const rates = useQuery({ queryKey: ["finance", "rates"], queryFn: financeApi.rates, retry: false });
  const team = useQuery({ queryKey: ["availability", "team"], queryFn: availabilityApi.team, retry: false });

  const save = useMutation({
    mutationFn: async () => {
      const input = { days, startTime, endTime, everyWeeks, startsOn, endsOn: endsOn || null, location: location.trim(), notes: notes.trim(), supportRateId: rate || null, preferredEmployeeId: worker || null };
      if (schedule) {
        const result = await schedulesApi.update(schedule.id, { ...input, applyToFuture });
        return [result.moved && `${plural(result.moved, "upcoming shift")} changed`, result.removed && `${plural(result.removed, "shift")} cancelled`, result.added && `${plural(result.added, "shift")} added`].filter(Boolean).join(", ");
      }
      const result = await schedulesApi.create({ ...input, participantId: person });
      const built = result.built;
      return built ? `${plural(built.created, "shift")} added for the next ${plural(built.weeks, "week")}${built.open ? `, ${built.open} still ${built.open === 1 ? "needs" : "need"} a worker` : ""}` : "";
    },
    onSuccess: (detail) => {
      void queryClient.invalidateQueries({ queryKey: ["schedules"] });
      void queryClient.invalidateQueries({ queryKey: ["shifts"] });
      notify(`${schedule ? "Schedule updated" : "Schedule saved"}${detail ? `. ${detail}.` : "."}`);
      onClose();
    },
    onError: (cause) => { setProblem(cause instanceof ApiError ? cause.message : "The schedule could not be saved. Try again."); setFields(cause instanceof ApiError ? cause.fields ?? {} : {}); },
  });

  const chosen = team.data?.find((item) => item.employeeId === worker);
  const gaps = worker ? availabilityGaps(chosen, days, startTime, endTime) : [];
  // Only time away that lands on one of this schedule's days (and while it runs) matters here.
  const hits = (item: { startsOn: string; endsOn: string }) => {
    for (let date = item.startsOn > startsOn ? item.startsOn : startsOn; date <= item.endsOn && (!endsOn || date <= endsOn); date = addDays(date, 1)) {
      if (days.includes(((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1)) return true;
    }
    return false;
  };
  const away = chosen?.leave.filter((item) => item.endsOn >= todayLocal() && hits(item)) ?? [];
  const nights = overnight(startTime, endTime);
  const toggleDay = (day: number) => setDays((current) => (current.includes(day) ? current.filter((item) => item !== day) : [...current, day].sort((a, b) => a - b)));
  const fieldError = (key: string) => fields[key]?.[0];
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setProblem(""); setFields({});
    if (!person) return setFields({ participantId: ["Choose who this is for"] });
    if (!days.length) return setFields({ days: ["Choose at least one day"] });
    if (startTime === endTime) return setFields({ endTime: ["The end must be different from the start"] });
    if (endsOn && endsOn < startsOn) return setFields({ endsOn: ["The last day must be on or after the first"] });
    save.mutate();
  };
  const activeWorkers = (workers.data ?? []).filter((item) => item.status === "active" || item.id === worker);

  return createPortal(
    <Modal title={schedule ? "Change repeating schedule" : "New repeating schedule"} icon={Repeat} busy={save.isPending} onClose={onClose} width="max-w-[720px]"
      description={schedule ? <>For {schedule.participantName}. Shifts already on the roster that someone moved or changed by hand are left as they are.</> : "Set it once. The roster adds the shifts for the weeks ahead, and keeps adding them."}
      onSubmit={submit}
      footer={<>
        <button type="button" className="secondary-button max-sm:min-h-11" onClick={onClose} disabled={save.isPending}>Cancel</button>
        <button className="primary-button max-sm:min-h-11" disabled={save.isPending}><CalendarClock className="size-4" />{save.isPending ? "Saving…" : schedule ? "Save changes" : "Save and add shifts"}</button>
      </>}>
      {!schedule && !participantId && (
        <label className={fieldLabel}>Participant
          <Select ariaLabel="Participant" searchable searchPlaceholder="Search participants…" placeholder={participants.isLoading ? "Loading…" : "Choose a participant"} value={person} onChange={setPerson}
            options={(participants.data ?? []).filter((item) => item.status === "active" || item.status === "intake").map((item) => ({ value: item.id, label: `${item.firstName} ${item.lastName}`, detail: item.status === "intake" ? "Intake: shifts start once they are active" : undefined }))} />
          {fieldError("participantId") && <span className="text-[12px] font-medium text-danger">{fieldError("participantId")}</span>}
        </label>
      )}
      <div className={fieldLabel}>
        <span>Days</span>
        <div role="group" aria-label="Days" className="flex flex-wrap gap-1.5">
          {weekdays.map((item) => {
            const on = days.includes(item.day);
            return <button key={item.day} type="button" aria-pressed={on} aria-label={item.long} onClick={() => toggleDay(item.day)}
              className={`min-h-10 min-w-[52px] rounded-xl border px-2.5 text-[13px] font-semibold transition-[background,border-color,color,scale] duration-150 active:scale-95 ${on ? "border-brand-500 bg-brand-600 text-[#fff]" : "border-line bg-white text-copy hover:border-[#dfe4e1]"}`}>{item.short}</button>;
          })}
          <button type="button" className="min-h-10 rounded-xl border border-dashed border-line px-3 text-[12px] font-medium text-muted hover:border-[#dfe4e1]" onClick={() => setDays([1, 2, 3, 4, 5])}>Weekdays</button>
        </div>
        {fieldError("days") && <span className="text-[12px] font-medium text-danger">{fieldError("days")}</span>}
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_1.3fr]">
        <label className={fieldLabel}>Starts<input type="time" className="workspace-field" value={startTime} onChange={(event) => setStartTime(event.target.value)} required step={300} /></label>
        <label className={fieldLabel}>Ends<input type="time" className="workspace-field" value={endTime} onChange={(event) => setEndTime(event.target.value)} required step={300} />{fieldError("endTime") && <span className="text-[12px] font-medium text-danger">{fieldError("endTime")}</span>}</label>
        <div className={fieldLabel}><span>How often</span>
          <div role="radiogroup" aria-label="How often" className="grid min-h-11 grid-cols-2 rounded-xl border border-line bg-canvas p-1">
            {([1, 2] as const).map((value) => <button key={value} type="button" role="radio" aria-checked={everyWeeks === value} onClick={() => setEveryWeeks(value)}
              className={`rounded-lg text-[12.5px] font-semibold transition-colors ${everyWeeks === value ? "bg-white text-ink shadow-[0_1px_3px_rgba(0,0,0,.12)]" : "text-muted"}`}>{value === 1 ? "Every week" : "Every 2 weeks"}</button>)}
          </div>
        </div>
      </div>
      {startTime !== endTime && <p className="m-0 -mt-1 flex items-center gap-1.5 text-[12.5px] text-muted">{nights && <Moon className="size-3.5 text-ink" />}{clock(startTime)} to {clock(endTime)}{nights ? " the next morning" : ""} · {length(startTime, endTime)}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={fieldLabel}>First day<input type="date" className="workspace-field" value={startsOn} onChange={(event) => setStartsOn(event.target.value)} required /></label>
        <label className={fieldLabel}><span className="flex items-center gap-1.5">Last day <span className="font-normal text-muted">(optional)</span></span><input type="date" className="workspace-field" value={endsOn} min={startsOn} onChange={(event) => setEndsOn(event.target.value)} />
          {fieldError("endsOn") ? <span className="text-[12px] font-medium text-danger">{fieldError("endsOn")}</span> : <span className="text-[12px] font-normal text-muted">{endsOn ? `Stops after ${longDay(endsOn)}.` : "Leave empty to keep going."}</span>}</label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={fieldLabel}><span className="flex items-center gap-1.5">Usual worker <Tip text="They get each shift when they are free, available and under 38 hours that week. When they are not, the shift is left open for the open-shift filler (or you) to fill."><span className="cursor-help text-muted">ⓘ</span></Tip></span>
          <Select ariaLabel="Usual worker" searchable searchPlaceholder="Search workers…" value={worker} onChange={setWorker} placeholder={workers.isLoading ? "Loading…" : "No usual worker"}
            options={[{ value: "", label: "No usual worker", detail: "Every shift starts open" }, ...activeWorkers.map((item) => { const said = team.data?.find((entry) => entry.employeeId === item.id); return { value: item.id, label: `${item.firstName} ${item.lastName}`, detail: said ? (said.set ? undefined : "Hasn't said when they can work") : undefined }; })]} />
        </label>
        <label className={fieldLabel}>Support item
          <Select ariaLabel="Support item" searchable searchPlaceholder="Search support items…" value={rate} onChange={setRate} disabled={rates.isError}
            placeholder={rates.isError ? "Their usual support item" : "Their usual support item"}
            options={[{ value: "", label: "Their usual support item", detail: "Set in Accounting & payroll" }, ...(rates.data ?? []).filter((item) => item.active || item.id === rate).map((item) => ({ value: item.id, label: item.name, detail: [item.code, `$${item.rate.toFixed(2)} per ${item.unit}`].filter(Boolean).join(" · ") }))]} />
        </label>
      </div>
      {worker && (gaps.length > 0 || away.length > 0) && (
        <p className="pop-in m-0 flex gap-2 rounded-xl border border-[#ecdcae] bg-[#fdf8e7] p-3 text-[12.5px] font-medium leading-5 text-[#6f5510]"><TriangleAlert className="mt-0.5 size-4 shrink-0" />
          <span>{gaps.length > 0 && <>{chosen?.name.split(" ")[0]} isn't available on {gaps.join(", ").replace(/, ([^,]*)$/, " or $1")} at these times. </>}{away.length > 0 && <>They're away {away.map((item) => item.startsOn === item.endsOn ? longDay(item.startsOn) : `${longDay(item.startsOn)} to ${longDay(item.endsOn)}`).join("; ")}. </>}Those shifts will be left open.</span></p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={fieldLabel}>Where<input className="workspace-field" value={location} maxLength={200} onChange={(event) => setLocation(event.target.value)} placeholder="e.g. Participant's home" /></label>
        <label className={fieldLabel}>Brief for the worker<input className="workspace-field" value={notes} maxLength={1000} onChange={(event) => setNotes(event.target.value)} placeholder="e.g. Morning routine and a walk" /></label>
      </div>
      {schedule && (
        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-canvas p-3 text-[13px] text-copy">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-brand-600)]" checked={applyToFuture} onChange={(event) => setApplyToFuture(event.target.checked)} />
          <span><strong className="font-semibold text-ink">Change all future shifts</strong><span className="block text-[12.5px] text-muted">Upcoming shifts from this schedule follow the change. Ones moved or edited by hand, and ones already started, stay as they are. Untick to only change shifts not on the roster yet.</span></span>
        </label>
      )}
      {problem && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] font-medium text-danger">{problem}</p>}
    </Modal>,
    document.body,
  );
}
