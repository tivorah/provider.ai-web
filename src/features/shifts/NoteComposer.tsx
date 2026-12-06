import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, AudioLines, Send, Sparkles } from "lucide-react";
import { useState, type FormEvent } from "react";
import { ApiError, liveApi } from "../../liveApi";
import type { ShiftNote, ShiftNoteSource, Wellbeing } from "../../types";
import { notify, WellbeingPicker } from "../shift-notes/shared";
import { useVoiceRecorder, VoiceRecorderPanel } from "./VoiceRecorder";
import { INCIDENT_NUMBER, IncidentNumberField } from "../incidents/IncidentNumberField";

const label = "grid gap-1.5 text-[12.5px] font-semibold text-ink";

/** Friendly text for the failures a worker can hit while writing a note. */
export function noteProblem(error: unknown, fallback = "Your note couldn’t be saved. Please try again.") {
  if (!(error instanceof ApiError)) return fallback;
  if (error.code === "SHIFT_NOT_ACTIONABLE") return "Notes can be added while the shift is in progress, or up to 7 days after it ends. This shift is outside that window.";
  if (error.code === "AI_NOT_CONFIGURED") return error.message;
  if (error.code === "UNSUPPORTED_AUDIO") return "That recording format isn’t supported. Your note was saved without audio.";
  if (error.status === 413) return "The recording is too large (15 MB limit). Your note was saved without audio.";
  if (error.status === 429) return "That was a lot at once. Wait a moment and try again.";
  const fields = Object.values(error.fields ?? {}).flat();
  return fields.length ? fields.join(" ") : error.message || fallback;
}

/**
 * Add a progress note to a shift, or revise a returned one: body, wellbeing, goals, incident flag and an optional voice note
 * (transcribed into the body when the deployment allows it). The recording is attached after the note is saved.
 */
export function NoteComposer({ shiftId, existing, onDone, onCancel }: { shiftId: string; existing?: ShiftNote; onDone: (note: ShiftNote) => void; onCancel?: () => void }) {
  const queryClient = useQueryClient();
  const [body, setBody] = useState(existing?.body ?? "");
  const [wellbeing, setWellbeing] = useState<Wellbeing | undefined>(existing?.wellbeing);
  const [goals, setGoals] = useState(existing?.goals ?? "");
  const [incident, setIncident] = useState(existing?.incidentOccurred ?? false);
  const [incidentNumber, setIncidentNumber] = useState(existing?.incident?.number ?? "");
  const [numberError, setNumberError] = useState("");
  const [transcript, setTranscript] = useState<string | undefined>(existing?.transcript);
  const [aiUsed, setAiUsed] = useState(existing?.source === "ai_assisted");
  const [error, setError] = useState("");
  const [hint, setHint] = useState("");
  const voice = useVoiceRecorder();
  const recording = voice.recording;

  const transcribe = useMutation({
    mutationFn: () => liveApi.transcribe(shiftId, recording!.blob),
    onSuccess: (text) => {
      setTranscript(text);
      setBody((current) => (current.trim() ? `${current.trim()}\n\n${text}` : text));
      setHint("Transcript added to your note — check and correct it before submitting.");
    },
    onError: (problem) => setHint(problem instanceof ApiError && problem.code === "AI_NOT_CONFIGURED" ? "Transcription isn’t enabled for your organisation. Please type your note — the recording will still be attached." : noteProblem(problem, "Transcription failed. Type your note instead — the recording will still be attached.")),
  });
  const draft = useMutation({
    mutationFn: () => liveApi.draftShiftNote(shiftId, body.trim()),
    onSuccess: (note) => { setBody(note); setAiUsed(true); setHint("Sage drafted this from your observations. Read it carefully and edit anything that isn’t right."); },
    onError: (problem) => setHint(problem instanceof ApiError && problem.code === "AI_NOT_CONFIGURED" ? "AI drafting isn’t enabled for your organisation. Write the note yourself." : noteProblem(problem, "AI drafting failed. Your observations are still here.")),
  });
  const save = useMutation({
    mutationFn: async () => {
      const source: ShiftNoteSource = recording ? "voice" : aiUsed ? "ai_assisted" : existing && existing.source === "voice" ? "voice" : "manual";
      const fields = { body: body.trim(), wellbeing, goals: goals.trim() || undefined, incidentOccurred: incident, source, transcript: transcript?.trim() || undefined };
      // The report number goes with the note while "An incident occurred" is on; switching that off takes the number off.
      const number = incident ? incidentNumber.trim().toUpperCase() : "";
      const note = existing
        ? await liveApi.reviseShiftNote(existing.id, { ...fields, wellbeing: wellbeing ?? null, goals: goals.trim() || null, transcript: transcript?.trim() || null, ...(number !== (existing.incident?.number ?? "") ? { incidentNumber: number || null } : {}) })
        : await liveApi.createShiftNote(shiftId, { ...fields, kind: "progress", ...(number ? { incidentNumber: number } : {}) });
      if (!recording) return { note, audioError: "" };
      try { return { note: await liveApi.attachNoteAudio(note.id, recording.blob, recording.seconds), audioError: "" }; }
      catch (problem) { return { note, audioError: noteProblem(problem, "The note was saved, but the recording couldn’t be uploaded.") }; }
    },
    onSuccess: ({ note, audioError }) => {
      queryClient.invalidateQueries({ queryKey: ["shift-notes"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      notify(audioError ? audioError : existing ? "Note resubmitted for review." : "Note submitted for review.");
      voice.discard();
      onDone(note);
    },
    onError: (problem) => {
      if (problem instanceof ApiError && problem.code === "INCIDENT_NOT_FOUND") { setNumberError(`No incident report ${incidentNumber.trim().toUpperCase()} was found for this shift. Check the number, or report it now.`); return; }
      setError(noteProblem(problem));
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (voice.status === "recording") return setError("Stop the recording before submitting.");
    if (body.trim().length < 10) return setError(recording ? "Add at least 10 characters — type a short summary, or use Transcribe to fill it from your recording." : "Write at least 10 characters.");
    setNumberError("");
    if (incident && incidentNumber.trim() && !INCIDENT_NUMBER.test(incidentNumber.trim().toUpperCase())) return setNumberError("Incident numbers look like INC-2026-0001.");
    save.mutate();
  };
  const busy = save.isPending;

  return (
    <form onSubmit={submit} className="grid gap-4" aria-label={existing ? "Revise note" : "Add a note"}>
      <VoiceRecorderPanel voice={voice} disabled={busy}>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="secondary-button max-sm:min-h-11" onClick={() => { setHint(""); transcribe.mutate(); }} disabled={transcribe.isPending || busy}><AudioLines />{transcribe.isPending ? "Transcribing…" : "Transcribe into note"}</button>
          <span className="text-[12px] text-muted">The recording is attached when you submit.</span>
        </div>
      </VoiceRecorderPanel>

      <label className={label}>
        <span className="flex items-center justify-between gap-2">What happened on shift?<span className={`text-[11.5px] font-normal tabular-nums ${body.length > 4800 ? "text-warning" : "text-muted"}`}>{body.length}/5000</span></span>
        <textarea className="workspace-field min-h-36 py-2.5 leading-6" value={body} onChange={(event) => setBody(event.target.value)} maxLength={5000} placeholder="Activities, how the participant was, anything the next worker should know…" aria-invalid={Boolean(error) && body.trim().length < 10} />
      </label>
      <div className="-mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#dfe4e1] bg-[#f4f6f5] px-3 text-[12.5px] font-semibold text-ink transition-colors hover:bg-[#eceeed] disabled:opacity-60 max-sm:min-h-11" onClick={() => { setHint(""); if (body.trim().length < 20) { setHint("Write at least 20 characters of rough observations first, then Sage can tidy them into a note."); return; } draft.mutate(); }} disabled={draft.isPending || busy}>
          <Sparkles className="size-3.5" />{draft.isPending ? "Drafting…" : "Tidy up with AI"}
        </button>
        {hint && <span role="status" className="text-[12px] leading-5 text-muted">{hint}</span>}
      </div>

      <div className={label}>How was the participant?<WellbeingPicker value={wellbeing} onChange={setWellbeing} /></div>
      <label className={label}>Progress towards goals <span className="sr-only">(optional)</span><textarea className="workspace-field min-h-20 py-2.5" value={goals} onChange={(event) => setGoals(event.target.value)} maxLength={1500} placeholder="Optional — e.g. made a sandwich independently" /></label>

      <div className={`rounded-xl border p-3 transition-colors ${incident ? "border-[#f0c2cb] bg-[#fdf2f4]" : "border-line bg-white"}`}>
        <label className="flex min-h-10 cursor-pointer items-center gap-3">
          <span className="relative inline-flex shrink-0">
            <input type="checkbox" role="switch" className="peer sr-only" checked={incident} onChange={(event) => setIncident(event.target.checked)} />
            <span className="h-6 w-11 rounded-full bg-[#d5dcd8] transition-colors peer-checked:bg-[#c44d63] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-600" />
            <span className="absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition-transform duration-200 peer-checked:translate-x-5" />
          </span>
          <span className="text-[13px] font-semibold text-ink">An incident occurred</span>
        </label>
        {incident && <p className="m-0 mt-2 flex items-start gap-2 text-[12.5px] leading-5 text-[#a53a50]"><AlertTriangle className="mt-0.5 size-4 shrink-0" />Flagging it here is not enough. Report the incident below to get its number, and tell your supervisor straight away.</p>}
        {incident && <div className="mt-3"><IncidentNumberField shiftId={shiftId} noteId={existing?.id} value={incidentNumber} onChange={(value) => { setIncidentNumber(value); setNumberError(""); }} error={numberError} /></div>}
      </div>

      {error && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] text-danger">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {onCancel && <button type="button" className="secondary-button max-sm:min-h-11" onClick={onCancel} disabled={busy}>Cancel</button>}
        <button className="primary-button min-h-10 max-sm:min-h-11" disabled={busy}><Send />{busy ? (recording ? "Uploading…" : "Submitting…") : existing ? "Resubmit note" : "Submit note"}</button>
      </div>
    </form>
  );
}
