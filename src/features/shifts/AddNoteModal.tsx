import { useMutation, useQuery } from "@tanstack/react-query";
import { NotebookPen, UserRound, UsersRound } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { AssistedTextarea } from "../../components/AssistedTextarea";
import { Select } from "../../components/Select";
import { ApiError, liveApi } from "../../liveApi";
import type { ShiftNote, Wellbeing } from "../../types";
import { fieldLabel, Modal } from "../access/live/shared";
import { INCIDENT_NUMBER, IncidentNumberField } from "../incidents/IncidentNumberField";

const day = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short" });
const time = new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit" });
const wellbeing: [Wellbeing, string][] = [["great", "Great"], ["good", "Good"], ["okay", "Okay"], ["low", "Low"], ["distressed", "Distressed"]];
const statusName: Record<string, string> = { published: "Scheduled", in_progress: "In progress", completed: "Completed", draft: "Draft" };

/**
 * A supervisor records a shift note themselves, for example after a worker reports by phone.
 * They pick the shift from a list that shows the participant and who worked it, so the note lands on the right record.
 */
export function AddNoteModal({ onClose, onAdded }: { onClose: () => void; onAdded: (note: ShiftNote) => void }) {
  const [shiftId, setShiftId] = useState("");
  const [kind, setKind] = useState<"progress" | "completion">("completion");
  const [feeling, setFeeling] = useState("");
  const [problem, setProblem] = useState("");
  const [incident, setIncident] = useState(false);
  const [incidentNumber, setIncidentNumber] = useState("");
  const [numberError, setNumberError] = useState("");
  const shifts = useQuery({ queryKey: ["shifts"], queryFn: liveApi.shifts, staleTime: 30_000 });
  // Only shifts a note makes sense for: started in the last 30 days, and not cancelled. Most recent first.
  const choices = useMemo(() => {
    const now = Date.now();
    return (shifts.data ?? []).filter((shift) => shift.status !== "cancelled" && new Date(shift.startsAt).getTime() <= now && new Date(shift.startsAt).getTime() >= now - 30 * 86_400_000)
      .sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  }, [shifts.data]);
  const shift = choices.find((item) => item.id === shiftId);
  const save = useMutation({
    mutationFn: (input: { body: string; goals?: string; incidentOccurred: boolean; incidentNumber?: string }) => liveApi.createShiftNote(shiftId, { ...input, kind, wellbeing: (feeling || undefined) as Wellbeing | undefined, source: "manual" }),
    onSuccess: onAdded,
    onError: (cause) => cause instanceof ApiError && cause.code === "INCIDENT_NOT_FOUND" ? setNumberError(`No incident report ${incidentNumber.trim().toUpperCase()} was found for this shift.`) : setProblem(cause instanceof ApiError ? (Object.values(cause.fields ?? {})[0]?.[0] ?? cause.message) : "Could not save the note. Try again."),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setProblem("");
    const form = new FormData(event.currentTarget);
    const body = form.get("body")?.toString().trim() ?? "";
    if (!shiftId) return setProblem("Choose the shift this note is about.");
    if (body.length < 10) return setProblem("Write at least 10 characters.");
    const number = incident ? incidentNumber.trim().toUpperCase() : "";
    setNumberError("");
    if (number && !INCIDENT_NUMBER.test(number)) return setNumberError("Incident numbers look like INC-2026-0001.");
    save.mutate({ body, goals: form.get("goals")?.toString().trim() || undefined, incidentOccurred: incident, ...(number ? { incidentNumber: number } : {}) });
  };
  return (
    <Modal title="Add a shift note" description="Record what happened on a shift. It joins the list for review like any other note." icon={NotebookPen} busy={save.isPending} onClose={onClose} onSubmit={submit} width="max-w-[640px]"
      footer={<><button type="button" className="secondary-button max-sm:min-h-11" onClick={onClose} disabled={save.isPending}>Cancel</button><button className="primary-button max-sm:min-h-11" disabled={save.isPending}>{save.isPending ? "Saving…" : "Add note"}</button></>}>
      <div className="grid gap-4">
        <div className={fieldLabel}>Shift
          <Select ariaLabel="Shift" value={shiftId} onChange={setShiftId} searchable searchPlaceholder="Search by participant or worker…" placeholder={shifts.isLoading ? "Loading shifts…" : choices.length ? "Choose the shift" : "No shifts in the last 30 days"}
            options={choices.map((item) => ({ value: item.id, label: `${item.participantName} · ${day.format(new Date(item.startsAt))}, ${time.format(new Date(item.startsAt))}`, detail: `${item.workerName ? `with ${item.workerName}` : "No worker assigned"} · ${statusName[item.status] ?? item.status}` }))} />
        </div>
        {shift && <div className="pop-in grid gap-2.5 sm:grid-cols-2">
          <div className="flex items-center gap-3 rounded-xl border border-line bg-canvas p-3"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#f4f6f5] text-ink"><UserRound className="size-4" /></span><span className="min-w-0 leading-4"><small className="block text-[11.5px] text-muted">Participant</small><strong className="block truncate text-[13.5px] font-semibold text-ink">{shift.participantName}</strong></span></div>
          <div className="flex items-center gap-3 rounded-xl border border-line bg-canvas p-3"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#e3f0fa] text-[#1a5f9c]"><UsersRound className="size-4" /></span><span className="min-w-0 leading-4"><small className="block text-[11.5px] text-muted">Support worker on this shift</small><strong className="block truncate text-[13.5px] font-semibold text-ink">{shift.workerName ?? "No worker assigned"}</strong></span></div>
        </div>}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className={fieldLabel}>Type of note<Select ariaLabel="Type of note" value={kind} onChange={(value) => setKind(value as typeof kind)} options={[{ value: "completion", label: "End of shift", detail: "A summary of the whole shift" }, { value: "progress", label: "During the shift", detail: "Something that happened part-way" }]} /></div>
          <div className={fieldLabel}>Participant wellbeing<Select ariaLabel="Participant wellbeing" value={feeling} onChange={setFeeling} placeholder="Not recorded" options={[{ value: "", label: "Not recorded" }, ...wellbeing.map(([value, label]) => ({ value, label }))]} /></div>
        </div>
        <label className={fieldLabel}>What happened<AssistedTextarea kind="note" name="body" required minLength={10} maxLength={5000} rows={5} className="workspace-field min-h-32 py-2.5 leading-6" placeholder="What support was given, how the participant was, and anything the next worker should know." /></label>
        <label className={fieldLabel}><span>Progress towards goals <span className="font-normal text-muted">(optional)</span></span><AssistedTextarea kind="note" name="goals" maxLength={1500} rows={2} className="workspace-field min-h-16 py-2.5" placeholder="e.g. Caught the bus independently for the first time." /></label>
        <div className={`rounded-xl border p-3 transition-colors ${incident ? "border-[#f0c2cb] bg-[#fdf2f4]" : "border-line"}`}>
          <label className="flex items-start gap-3 text-[13.5px] text-ink"><input type="checkbox" checked={incident} onChange={(event) => setIncident(event.target.checked)} className="mt-0.5 size-4 accent-[#c44d63]" /><span><strong className="block font-semibold">An incident occurred on this shift</strong><span className="text-[12.5px] text-muted">Add the incident report number, or report it now to get one.</span></span></label>
          {incident && <div className="mt-3">{shiftId ? <IncidentNumberField shiftId={shiftId} value={incidentNumber} onChange={(value) => { setIncidentNumber(value); setNumberError(""); }} error={numberError} /> : <p className="m-0 text-[12.5px] text-muted">Choose the shift first, then add the incident report number.</p>}</div>}
        </div>
        {problem && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] font-medium text-danger">{problem}</p>}
      </div>
    </Modal>
  );
}
