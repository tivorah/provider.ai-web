/** The forms behind Leads: adding one by hand, correcting its details, marking it lost, and how leads are handled. */
import { useMutation, useQuery } from "@tanstack/react-query";
import { Ban, Gauge, Inbox, Pencil, Plus, Settings2, X } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import { Select } from "../../components/Select";
import { leadsApi, type Lead, type LeadChannel, type LeadFacts, type LeadFunding, type LeadRelationship, type LeadSettings, type LeadStart } from "../../liveApi";
import { fieldLabel } from "../access/live/shared";
import { ModalForm, problemFrom } from "../participants/live/shared";
import { channelLabel, fundingLabel, relationshipLabel, startLabel } from "./model";

const optional = <span className="font-normal text-muted">(optional)</span>;
const states = ["", "NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"];
const asOptions = <T extends string>(labels: Record<T, string>) => (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));

/** Supports they want: tap to choose. */
function ServicePicker({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const options = useQuery({ queryKey: ["leads", "options"], queryFn: leadsApi.options, staleTime: 60_000 });
  return (
    <div className="grid gap-1.5">
      <span className="text-[12.5px] font-semibold text-ink">Supports {optional}</span>
      <div className="flex flex-wrap gap-1.5">
        {(options.data?.services ?? []).map((service) => {
          const on = value.includes(service.value);
          return <button key={service.value} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((item) => item !== service.value) : [...value, service.value])}
            className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold transition-colors ${on ? "border-[#343b30] bg-[#343b30] text-white" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>{service.label}</button>;
        })}
      </div>
    </div>
  );
}

/** The fields shared by "add a lead" and "edit details". */
function FactFields({ facts, set }: { facts: Partial<LeadFacts>; set: (change: Partial<LeadFacts>) => void }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={fieldLabel}>Who got in touch<input value={facts.contactName ?? ""} onChange={(event) => set({ contactName: event.target.value })} maxLength={120} className="workspace-field" placeholder="Their name" autoFocus /></label>
        <label className={fieldLabel}>They are<Select value={facts.relationship ?? "unknown"} onChange={(value) => set({ relationship: value as LeadRelationship })} options={asOptions(relationshipLabel)} ariaLabel="Who they are" /></label>
        <label className={fieldLabel}><span>Phone {optional}</span><input value={facts.contactPhone ?? ""} onChange={(event) => set({ contactPhone: event.target.value })} maxLength={30} inputMode="tel" className="workspace-field" /></label>
        <label className={fieldLabel}><span>Email {optional}</span><input value={facts.contactEmail ?? ""} onChange={(event) => set({ contactEmail: event.target.value })} maxLength={254} type="email" className="workspace-field" /></label>
        {facts.relationship !== "self" && <label className={`${fieldLabel} sm:col-span-2`}><span>Person needing support {optional}</span><input value={facts.participantName ?? ""} onChange={(event) => set({ participantName: event.target.value })} maxLength={120} className="workspace-field" /></label>}
      </div>
      <ServicePicker value={facts.services ?? []} onChange={(services) => set({ services })} />
      <div className="grid gap-4 sm:grid-cols-3">
        <label className={fieldLabel}>Funding<Select value={facts.funding ?? "unknown"} onChange={(value) => set({ funding: value as LeadFunding })} options={asOptions(fundingLabel)} ariaLabel="Funding" /></label>
        <label className={fieldLabel}>Wants to start<Select value={facts.startTiming ?? "unknown"} onChange={(value) => set({ startTiming: value as LeadStart })} options={asOptions(startLabel)} ariaLabel="Wants to start" /></label>
        <label className={fieldLabel}><span>Hours a week {optional}</span><input value={facts.hoursPerWeek ?? ""} onChange={(event) => set({ hoursPerWeek: event.target.value ? Number(event.target.value.replace(/[^0-9.]/g, "")) : undefined })} inputMode="decimal" className="workspace-field" /></label>
      </div>
      <div className="grid grid-cols-[1fr_96px_96px] gap-3">
        <label className={fieldLabel}><span>Suburb {optional}</span><input value={facts.suburb ?? ""} onChange={(event) => set({ suburb: event.target.value })} maxLength={80} className="workspace-field" /></label>
        <label className={fieldLabel}>State<Select value={facts.state ?? ""} onChange={(value) => set({ state: value })} options={states.map((value) => ({ value, label: value || "–" }))} ariaLabel="State" /></label>
        <label className={fieldLabel}>Postcode<input value={facts.postcode ?? ""} onChange={(event) => set({ postcode: event.target.value.replace(/\D/g, "").slice(0, 4) })} inputMode="numeric" className="workspace-field" /></label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={fieldLabel}><span>NDIS number {optional}</span><input value={facts.ndisNumber ?? ""} onChange={(event) => set({ ndisNumber: event.target.value.replace(/\D/g, "").slice(0, 9) })} inputMode="numeric" className="workspace-field" placeholder="43…" /></label>
        <label className={fieldLabel}><span>Plan manager {optional}</span><input value={facts.planManager ?? ""} onChange={(event) => set({ planManager: event.target.value })} maxLength={160} className="workspace-field" /></label>
      </div>
    </>
  );
}

/** Only the detail fields, tidied for the API (an empty box clears the value). */
const clean = (facts: Partial<LeadFacts>) => ({
  relationship: facts.relationship, funding: facts.funding, startTiming: facts.startTiming, services: facts.services ?? [], suburb: facts.suburb?.trim() ?? "", planManager: facts.planManager?.trim() ?? "", contactName: facts.contactName?.trim() ?? "", participantName: facts.relationship === "self" ? "" : facts.participantName?.trim() ?? "", contactEmail: facts.contactEmail?.trim() ?? "",
  contactPhone: facts.contactPhone?.trim() || undefined, ndisNumber: facts.ndisNumber ?? "", postcode: facts.postcode ?? "", state: facts.state ?? "", hoursPerWeek: facts.hoursPerWeek ?? null,
}) as unknown as Partial<LeadFacts>;

/** A phone call, referral or walk-in typed in by hand. Notes are read by Sage like any enquiry. */
export function AddLeadModal({ onClose, onSaved }: { onClose: () => void; onSaved: (lead: Lead) => void }) {
  const [channel, setChannel] = useState<LeadChannel>("phone");
  const [facts, setFacts] = useState<Partial<LeadFacts>>({ relationship: "unknown", funding: "unknown", startTiming: "unknown", services: [] });
  const [notes, setNotes] = useState("");
  const save = useMutation({ mutationFn: () => leadsApi.create({ ...clean(facts), channel, notes: notes.trim() }), onSuccess: onSaved });
  const problem = save.isError ? problemFrom(save.error, "The lead could not be added. Try again.") : undefined;
  return (
    <ModalForm title="Add a lead" description="A phone call, a referral or someone who walked in. Sage reads your notes and fills in what it can." icon={Plus} submitLabel="Add lead" busy={save.isPending} busyLabel="Reading…" error={problem?.message} onClose={onClose} width="max-w-[680px]!" onSubmit={() => save.mutate()}>
      <label className={fieldLabel}>How they got in touch<Select value={channel} onChange={(value) => setChannel(value as LeadChannel)} options={(["phone", "referral", "walk_in", "email", "other"] as LeadChannel[]).map((value) => ({ value, label: channelLabel[value] }))} ariaLabel="How they got in touch" /></label>
      <FactFields facts={facts} set={(change) => setFacts((current) => ({ ...current, ...change }))} />
      <label className={fieldLabel}><span>What they said {optional}</span><textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={8000} className="workspace-field min-h-24 py-2.5 leading-6" placeholder="Who they are, what support they need, anything that matters for matching" /></label>
    </ModalForm>
  );
}

export function LeadDetailsModal({ lead, onClose, onSaved }: { lead: Lead; onClose: () => void; onSaved: (lead: Lead) => void }) {
  const [facts, setFacts] = useState<Partial<LeadFacts>>({ ...lead });
  const [needs, setNeeds] = useState(lead.needs);
  const save = useMutation({ mutationFn: () => leadsApi.change(lead.id, { ...clean(facts), needs: needs.trim() }), onSuccess: onSaved });
  const problem = save.isError ? problemFrom(save.error, "The details could not be saved. Try again.") : undefined;
  return (
    <ModalForm title="Lead details" description="Correct anything Sage read wrong. The fit score updates when you save." icon={Pencil} submitLabel="Save details" busy={save.isPending} error={problem?.message} onClose={onClose} width="max-w-[680px]!" onSubmit={() => save.mutate()}>
      <FactFields facts={facts} set={(change) => setFacts((current) => ({ ...current, ...change }))} />
      <label className={fieldLabel}><span>Support needs {optional}</span><textarea value={needs} onChange={(event) => setNeeds(event.target.value)} maxLength={2000} className="workspace-field min-h-20 py-2.5 leading-6" /></label>
    </ModalForm>
  );
}

export function LostModal({ lead, onClose, onSaved }: { lead: Lead; onClose: () => void; onSaved: (lead: Lead) => void }) {
  const options = useQuery({ queryKey: ["leads", "options"], queryFn: leadsApi.options, staleTime: 60_000 });
  const [reason, setReason] = useState("");
  const [other, setOther] = useState("");
  const save = useMutation({ mutationFn: () => leadsApi.change(lead.id, { stage: "lost", lostReason: reason === "Other" ? other.trim() || "Other" : reason }), onSuccess: onSaved });
  return (
    <ModalForm title="Mark as lost" description="The reason shows up in your reports, so you can see where leads slip away." icon={Ban} danger submitLabel="Mark lost" busy={save.isPending} error={save.isError ? problemFrom(save.error).message : undefined} onClose={onClose} onSubmit={() => { if (reason) save.mutate(); }}>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Why">
        {(options.data?.lostReasons ?? []).map((item) => <button key={item} type="button" role="radio" aria-checked={reason === item} onClick={() => setReason(item)}
          className={`rounded-full border px-2.5 py-1 text-[12.5px] font-semibold transition-colors ${reason === item ? "border-[#343b30] bg-[#343b30] text-white" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>{item}</button>)}
      </div>
      {reason === "Other" && <input value={other} onChange={(event) => setOther(event.target.value)} maxLength={200} autoFocus className="workspace-field" placeholder="What happened" />}
      {!reason && <p className="m-0 text-[12px] text-muted">Choose a reason.</p>}
    </ModalForm>
  );
}

/** Postcodes, ranges and suburbs as tags. */
function AreaPicker({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const add = (text: string) => { const items = text.split(/[,;\n]/).map((item) => item.trim()).filter((item) => item.length >= 2).filter((item) => !value.some((existing) => existing.toLowerCase() === item.toLowerCase())); if (items.length) onChange([...value, ...items].slice(0, 200)); setDraft(""); };
  const key = (event: KeyboardEvent<HTMLInputElement>) => { if (event.key === "Enter" || event.key === ",") { event.preventDefault(); add(draft); } if (event.key === "Backspace" && !draft && value.length) onChange(value.slice(0, -1)); };
  return (
    <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-[10px] border border-line bg-white px-2 py-1.5 focus-within:border-[#aab3ae]">
      {value.map((item) => <span key={item} className="inline-flex items-center gap-1 rounded-md bg-[#f1f3f2] py-0.5 pl-2 pr-1 text-[12px] font-medium text-ink">{item}<button type="button" aria-label={`Remove ${item}`} onClick={() => onChange(value.filter((entry) => entry !== item))} className="grid size-4 place-items-center rounded border-0 bg-transparent p-0 text-muted hover:text-ink"><X className="size-3" /></button></span>)}
      <input value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={key} onBlur={() => draft && add(draft)} onPaste={(event) => { const text = event.clipboardData.getData("text"); if (/[,;\n]/.test(text)) { event.preventDefault(); add(text); } }} placeholder={value.length ? "Add another…" : "2150, 2145-2160, Castle Hill…"} className="min-w-[160px] flex-1 border-0 bg-transparent px-1 text-[13px] outline-0" />
    </div>
  );
}

export function LeadSettingsModal({ onClose, onSaved }: { onClose: () => void; onSaved: (settings: LeadSettings) => void }) {
  const current = useQuery({ queryKey: ["leads", "settings"], queryFn: leadsApi.settings });
  const health = useQuery({ queryKey: ["leads", "health"], queryFn: leadsApi.health });
  const usage = health.data?.ai;
  const [form, setForm] = useState<LeadSettings>();
  const value = form ?? current.data;
  const set = (change: Partial<LeadSettings>) => setForm({ ...(value as LeadSettings), ...change });
  const save = useMutation({ mutationFn: () => leadsApi.saveSettings(value!), onSuccess: onSaved });
  const number = (text: string, min: number, max: number) => Math.min(max, Math.max(min, Number(text.replace(/\D/g, "")) || min));
  return (
    <ModalForm title="Lead settings" description="What you offer and where, so Sage scores each enquiry for fit, and how quickly and how often you answer." icon={Settings2} submitLabel="Save settings" busy={save.isPending} error={save.isError ? problemFrom(save.error).message : undefined} onClose={onClose} width="max-w-[680px]!" onSubmit={() => value && save.mutate()}>
      {!value ? <p className="m-0 text-[13px] text-muted">Loading…</p> : <>
        <ServicePicker value={value.services} onChange={(services) => set({ services })} />
        <div className="grid gap-1.5"><span className="text-[12.5px] font-semibold text-ink">Service area</span><AreaPicker value={value.serviceArea} onChange={(serviceArea) => set({ serviceArea })} /><small className="text-[12px] text-muted">Postcodes, postcode ranges like 2145-2160, or suburb names. Leave empty to skip the area check.</small></div>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className={fieldLabel}>Answer new enquiries within<span className="flex items-center gap-2"><input value={value.respondWithinHours} onChange={(event) => set({ respondWithinHours: number(event.target.value, 1, 72) })} inputMode="numeric" className="workspace-field w-20" /><span className="font-normal text-muted">business hours</span></span></label>
          <label className={fieldLabel}>Follow up after<span className="flex items-center gap-2"><input value={value.followUpAfterDays} onChange={(event) => set({ followUpAfterDays: number(event.target.value, 1, 30) })} inputMode="numeric" className="workspace-field w-20" /><span className="font-normal text-muted">days quiet</span></span></label>
          <label className={fieldLabel}>Follow-ups at most<span className="flex items-center gap-2"><input value={value.maxFollowUps} onChange={(event) => set({ maxFollowUps: number(event.target.value, 0, 6) })} inputMode="numeric" className="workspace-field w-20" /><span className="font-normal text-muted">times</span></span></label>
        </div>
        <label className={fieldLabel}><span>Sign-off on replies {optional}</span><textarea value={value.signature} onChange={(event) => set({ signature: event.target.value })} maxLength={600} className="workspace-field min-h-16 py-2.5 leading-6" placeholder={"Warm regards,\nThe intake team"} /></label>
        <label className={fieldLabel}><span>What Sage should know when replying {optional}</span><textarea value={value.replyGuidance} onChange={(event) => set({ replyGuidance: event.target.value })} maxLength={2000} className="workspace-field min-h-24 py-2.5 leading-6" placeholder="Current vacancies, your intake steps, waitlist times, what to ask for…" /></label>
        <div className="grid gap-2 rounded-xl border border-line p-3.5">
          <label className={`${fieldLabel} gap-1.5!`}><span className="flex items-center gap-1.5"><Gauge className="size-3.5 text-muted" />Enquiries and drafts Sage writes each month</span>
            <span className="flex items-center gap-2"><input value={value.aiMonthlyLimit} onChange={(event) => set({ aiMonthlyLimit: number(event.target.value, 0, 100_000) })} inputMode="numeric" className="workspace-field w-24" /><span className="font-normal text-muted">at most</span></span>
          </label>
          {usage && value.aiMonthlyLimit > 0 && <div className="grid gap-1">
            <span className="h-1.5 overflow-hidden rounded-full bg-[#f1f3f2]"><span className="block h-full rounded-full bg-[#343b30]" style={{ width: `${Math.min(100, (usage.used / Math.max(1, value.aiMonthlyLimit)) * 100)}%` }} /></span>
            <small className="text-[12px] text-muted">{usage.used} used this month{usage.overLimit ? `; ${usage.overLimit} read by the rules after the limit was reached` : ""}.</small>
          </div>}
          <small className="text-[12px] leading-5 text-muted">Past the limit, new enquiries are read by simple rules and get a template reply until next month, so a flood of spam can't run up a bill. 0 means the rules always do it.</small>
        </div>
        <p className="m-0 flex items-start gap-2 rounded-lg bg-canvas p-3 text-[12.5px] leading-5 text-muted"><Inbox className="mt-0.5 size-4 shrink-0" />Business hours are Monday to Friday, 8am to 6pm in your organisation's time zone. Nothing is ever sent to a lead until someone approves it.</p>
      </>}
    </ModalForm>
  );
}
