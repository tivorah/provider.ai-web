import { FileSignature, HeartHandshake, PenLine, Plus, Trash2, UserRoundPen, WalletCards, X, type LucideIcon } from "lucide-react";
import { AssistedTextarea } from "../../../components/AssistedTextarea";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import { Select } from "../../../components/Select";
import { liveApi, type ContactInput, type ParticipantUpdateInput, type PlanInput } from "../../../liveApi";
import type { Participant, ParticipantContact, ParticipantPlan, ServiceAgreement } from "../../../types";
import { Field, formatDate, managementLabel, ModalForm, problemFrom, todayIso, useRecordMutation, type FormProblem } from "./shared";

const formValues = (event: FormEvent<HTMLFormElement>) => Object.fromEntries(new FormData(event.currentTarget).entries()) as Record<string, string>;
const text = (value: unknown) => (typeof value === "string" ? value : "");
const MAX_ALERTS = 20;

/* ── Participant details ──────────────────────────────────────────────────── */
const contactMethods = [{ value: "", label: "No preference recorded" }, { value: "phone", label: "Phone call" }, { value: "sms", label: "Text message" }, { value: "email", label: "Email" }, { value: "in_person", label: "In person" }, { value: "representative", label: "Through their primary contact" }];
const statuses = [
  { value: "intake", label: "Intake", detail: "Record is still being set up" }, { value: "active", label: "Active", detail: "Receiving supports" },
  { value: "inactive", label: "Inactive", detail: "On hold; no supports booked" }, { value: "exited", label: "Exited", detail: "No longer supported by this provider" },
];

export function EditDetailsModal({ participant, onClose }: { participant: Participant; onClose: () => void }) {
  const preferences = participant.communicationPreferences ?? {};
  const [alerts, setAlerts] = useState(participant.criticalAlerts);
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState<FormProblem>();
  const save = useRecordMutation(participant.id, (input: ParticipantUpdateInput) => liveApi.updateParticipant(participant.id, input), "Details updated.");

  const addAlert = () => {
    const value = draft.trim();
    if (!value || alerts.length >= MAX_ALERTS) return;
    if (!alerts.some((alert) => alert.toLowerCase() === value.toLowerCase())) setAlerts([...alerts, value]);
    setDraft("");
  };
  const onAlertKey = (event: KeyboardEvent<HTMLInputElement>) => { if (event.key === "Enter") { event.preventDefault(); addAlert(); } };

  function submit(event: FormEvent<HTMLFormElement>) {
    const data = formValues(event);
    const pending = draft.trim();
    const nextAlerts = pending && !alerts.includes(pending) && alerts.length < MAX_ALERTS ? [...alerts, pending] : alerts;
    // Preferences this form does not know about are kept as they are.
    const nextPreferences: Record<string, unknown> = { ...preferences };
    const setPreference = (key: string, value: string | boolean) => { if (value === "" || value === false) delete nextPreferences[key]; else nextPreferences[key] = value; };
    setPreference("preferredMethod", data.preferredMethod ?? "");
    setPreference("language", (data.language ?? "").trim());
    setPreference("interpreterRequired", data.interpreterRequired === "on");
    setPreference("notes", (data.preferenceNotes ?? "").trim());

    // Send only what changed, so the record's history says exactly what was edited.
    const input: ParticipantUpdateInput = {};
    const changed = (next: string, current?: string) => next.trim() !== (current ?? "");
    if (changed(data.preferredName, participant.preferredName)) input.preferredName = data.preferredName.trim() || null;
    if (changed(data.dateOfBirth, participant.dateOfBirth)) input.dateOfBirth = data.dateOfBirth || null;
    if (changed(data.email, participant.email)) input.email = data.email.trim() || null;
    if (changed(data.phone, participant.phone)) input.phone = data.phone.trim() || null;
    if (data.status && data.status !== participant.status) input.status = data.status as Participant["status"];
    if (JSON.stringify(nextAlerts) !== JSON.stringify(participant.criticalAlerts)) input.criticalAlerts = nextAlerts;
    if (JSON.stringify(nextPreferences) !== JSON.stringify(preferences)) input.communicationPreferences = nextPreferences as ParticipantUpdateInput["communicationPreferences"];
    if (Object.keys(input).length === 0) return onClose();
    setProblem(undefined);
    save.mutate(input, { onSuccess: onClose, onError: (error) => setProblem(problemFrom(error)) });
  }

  return (
    <ModalForm title="Edit details" description={`${participant.firstName} ${participant.lastName} · name and NDIS number are fixed on the record`} icon={UserRoundPen} submitLabel="Save details" busy={save.isPending} error={problem?.message} onClose={onClose} onSubmit={submit} width="max-w-[640px]!">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Preferred name" error={problem?.fields.preferredName}><input className="workspace-field" name="preferredName" maxLength={80} defaultValue={participant.preferredName ?? ""} autoComplete="off" /></Field>
        <Field label="Date of birth" error={problem?.fields.dateOfBirth}><input className="workspace-field" name="dateOfBirth" type="date" max={todayIso()} defaultValue={participant.dateOfBirth ?? ""} /></Field>
        <Field label="Phone" error={problem?.fields.phone}><input className="workspace-field" name="phone" type="tel" maxLength={30} defaultValue={participant.phone ?? ""} autoComplete="off" /></Field>
        <Field label="Email" error={problem?.fields.email}><input className="workspace-field" name="email" type="email" maxLength={254} defaultValue={participant.email ?? ""} autoComplete="off" /></Field>
      </div>
      <Field as="div" label="Status" error={problem?.fields.status}><Select name="status" defaultValue={participant.status} ariaLabel="Status" options={statuses} /></Field>

      <Field as="div" label="Critical alerts" error={problem?.fields.criticalAlerts} hint={`Shown at the top of the record for everyone who opens it. ${alerts.length} of ${MAX_ALERTS} used.`}>
        {alerts.length > 0 && <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
          {alerts.map((alert) => <li key={alert} className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#fbe6ea] py-1 pl-3 pr-1.5 text-[12.5px] font-medium text-[#a83a50]"><span className="truncate">{alert}</span><button type="button" className="grid size-5 shrink-0 place-items-center rounded-full border-0 bg-transparent text-[#a83a50] hover:bg-[#f5cfd7]" aria-label={`Remove alert: ${alert}`} onClick={() => setAlerts(alerts.filter((item) => item !== alert))}><X className="size-3" /></button></li>)}
        </ul>}
        <div className="flex gap-2">
          <input className="workspace-field" value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={onAlertKey} maxLength={200} placeholder="e.g. Epilepsy: seizure management plan on file" aria-label="New critical alert" disabled={alerts.length >= MAX_ALERTS} />
          <button type="button" className="secondary-button shrink-0" onClick={addAlert} disabled={!draft.trim() || alerts.length >= MAX_ALERTS}><Plus size={15} />Add</button>
        </div>
      </Field>

      <fieldset className="m-0 grid gap-4 rounded-xl border border-line p-4">
        <legend className="px-1 text-[12.5px] font-semibold text-ink">Communication preferences</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field as="div" label="Preferred contact method"><Select name="preferredMethod" defaultValue={text(preferences.preferredMethod)} ariaLabel="Preferred contact method" options={contactMethods} /></Field>
          <Field label="Language"><input className="workspace-field" name="language" maxLength={60} defaultValue={text(preferences.language)} placeholder="e.g. English, Auslan, Vietnamese" /></Field>
        </div>
        <label className="flex items-center gap-2.5 text-[13px] font-medium text-ink"><input type="checkbox" name="interpreterRequired" defaultChecked={preferences.interpreterRequired === true} className="size-4 accent-brand-600" />An interpreter is required</label>
        <Field label="Anything else staff should know" error={problem?.fields.communicationPreferences}><AssistedTextarea kind="note" className="workspace-field min-h-20 py-2.5" name="preferenceNotes" maxLength={500} defaultValue={text(preferences.notes)} placeholder="e.g. Call after 10 am. Uses a communication board." /></Field>
      </fieldset>
    </ModalForm>
  );
}

/* ── Plans ────────────────────────────────────────────────────────────────── */
const managementOptions = [
  { value: "plan", label: managementLabel.plan, detail: "A plan manager pays invoices" },
  { value: "agency", label: managementLabel.agency, detail: "Claimed through the NDIA portal" },
  { value: "self", label: managementLabel.self, detail: "The participant pays invoices" },
];

export function PlanModal({ participantId, plan, onClose }: { participantId: string; plan?: ParticipantPlan; onClose: () => void }) {
  const [problem, setProblem] = useState<FormProblem>();
  const save = useRecordMutation(participantId, (input: PlanInput) => (plan ? liveApi.updateParticipantPlan(participantId, plan.id, input) : liveApi.createParticipantPlan(participantId, input)), plan ? "Plan updated." : "Plan added.");

  function submit(event: FormEvent<HTMLFormElement>) {
    const data = formValues(event);
    const totalBudget = Number(data.totalBudget);
    const fields: Record<string, string> = {};
    if (!data.management) fields.management = "Choose how the plan is managed.";
    if (!Number.isFinite(totalBudget) || totalBudget < 0 || data.totalBudget === "") fields.totalBudget = "Enter the total budget as a dollar amount of zero or more.";
    if (data.startsOn && data.endsOn && data.endsOn <= data.startsOn) fields.endsOn = "The end date must be after the start date.";
    if (Object.keys(fields).length) return setProblem({ message: "Check the highlighted fields.", fields });
    setProblem(undefined);
    save.mutate({ planNumber: data.planNumber.trim() || null, management: data.management as PlanInput["management"], startsOn: data.startsOn, endsOn: data.endsOn, totalBudget }, { onSuccess: onClose, onError: (error) => setProblem(problemFrom(error)) });
  }

  return (
    <ModalForm title={plan ? "Edit plan" : "Add plan"} description="The NDIS plan period and the total funding it carries." icon={WalletCards} submitLabel={plan ? "Save plan" : "Add plan"} busy={save.isPending} error={problem?.message} onClose={onClose} onSubmit={submit}>
      <Field as="div" label="Plan management" error={problem?.fields.management}><Select name="management" defaultValue={plan?.management ?? "plan"} ariaLabel="Plan management" options={managementOptions} required /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Starts" error={problem?.fields.startsOn}><input className="workspace-field" name="startsOn" type="date" required min="2000-01-01" max="2100-12-31" defaultValue={plan?.startsOn ?? todayIso()} /></Field>
        <Field label="Ends" error={problem?.fields.endsOn}><input className="workspace-field" name="endsOn" type="date" required min="2000-01-01" max="2100-12-31" defaultValue={plan?.endsOn ?? ""} /></Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Total budget (AUD)" error={problem?.fields.totalBudget}><input className="workspace-field tabular-nums" name="totalBudget" type="number" inputMode="decimal" min={0} max={100000000} step="0.01" required defaultValue={plan?.totalBudget ?? ""} placeholder="e.g. 84250" /></Field>
        <Field label="Plan number" error={problem?.fields.planNumber}><input className="workspace-field" name="planNumber" maxLength={40} defaultValue={plan?.planNumber ?? ""} placeholder="Optional" autoComplete="off" /></Field>
      </div>
    </ModalForm>
  );
}

/* ── Contacts ─────────────────────────────────────────────────────────────── */
const relationships = ["Parent", "Guardian", "Partner", "Sibling", "Child", "Friend", "Nominee", "Support coordinator", "Plan manager", "GP", "Occupational therapist", "Public guardian"];

export function ContactModal({ participantId, contact, hasPrimary, onClose }: { participantId: string; contact?: ParticipantContact; hasPrimary: boolean; onClose: () => void }) {
  const [problem, setProblem] = useState<FormProblem>();
  const save = useRecordMutation(participantId, (input: ContactInput) => (contact ? liveApi.updateParticipantContact(participantId, contact.id, input) : liveApi.createParticipantContact(participantId, input)), (saved) => (contact ? `${saved.name} updated.` : `${saved.name} added as a contact.`));

  function submit(event: FormEvent<HTMLFormElement>) {
    const data = formValues(event);
    setProblem(undefined);
    save.mutate({ name: data.name.trim(), relationship: data.relationship.trim(), phone: data.phone.trim() || null, email: data.email.trim() || null, isPrimary: data.isPrimary === "on" }, { onSuccess: onClose, onError: (error) => setProblem(problemFrom(error)) });
  }

  const replaces = hasPrimary && !contact?.isPrimary;
  return (
    <ModalForm title={contact ? "Edit contact" : "Add contact"} description="Family, representatives and professionals involved in this person’s supports." icon={HeartHandshake} submitLabel={contact ? "Save contact" : "Add contact"} busy={save.isPending} error={problem?.message} onClose={onClose} onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" error={problem?.fields.name}><input className="workspace-field" name="name" required maxLength={120} defaultValue={contact?.name ?? ""} autoComplete="off" autoFocus /></Field>
        <Field label="Relationship" error={problem?.fields.relationship}><input className="workspace-field" name="relationship" required maxLength={80} defaultValue={contact?.relationship ?? ""} placeholder="e.g. Parent, Support coordinator" list="participant-contact-relationships" autoComplete="off" /><datalist id="participant-contact-relationships">{relationships.map((item) => <option key={item} value={item} />)}</datalist></Field>
        <Field label="Phone" error={problem?.fields.phone}><input className="workspace-field" name="phone" type="tel" maxLength={30} defaultValue={contact?.phone ?? ""} placeholder="Optional" autoComplete="off" /></Field>
        <Field label="Email" error={problem?.fields.email}><input className="workspace-field" name="email" type="email" maxLength={254} defaultValue={contact?.email ?? ""} placeholder="Optional" autoComplete="off" /></Field>
      </div>
      <label className="flex items-start gap-2.5 rounded-xl bg-[#f4f7f5] px-4 py-3 text-[13px] text-ink">
        <input type="checkbox" name="isPrimary" defaultChecked={contact ? contact.isPrimary : !hasPrimary} className="mt-0.5 size-4 accent-brand-600" />
        <span><strong className="block font-semibold">Primary contact</strong><span className="text-[12.5px] text-muted">{replaces ? "The first person to call. This replaces the current primary contact." : "The first person to call about this participant."}</span></span>
      </label>
    </ModalForm>
  );
}

/* ── Service agreements ───────────────────────────────────────────────────── */
export function AgreementModal({ participantId, plans, agreements, onClose }: { participantId: string; plans: ParticipantPlan[]; agreements: ServiceAgreement[]; onClose: () => void }) {
  const [problem, setProblem] = useState<FormProblem>();
  const save = useRecordMutation(participantId, (input: { version: string; startsOn: string; endsOn: string; planId?: string }) => liveApi.createServiceAgreement(participantId, input), (agreement) => `Service agreement ${agreement.version} created as a draft.`);
  const today = todayIso();
  const current = plans.find((plan) => plan.startsOn <= today && plan.endsOn >= today) ?? plans[0];
  const [planId, setPlanId] = useState(current?.id ?? "");
  const linked = plans.find((plan) => plan.id === planId);
  // Suggest the next free version for this year: 2026.1, 2026.2…
  const year = (linked?.startsOn ?? today).slice(0, 4);
  const taken = new Set(agreements.map((agreement) => agreement.version));
  let sequence = 1;
  while (taken.has(`${year}.${sequence}`)) sequence += 1;

  function submit(event: FormEvent<HTMLFormElement>) {
    const data = formValues(event);
    if (data.endsOn <= data.startsOn) return setProblem({ message: "Check the highlighted fields.", fields: { endsOn: "The end date must be after the start date." } });
    setProblem(undefined);
    save.mutate({ version: data.version.trim(), startsOn: data.startsOn, endsOn: data.endsOn, planId: planId || undefined }, { onSuccess: onClose, onError: (error) => setProblem(problemFrom(error)) });
  }

  return (
    <ModalForm title="New service agreement" description="Starts as a draft. Mark it sent, then signed, as it moves along." icon={FileSignature} submitLabel="Create draft" busyLabel="Creating…" busy={save.isPending} error={problem?.message} onClose={onClose} onSubmit={submit}>
      {plans.length > 0 && <Field as="div" label="Linked plan" hint="Dates follow the plan you link; change them if the agreement covers a different period."><Select ariaLabel="Linked plan" value={planId} onChange={setPlanId} options={[{ value: "", label: "Not linked to a plan" }, ...plans.map((plan) => ({ value: plan.id, label: `${formatDate(plan.startsOn)} – ${formatDate(plan.endsOn)}`, detail: `${managementLabel[plan.management]}${plan.planNumber ? ` · ${plan.planNumber}` : ""}` }))]} /></Field>}
      <Field label="Version" error={problem?.fields.version} hint="Each agreement for a participant needs its own version."><input className="workspace-field" name="version" required maxLength={20} pattern="[A-Za-z0-9][A-Za-z0-9._\-]*" title="Letters, numbers, dots and dashes" defaultValue={`${year}.${sequence}`} key={`${year}.${sequence}`} autoComplete="off" /></Field>
      <div className="grid gap-4 sm:grid-cols-2" key={planId}>
        <Field label="Starts" error={problem?.fields.startsOn}><input className="workspace-field" name="startsOn" type="date" required min="2000-01-01" max="2100-12-31" defaultValue={linked?.startsOn ?? today} /></Field>
        <Field label="Ends" error={problem?.fields.endsOn}><input className="workspace-field" name="endsOn" type="date" required min="2000-01-01" max="2100-12-31" defaultValue={linked?.endsOn ?? ""} /></Field>
      </div>
    </ModalForm>
  );
}

/** Moving an agreement to "active" records who signed it. */
export function SignAgreementModal({ participantId, agreement, suggestedSigner, onClose }: { participantId: string; agreement: ServiceAgreement; suggestedSigner?: string; onClose: () => void }) {
  const [problem, setProblem] = useState<FormProblem>();
  const save = useRecordMutation(participantId, (signedByName: string) => liveApi.setServiceAgreementStatus(participantId, agreement.id, { status: "active", signedByName: signedByName || undefined }), `Service agreement ${agreement.version} is now active.`);
  return (
    <ModalForm title="Mark agreement as signed" description={`Version ${agreement.version} becomes the active agreement, signed today.`} icon={PenLine} submitLabel="Mark as signed" busy={save.isPending} error={problem?.message} onClose={onClose} onSubmit={(event) => { setProblem(undefined); save.mutate(formValues(event).signedByName.trim(), { onSuccess: onClose, onError: (error) => setProblem(problemFrom(error)) }); }}>
      <Field label="Signed by" error={problem?.fields.signedByName} hint="The participant or the representative who signed."><input className="workspace-field" name="signedByName" maxLength={120} defaultValue={suggestedSigner ?? ""} autoComplete="off" autoFocus /></Field>
    </ModalForm>
  );
}

/* ── Confirmation ─────────────────────────────────────────────────────────── */
export function ConfirmModal({ title, body, confirmLabel, busy, error, onConfirm, onClose, icon = Trash2, danger = true }: { title: string; body: string; confirmLabel: string; busy?: boolean; error?: string; onConfirm: () => void; onClose: () => void; icon?: LucideIcon; danger?: boolean }) {
  return <ModalForm title={title} description={body} icon={icon} danger={danger} submitLabel={confirmLabel} busyLabel="Working…" busy={busy} error={error} onClose={onClose} onSubmit={onConfirm} width="max-w-[460px]!" />;
}
