import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, PhoneCall, ShieldAlert, Siren, TriangleAlert, UserRound } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Select } from "../../components/Select";
import { ApiError, incidentsApi, type Incident, type IncidentCategory, type IncidentSeverity, type ReportableKind } from "../../liveApi";
import { fieldLabel, Modal } from "../access/live/shared";
import { categories, dayTime, reportableKinds, severities, statuses, timeOnly, toLocalInput } from "./model";

const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
const day = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short" });
type Fields = Partial<Record<string, string>>;
/** How the kinds of incident are grouped in the dropdown. */
const categoryGroup: Record<IncidentCategory, string> = {
  injury: "The person's safety and health", health: "The person's safety and health", medication: "The person's safety and health", behaviour: "The person's safety and health",
  abuse_neglect: "The person's safety and health", missing_person: "The person's safety and health",
  property: "Property and transport", vehicle: "Property and transport", near_miss: "Something else", complaint: "Something else", other: "Something else",
};

function Section({ id, step, title, hint, done, children }: { id: string; step: number; title: string; hint?: string; done: boolean; children: ReactNode }) {
  return (
    <fieldset id={id} className="m-0 grid scroll-mt-4 gap-4 rounded-2xl border border-line bg-white p-5 shadow-[0_1px_0_rgba(20,24,32,.03)] max-sm:p-4">
      <legend className="float-left mb-1 flex w-full items-center gap-3 p-0">
        <span className={`grid size-7 shrink-0 place-items-center rounded-full text-[12.5px] font-bold text-[#fff] transition-colors duration-300 ${done ? "bg-[#16815e]" : "bg-brand-600"}`}>{done ? <Check className="size-4" strokeWidth={3} /> : step}</span>
        <span className="min-w-0"><strong className="block text-[15px] font-semibold text-ink">{title}</strong>{hint && <small className="block text-[12px] font-normal text-muted">{hint}</small>}</span>
      </legend>
      {children}
    </fieldset>
  );
}
function Told({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <label className={`inline-flex min-h-10 cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 text-[13px] font-semibold transition-colors ${checked ? "border-[#aab3ae] bg-[#fafbfa] text-ink" : "border-line bg-white text-copy hover:border-[#c6ceca]"}`}>
      <input type="checkbox" className="size-4 shrink-0 accent-[var(--color-brand-600)]" checked={checked} onChange={(event) => onChange(event.target.checked)} />{label}
    </label>
  );
}
const optional = <span className="font-normal text-muted">(optional)</span>;
const error = (fields: Fields, key: string) => fields[key] ? <span role="alert" className="text-[12px] font-medium text-danger">{fields[key]}</span> : null;

/**
 * Report an incident. From a shift (or a shift note being written) the shift and participant are filled in and fixed.
 * After sending, the incident number is shown big, to quote and to put on the shift note.
 */
export function ReportIncidentModal({ shiftId: fixedShift, noteId, forNote = Boolean(noteId), onClose, onReported }: { shiftId?: string; noteId?: string; forNote?: boolean; onClose: () => void; onReported?: (incident: Incident) => void }) {
  const queryClient = useQueryClient();
  const options = useQuery({ queryKey: ["incident-options"], queryFn: incidentsApi.options, staleTime: 60_000 });
  const [category, setCategory] = useState<IncidentCategory | "">("");
  const [severity, setSeverity] = useState<IncidentSeverity | "">("");
  const [occurredAt, setOccurredAt] = useState(() => toLocalInput(new Date()));
  const [location, setLocation] = useState("");
  const [shiftId, setShiftId] = useState(fixedShift ?? "");
  const [participantId, setParticipantId] = useState("");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [immediateActions, setImmediateActions] = useState("");
  const [othersInvolved, setOthersInvolved] = useState("");
  /** Was anyone hurt: one question with three answers, sent as the two yes/no facts the report keeps. */
  const [hurt, setHurt] = useState<"" | "no" | "first_aid" | "medical">("");
  const injury = hurt === "first_aid" || hurt === "medical";
  const medicalAttention = hurt === "medical";
  const [policeNotified, setPoliceNotified] = useState(false);
  const [policeReference, setPoliceReference] = useState("");
  const [familyNotified, setFamilyNotified] = useState(false);
  const [reportable, setReportable] = useState<ReportableKind | "none" | "">("");
  const [fields, setFields] = useState<Fields>({});
  const [problem, setProblem] = useState("");
  const [done, setDone] = useState<Incident>();
  const [copied, setCopied] = useState(false);

  // A question marked as missing is unmarked as soon as it is answered.
  useEffect(() => {
    const answered: Record<string, boolean> = { category: Boolean(category), summary: summary.trim().length >= 5, description: description.trim().length >= 20, occurredAt: Boolean(occurredAt) && new Date(occurredAt).getTime() <= Date.now() + 5 * 60_000, immediateActions: immediateActions.trim().length >= 5, severity: Boolean(severity), reportableKind: Boolean(reportable), hurt: Boolean(hurt), shiftId: true, participantId: true };
    setFields((current) => { const keys = Object.keys(current).filter((key) => current[key] && answered[key]); if (!keys.length) return current; const next = { ...current }; for (const key of keys) delete next[key]; return next; });
  }, [category, summary, description, occurredAt, immediateActions, severity, reportable, hurt, shiftId, participantId]);
  useEffect(() => { if (!Object.values(fields).some(Boolean)) setProblem((current) => (current.startsWith("A few things") ? "" : current)); }, [fields]);

  const shifts = options.data?.shifts ?? [];
  const shift = shifts.find((item) => item.id === shiftId);
  const participants = options.data?.participants ?? [];
  const participantName = shift?.participantName ?? participants.find((person) => person.id === participantId)?.name;
  const shiftChoices = useMemo(() => [
    ...(fixedShift ? [] : [{ value: "", label: "Not during a shift", detail: "Choose the participant below instead" }]),
    ...shifts.map((item) => ({ value: item.id, label: `${item.participantName} · ${day.format(new Date(item.startsAt))}, ${timeOnly.format(new Date(item.startsAt))}`, detail: item.workerName ? `with ${item.workerName}` : "No worker assigned" })),
  ], [shifts, fixedShift]);

  const report = useMutation({
    mutationFn: () => incidentsApi.report({
      category: category as IncidentCategory, severity: severity as IncidentSeverity, occurredAt: new Date(occurredAt).toISOString(), location: location.trim() || undefined,
      shiftId: shiftId || undefined, participantId: shiftId ? undefined : participantId || undefined, noteId,
      summary: summary.trim(), description: description.trim(), immediateActions: immediateActions.trim(), othersInvolved: othersInvolved.trim() || undefined,
      injury, medicalAttention, policeNotified, familyNotified, reportableKind: reportable && reportable !== "none" ? reportable : undefined,
      policeReference: policeNotified ? policeReference.trim() || undefined : undefined,
    }),
    onSuccess: (incident) => {
      setDone(incident);
      void queryClient.invalidateQueries({ queryKey: ["incidents"] });
      void queryClient.invalidateQueries({ queryKey: ["shift-incidents"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
      onReported?.(incident);
    },
    onError: (cause) => {
      if (cause instanceof ApiError && cause.fields) setFields(Object.fromEntries(Object.entries(cause.fields).map(([key, value]) => [key, value[0]])));
      setProblem(cause instanceof ApiError ? (cause.status === 429 ? "That was a lot of reports at once. Wait a moment and try again." : cause.message) : "The report could not be sent. Check your connection and try again. Nothing you wrote is lost.");
    },
  });

  const submit = () => {
    setProblem("");
    const missing: Fields = {};
    if (!category) missing.category = "Choose what kind of incident it was";
    if (summary.trim().length < 5) missing.summary = "Give it a short title (at least 5 characters)";
    if (description.trim().length < 20) missing.description = "Describe what happened (at least 20 characters)";
    if (!occurredAt || new Date(occurredAt).getTime() > Date.now() + 5 * 60_000) missing.occurredAt = "When did it happen? It cannot be in the future";
    if (immediateActions.trim().length < 5) missing.immediateActions = "Say what was done straight away";
    if (!severity) missing.severity = "Choose how serious it was";
    if (!hurt) missing.hurt = "Say whether anyone was hurt";
    if (!reportable) missing.reportableKind = "Choose one, or “None of these”";
    setFields(missing);
    if (Object.keys(missing).length) {
      setProblem("A few things still need answering. They are marked in red.");
      const first = checklist.find((item) => missing[item.key]);
      if (first) document.getElementById(first.section)?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    report.mutate();
  };
  const copy = async () => { try { await navigator.clipboard.writeText(done!.number); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { notify(`Incident number: ${done!.number}`); } };

  if (done) {
    const urgent = Boolean(done.reportableKind);
    return (
      <Modal title="Incident reported" description="Thank you for reporting it. Your reviewers have been told." icon={Check} onClose={onClose} width="max-w-[560px]"
        footer={<><button type="button" className="secondary-button max-sm:min-h-11" onClick={() => { onClose(); window.dispatchEvent(new CustomEvent("provider-navigate", { detail: "incidents" })); }}>See my reports</button><button type="button" className="primary-button max-sm:min-h-11" onClick={onClose}>Done</button></>}>
        <div className="pop-in grid justify-items-center gap-2 rounded-2xl border border-[#dfe4e1] bg-[#fafbfa] px-4 py-6 text-center">
          <span className="text-[12px] font-semibold uppercase tracking-[.08em] text-ink">Incident number</span>
          <strong className="font-mono text-[30px] font-bold tracking-[.02em] text-ink">{done.number}</strong>
          <button type="button" onClick={copy} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#dfe4e1] bg-white px-3 text-[12.5px] font-semibold text-ink transition-colors hover:bg-[#f4f6f5]">{copied ? <><Check className="size-4" />Copied</> : <><Copy className="size-4" />Copy number</>}</button>
        </div>
        <ul className="m-0 grid list-none gap-2 p-0 text-[13.5px] leading-6 text-copy">
          {forNote ? <li className="flex gap-2.5"><Check className="mt-1 size-4 shrink-0 text-[#16815e]" />The number is on your shift note.</li> : <li className="flex gap-2.5"><Check className="mt-1 size-4 shrink-0 text-[#16815e]" />Write this number on the shift note for this shift.</li>}
          <li className="flex gap-2.5"><Check className="mt-1 size-4 shrink-0 text-[#16815e]" />It is <span className="font-semibold" style={{ color: statuses.submitted.colour }}>New</span> until a reviewer picks it up. You can follow it, and add anything you remember, under Incidents.</li>
          {urgent && <li className="flex gap-2.5 font-medium text-[#a53a50]"><TriangleAlert className="mt-1 size-4 shrink-0" />You said it could be reportable. Make sure your supervisor knows now: the NDIS Commission may need to be told within 24 hours.</li>}
        </ul>
      </Modal>
    );
  }

  const busy = report.isPending;
  const severityOf = severities.find((item) => item.value === severity);
  const reportableChosen = reportable && reportable !== "none";
  // What must be answered before sending, in the order it appears. Ticked off live in the side panel.
  const checklist = [
    { key: "category", label: "Kind of incident", section: "incident-what", done: Boolean(category) },
    { key: "occurredAt", label: "When it happened", section: "incident-what", done: Boolean(occurredAt) },
    { key: "summary", label: "Short title", section: "incident-what", done: summary.trim().length >= 5 },
    { key: "description", label: "What happened", section: "incident-what", done: description.trim().length >= 20 },
    { key: "hurt", label: "Whether anyone was hurt", section: "incident-who", done: Boolean(hurt) },
    { key: "immediateActions", label: "What was done straight away", section: "incident-done", done: immediateActions.trim().length >= 5 },
    { key: "severity", label: "How serious it was", section: "incident-serious", done: Boolean(severity) },
    { key: "reportableKind", label: "Whether it could be reportable", section: "incident-serious", done: Boolean(reportable) },
  ];
  const answered = checklist.filter((item) => item.done).length;
  const sectionDone = (section: string) => checklist.filter((item) => item.section === section).every((item) => item.done);

  return (
    <Modal title="Report an incident" description="Write what you saw and did, in your own words. It gets a number you can quote." icon={Siren} tone="danger" busy={busy} onClose={onClose} onSubmit={submit} width="max-w-[1180px]"
      footer={<>
        <div className="mr-auto flex min-w-[180px] flex-1 items-center gap-3 max-sm:order-last max-sm:w-full">
          <span className="h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-[#e8ece9]" aria-hidden><span className="block h-full rounded-full bg-brand-600 transition-[width] duration-500" style={{ width: `${(answered / checklist.length) * 100}%` }} /></span>
          <span className="whitespace-nowrap text-[12.5px] font-medium text-muted" aria-live="polite">{answered === checklist.length ? "Ready to send" : `${answered} of ${checklist.length} answered`}</span>
        </div>
        <button type="button" className="secondary-button max-sm:min-h-11" onClick={onClose} disabled={busy}>Cancel</button>
        <button className="primary-button max-sm:min-h-11" disabled={busy || options.isLoading}><ShieldAlert className="size-4" />{busy ? "Sending…" : "Send report"}</button>
      </>}>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
        <div className="grid min-w-0 gap-4">
          <p className="m-0 flex items-center gap-2.5 rounded-xl border border-[#f0c2cb] bg-[#fdf2f4] px-3.5 py-2.5 text-[13px] font-semibold leading-5 text-[#a53a50] lg:hidden"><PhoneCall className="size-4 shrink-0" />If anyone is in danger or needs urgent medical help, call 000 first.</p>

          <Section id="incident-what" step={1} title="What happened" done={sectionDone("incident-what")}>
            <div className="grid gap-4 md:grid-cols-2">
              <div className={fieldLabel}>Kind of incident
                <Select ariaLabel="Kind of incident" value={category} onChange={(value) => setCategory(value as IncidentCategory)} searchable searchPlaceholder="Search kinds…" placeholder="Choose the kind of incident"
                  options={categories.map((item) => ({ value: item.value, label: item.label, group: categoryGroup[item.value] }))} />
                {error(fields, "category")}
              </div>
              <label className={fieldLabel}>When it happened<input type="datetime-local" className="workspace-field" value={occurredAt} max={toLocalInput(new Date())} onChange={(event) => setOccurredAt(event.target.value)} aria-invalid={Boolean(fields.occurredAt)} />{error(fields, "occurredAt")}</label>
            </div>
            <label className={fieldLabel}>Short title<input className="workspace-field" value={summary} maxLength={160} onChange={(event) => setSummary(event.target.value)} placeholder="e.g. Slipped on the wet bathroom floor" aria-invalid={Boolean(fields.summary)} />{error(fields, "summary")}</label>
            <label className={fieldLabel}><span className="flex items-center justify-between gap-2">What happened, step by step<span className={`text-[11.5px] font-normal tabular-nums ${description.trim().length >= 20 ? "text-muted" : "text-[#b86e00]"}`}>{description.trim().length < 20 ? `${20 - description.trim().length} more characters needed` : `${description.length}/5000`}</span></span>
              <textarea className="workspace-field min-h-40 py-2.5 leading-6" value={description} maxLength={5000} onChange={(event) => setDescription(event.target.value)} placeholder="What led up to it, what you saw and heard, and how the person was afterwards. Stick to facts: what happened, not what you think caused it." aria-invalid={Boolean(fields.description)} />{error(fields, "description")}</label>
            <label className={fieldLabel}><span>Where {optional}</span><input className="workspace-field" value={location} maxLength={200} onChange={(event) => setLocation(event.target.value)} placeholder="e.g. Participant's home, bathroom" /></label>
          </Section>

          <Section id="incident-who" step={2} title="Who was involved" done={sectionDone("incident-who")}>
            <div className="grid gap-4 md:grid-cols-2">
              <div className={fieldLabel}>Shift
                {fixedShift ? (
                  <div className="flex min-h-11 items-center gap-3 rounded-xl border border-line bg-canvas px-3 py-2"><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#f4f6f5] text-ink"><UserRound className="size-4" /></span>
                    <span className="min-w-0 leading-5">{shift ? <><strong className="block truncate text-[13.5px] font-semibold text-ink">{shift.participantName}</strong><small className="block truncate text-[12px] font-normal text-muted">{dayTime.format(new Date(shift.startsAt))} to {timeOnly.format(new Date(shift.endsAt))}{shift.workerName ? ` · with ${shift.workerName}` : ""}</small></> : <span className="text-[13px] font-normal text-muted">{options.isLoading ? "Loading the shift…" : "This shift"}</span>}</span></div>
                ) : <Select ariaLabel="Shift" value={shiftId} onChange={(value) => { setShiftId(value); if (value) setParticipantId(""); }} searchable searchPlaceholder="Search by participant or worker…" placeholder={options.isLoading ? "Loading shifts…" : "Choose the shift, if it was during one"} options={shiftChoices} />}
                {error(fields, "shiftId")}
              </div>
              {shiftId ? (
                <div className={fieldLabel}>Participant
                  <div className="flex min-h-11 items-center rounded-xl border border-line bg-canvas px-3 text-[13.5px] font-medium text-ink">{participantName ?? "From the shift"}</div>
                </div>
              ) : (
                <div className={fieldLabel}><span>Participant {optional}</span>
                  <Select ariaLabel="Participant" value={participantId} onChange={setParticipantId} searchable searchPlaceholder="Search participants…" placeholder={participants.length ? "Choose the participant" : "Nobody to choose from"} options={[{ value: "", label: "Nobody in particular" }, ...participants.map((person) => ({ value: person.id, label: person.name }))]} />
                  {error(fields, "participantId")}
                </div>
              )}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className={fieldLabel}>Was anyone hurt?
                <Select ariaLabel="Was anyone hurt?" value={hurt} onChange={(value) => setHurt(value as typeof hurt)} placeholder="Choose an answer"
                  options={[{ value: "no", label: "No, nobody was hurt" }, { value: "first_aid", label: "Yes, first aid only", detail: "Treated on the spot" }, { value: "medical", label: "Yes, medical help was needed", detail: "A GP, ambulance or hospital" }]} />
                {error(fields, "hurt")}
              </div>
              <label className={fieldLabel}><span>Anyone else involved or who saw it {optional}</span><input className="workspace-field" value={othersInvolved} maxLength={1000} onChange={(event) => setOthersInvolved(event.target.value)} placeholder="e.g. A housemate, a family member, another worker" /></label>
            </div>
          </Section>

          <Section id="incident-done" step={3} title="What was done" done={sectionDone("incident-done")}>
            <label className={fieldLabel}>Straight away<textarea className="workspace-field min-h-24 py-2.5 leading-6" value={immediateActions} maxLength={3000} onChange={(event) => setImmediateActions(event.target.value)} placeholder="e.g. Gave first aid, made the area safe, called the on-call supervisor" aria-invalid={Boolean(fields.immediateActions)} />{error(fields, "immediateActions")}</label>
            <div className={fieldLabel}><span>Who has been told {optional}</span>
              <div className="flex flex-wrap gap-2"><Told checked={policeNotified} onChange={setPoliceNotified} label="The police" /><Told checked={familyNotified} onChange={setFamilyNotified} label="Family, guardian or nominee" /></div>
            </div>
            {policeNotified && (
              <div className="pop-in grid gap-3 rounded-xl border border-[#dfe4e1] bg-[#fafbfa] p-3.5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:items-end">
                <label className={fieldLabel}><span>Police event or reference number</span>
                  <input className="workspace-field bg-white font-mono uppercase placeholder:font-sans placeholder:normal-case" value={policeReference} maxLength={60} autoFocus onChange={(event) => setPoliceReference(event.target.value.toUpperCase())} placeholder="e.g. E 123 456 789" aria-describedby="police-reference-hint" />
                  {error(fields, "policeReference")}
                </label>
                <p id="police-reference-hint" className="m-0 text-[12px] leading-5 text-muted">The number the police gave when you called or reported it. Don't have it yet? Leave it empty: a reviewer can add it later.</p>
              </div>
            )}
          </Section>

          <Section id="incident-serious" step={4} title="How serious, and could it be reportable?" hint="Your best judgement is fine. A reviewer checks it." done={sectionDone("incident-serious")}>
            <div className="grid gap-4 md:grid-cols-2">
              <div className={fieldLabel}><span className="flex items-center justify-between gap-2">How serious{severityOf && <span className="text-[12px] font-bold" style={{ color: severityOf.colour }}>{severityOf.label}</span>}</span>
                <Select ariaLabel="How serious" value={severity} onChange={(value) => setSeverity(value as IncidentSeverity)} placeholder="Choose how serious it was" options={severities.map((item) => ({ value: item.value, label: item.label, detail: item.hint }))} />
                {error(fields, "severity")}
              </div>
              <div className={fieldLabel}>Could it be a reportable incident?
                <Select ariaLabel="Could it be a reportable incident?" value={reportable} onChange={(value) => setReportable(value as typeof reportable)} placeholder="Choose one, or None of these"
                  options={[{ value: "none", label: "None of these", detail: "Not one of the kinds the NDIS Commission must be told about" }, ...reportableKinds.map((item) => ({ value: item.value, label: item.label, detail: item.hint, group: "Must be told to the NDIS Commission" }))]} />
                {error(fields, "reportableKind")}
              </div>
            </div>
            {reportableChosen && <p className="pop-in m-0 flex gap-2 rounded-xl border border-[#f0c2cb] bg-[#fdf2f4] p-3 text-[12.5px] font-medium leading-5 text-[#a53a50]"><TriangleAlert className="mt-0.5 size-4 shrink-0" />This may need to go to the NDIS Commission within 24 hours. Your reviewers are alerted as soon as you send this. Tell your supervisor now as well.</p>}
          </Section>

          {problem && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] font-medium text-danger">{problem}</p>}
        </div>

        <aside className="grid gap-3 max-lg:hidden lg:sticky lg:top-0" aria-label="Before you send">
          <p className="m-0 flex gap-2.5 rounded-2xl border border-[#f0c2cb] bg-[#fdf2f4] p-4 text-[13px] font-semibold leading-5 text-[#a53a50]"><PhoneCall className="mt-0.5 size-4 shrink-0" /><span>If anyone is in danger or needs urgent medical help, call 000 first. Report here once everyone is safe.</span></p>
          <div className="rounded-2xl border border-line bg-white p-4">
            <div className="mb-3 flex items-center justify-between gap-2"><strong className="text-[13.5px] font-semibold text-ink">Before you send</strong><span className="text-[12px] font-semibold tabular-nums" style={{ color: answered === checklist.length ? "#16815e" : "var(--color-ink)" }}>{answered}/{checklist.length}</span></div>
            <ul className="m-0 grid list-none gap-1 p-0">
              {checklist.map((item) => (
                <li key={item.key}>
                  <button type="button" onClick={() => document.getElementById(item.section)?.scrollIntoView({ behavior: "smooth", block: "start" })}
                    className={`flex w-full items-center gap-2.5 rounded-lg border-0 px-2 py-1.5 text-left text-[12.5px] transition-colors hover:bg-canvas ${fields[item.key] ? "text-danger" : item.done ? "text-muted" : "text-ink"}`}>
                    <span className={`grid size-[18px] shrink-0 place-items-center rounded-full border-2 transition-colors duration-300 ${item.done ? "border-[#16815e] bg-[#16815e] text-[#fff]" : fields[item.key] ? "border-danger" : "border-[#c6ceca]"}`}>{item.done && <Check className="size-3" strokeWidth={3} />}</span>
                    <span className={item.done ? "line-through decoration-[#b9c2bd]" : ""}>{item.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl bg-canvas p-4 text-[12.5px] leading-5 text-copy">
            <strong className="mb-1.5 block text-[13px] font-semibold text-ink">What happens next</strong>
            <ol className="m-0 grid gap-1.5 pl-4">
              <li>You get an incident number to put on your shift note.</li>
              <li>The people who review incidents are told straight away{reportableChosen ? ", flagged as possibly reportable" : ""}.</li>
              <li>You can follow it, and add anything you remember, under Incidents.</li>
            </ol>
          </div>
        </aside>
      </div>
    </Modal>
  );
}
