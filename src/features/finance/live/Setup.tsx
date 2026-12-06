import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Plus } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Select } from "../../../components/Select";
import { TableSkeleton } from "../../../components/Skeleton";
import { financeApi, type BillingRow, type FinanceSettings, type PayerType, type PayRate, type SupportRate } from "../../../liveApi";
import { card, field, payerName, problemText, td, th } from "./shared";
import { ClaimSettingsSection } from "../../claims/ClaimSettingsSection";

const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
const Section = ({ id, title, hint, children }: { id: string; title: string; hint: string; children: React.ReactNode }) => <section id={id} className={`${card} scroll-mt-24 overflow-hidden`}><header className="border-b border-line px-5 py-4"><h3 className="m-0 text-[16px] font-semibold text-ink">{title}</h3><p className="m-0 mt-1 max-w-[78ch] text-[13.5px] leading-6 text-muted">{hint}</p></header>{children}</section>;
const units = [{ value: "hour", label: "Per hour" }, { value: "each", label: "Each" }, { value: "km", label: "Per km" }];

function RateRow({ rate, canManage }: { rate: Omit<SupportRate, "id"> & { id?: string }; canManage: boolean }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(rate);
  useEffect(() => setDraft(rate), [rate]);
  const changed = JSON.stringify(draft) !== JSON.stringify(rate);
  const save = useMutation({ mutationFn: () => financeApi.saveRate(draft), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["finance"] }); notify("Rate saved."); if (!rate.id) setDraft(rate); } });
  return (
    <tr className={`border-t border-line ${draft.active ? "" : "opacity-60"}`}>
      <td className={td}><input aria-label="Support name" className={field} value={draft.name} maxLength={120} disabled={!canManage} placeholder="e.g. Daily living support – weekday" onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></td>
      <td className={`${td} w-44`}><input aria-label="Support item number" className={field} value={draft.code} maxLength={40} disabled={!canManage} placeholder="Item number" onChange={(event) => setDraft({ ...draft, code: event.target.value })} /></td>
      <td className={`${td} w-36`}><Select ariaLabel="Unit" size="sm" value={draft.unit} disabled={!canManage} onChange={(value) => setDraft({ ...draft, unit: value as SupportRate["unit"] })} options={units} /></td>
      <td className={`${td} w-32`}><input aria-label="Rate in dollars" type="number" min="0" step="0.01" inputMode="decimal" className={`${field} text-right tabular-nums ${draft.rate > 0 ? "" : "border-warning!"}`} value={draft.rate || ""} disabled={!canManage} placeholder="0.00" onChange={(event) => setDraft({ ...draft, rate: Number(event.target.value) })} /></td>
      <td className={`${td} w-28`}><label className="flex items-center gap-2 text-[12.5px]"><input type="checkbox" checked={draft.gstFree} disabled={!canManage} onChange={(event) => setDraft({ ...draft, gstFree: event.target.checked })} />GST-free</label></td>
      <td className={`${td} w-24`}>{rate.id && <label className="flex items-center gap-2 text-[12.5px]"><input type="checkbox" checked={draft.active} disabled={!canManage} onChange={(event) => setDraft({ ...draft, active: event.target.checked })} />In use</label>}</td>
      <td className={`${td} w-28 text-right`}>{canManage && (changed || !rate.id) && <button className="primary-button min-h-9!" disabled={save.isPending || draft.name.trim().length < 2} onClick={() => save.mutate()}>{rate.id ? "Save" : <><Plus className="size-4" />Add</>}</button>}</td>
    </tr>
  );
}

function BillingLine({ row, rates, canManage }: { row: BillingRow; rates: SupportRate[]; canManage: boolean }) {
  const queryClient = useQueryClient();
  const start = { payerType: row.payerType, payerName: row.payerType === "plan_managed" ? row.payerName : "", payerEmail: row.payerEmail, defaultRateId: row.defaultRateId ?? "" };
  const [draft, setDraft] = useState(start);
  useEffect(() => setDraft(start), [row.payerType, row.payerName, row.payerEmail, row.defaultRateId]); // eslint-disable-line react-hooks/exhaustive-deps
  const changed = JSON.stringify(draft) !== JSON.stringify(start);
  const save = useMutation({ mutationFn: () => financeApi.saveBilling(row.participantId, { ...draft, defaultRateId: draft.defaultRateId || null }), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["finance"] }); notify(`Billing saved for ${row.participantName}.`); } });
  return (
    <tr className="border-t border-line align-top">
      <td className={td}><strong className="font-semibold">{row.participantName}</strong>{row.problem && !changed ? <span className="mt-0.5 block text-[12.5px] font-medium text-danger">{row.problem}</span> : !changed && <span className="mt-0.5 flex items-center gap-1 text-[12.5px] font-medium text-[#16815e]"><Check className="size-3.5" />Ready to invoice</span>}</td>
      <td className={`${td} w-44`}><Select ariaLabel="Who pays" size="sm" value={draft.payerType} disabled={!canManage} onChange={(value) => setDraft({ ...draft, payerType: value as PayerType })} options={Object.entries(payerName).map(([value, label]) => ({ value, label }))} /></td>
      <td className={td}>{draft.payerType === "plan_managed" ? <div className="grid gap-1.5"><input aria-label="Plan manager name" className={field} value={draft.payerName} maxLength={160} disabled={!canManage} placeholder="Plan manager’s name" onChange={(event) => setDraft({ ...draft, payerName: event.target.value })} /><input aria-label="Plan manager email" type="email" className={field} value={draft.payerEmail} maxLength={254} disabled={!canManage} placeholder="Email for invoices" onChange={(event) => setDraft({ ...draft, payerEmail: event.target.value })} /></div> : <span className="text-[13px] text-muted">{draft.payerType === "self_managed" ? "Invoiced to the participant" : "Invoiced to the NDIA"}</span>}</td>
      <td className={`${td} w-64`}><Select ariaLabel="Support rate" size="sm" value={draft.defaultRateId} disabled={!canManage} placeholder="Choose a rate" onChange={(value) => setDraft({ ...draft, defaultRateId: value })} options={rates.filter((rate) => rate.active).map((rate) => ({ value: rate.id, label: rate.name, detail: rate.rate > 0 ? `$${rate.rate.toFixed(2)} ${rate.unit === "hour" ? "an hour" : rate.unit === "km" ? "per km" : "each"}` : "No amount set yet" }))} /></td>
      <td className={`${td} w-24 text-right`}>{canManage && changed && <button className="primary-button min-h-9!" disabled={save.isPending} onClick={() => save.mutate()}>Save</button>}</td>
    </tr>
  );
}

function PayLine({ row, canManage }: { row: PayRate; canManage: boolean }) {
  const queryClient = useQueryClient();
  const [rate, setRate] = useState(row.hourlyRate);
  const [classification, setClassification] = useState(row.classification);
  useEffect(() => { setRate(row.hourlyRate); setClassification(row.classification); }, [row.hourlyRate, row.classification]);
  const changed = rate !== row.hourlyRate || classification !== row.classification;
  const save = useMutation({ mutationFn: () => financeApi.savePayRate(row.employeeId, { hourlyRate: rate, classification }), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["finance"] }); notify(`Pay rate saved for ${row.employeeName}.`); } });
  return (
    <tr className="border-t border-line">
      <td className={td}><strong className="font-semibold">{row.employeeName}</strong><span className="block text-[12.5px] text-muted">{row.jobTitle}</span></td>
      <td className={td}><input aria-label="Classification" className={field} value={classification} maxLength={80} disabled={!canManage} placeholder="e.g. SCHADS Level 2" onChange={(event) => setClassification(event.target.value)} /></td>
      <td className={`${td} w-40`}><input aria-label="Hourly rate in dollars" type="number" min="0" step="0.01" inputMode="decimal" className={`${field} text-right tabular-nums ${rate > 0 ? "" : "border-warning!"}`} value={rate || ""} disabled={!canManage} placeholder="0.00" onChange={(event) => setRate(Number(event.target.value))} /></td>
      <td className={`${td} w-24 text-right`}>{canManage && changed && <button className="primary-button min-h-9!" disabled={save.isPending} onClick={() => save.mutate()}>Save</button>}</td>
    </tr>
  );
}

/** Everything invoices and pay depend on: rates, who each participant's invoices go to, staff pay, and how you invoice and run payroll. */
export function SetupTab({ canManage, settings }: { canManage: boolean; settings?: FinanceSettings }) {
  const queryClient = useQueryClient();
  const rates = useQuery({ queryKey: ["finance", "rates"], queryFn: financeApi.rates });
  const billing = useQuery({ queryKey: ["finance", "billing"], queryFn: financeApi.billing });
  const pay = useQuery({ queryKey: ["finance", "pay"], queryFn: financeApi.payRates });
  const [mode, setMode] = useState<FinanceSettings["payrollMode"]>(settings?.payrollMode ?? "built_in");
  useEffect(() => { if (settings) setMode(settings.payrollMode); }, [settings]);
  const save = useMutation({ mutationFn: financeApi.saveSettings, onSuccess: (next) => { queryClient.setQueryData(["finance", "settings"], next); void queryClient.invalidateQueries({ queryKey: ["finance"] }); notify("Finance settings saved."); } });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget); const text = (name: string) => form.get(name)?.toString().trim() ?? "";
    save.mutate({ businessName: text("businessName"), abn: text("abn"), invoicePrefix: text("invoicePrefix") || "INV-", paymentTermsDays: Number(text("paymentTermsDays") || 14), paymentDetails: text("paymentDetails"), gstRegistered: form.get("gstRegistered") === "on", payrollMode: mode, payrollProvider: mode === "external" ? text("payrollProvider") : "" });
  };
  const blank = { code: "", name: "", unit: "hour" as const, rate: 0, gstFree: true, active: true };
  return (
    <div className="grid gap-4">
      <Section id="finance-rates" title="Support rates" hint="What you charge for each kind of support. Enter your own amounts and item numbers: NDIS price limits change, so VivaWorkbench does not fill them in for you. An invoice line is hours × the rate.">
        {rates.isLoading ? <div className="p-4"><TableSkeleton rows={4} /></div> : <div className="overflow-x-auto"><table className="w-full min-w-[900px] border-collapse"><thead className="bg-canvas"><tr><th className={th}>Support</th><th className={th}>Item number</th><th className={th}>Unit</th><th className={`${th} text-right`}>Rate ($)</th><th className={th} /><th className={th} /><th className={th} /></tr></thead>
          <tbody>{(rates.data ?? []).map((rate) => <RateRow key={rate.id} rate={rate} canManage={canManage} />)}{canManage && <RateRow key={`new-${rates.data?.length ?? 0}`} rate={blank} canManage />}</tbody></table></div>}
      </Section>
      <Section id="finance-billing" title="Who each participant’s invoices go to" hint="Plan-managed participants are invoiced to their plan manager; self-managed participants are invoiced directly. Choose the rate used for their shifts.">
        {billing.isLoading ? <div className="p-4"><TableSkeleton rows={4} /></div> : <div className="overflow-x-auto"><table className="w-full min-w-[900px] border-collapse"><thead className="bg-canvas"><tr><th className={th}>Participant</th><th className={th}>Who pays</th><th className={th}>Plan manager</th><th className={th}>Rate for their shifts</th><th className={th} /></tr></thead>
          <tbody>{(billing.data ?? []).map((row) => <BillingLine key={row.participantId} row={row} rates={rates.data ?? []} canManage={canManage} />)}</tbody></table></div>}
      </Section>
      <Section id="finance-pay" title="Staff pay rates" hint="The hourly rate used when a pay run is prepared here. Not needed if payroll is run in another system.">
        {pay.isLoading ? <div className="p-4"><TableSkeleton rows={4} /></div> : <div className="overflow-x-auto"><table className="w-full min-w-[640px] border-collapse"><thead className="bg-canvas"><tr><th className={th}>Team member</th><th className={th}>Classification</th><th className={`${th} text-right`}>Hourly rate ($)</th><th className={th} /></tr></thead>
          <tbody>{(pay.data ?? []).map((row) => <PayLine key={row.employeeId} row={row} canManage={canManage} />)}</tbody></table></div>}
      </Section>
      <Section id="finance-travel" title="Travel and expenses" hint="What workers are paid back for kilometres, which support items travel and expenses are billed under, and when a receipt or a person is needed. Workers record these when they clock out in the app.">
        <ClaimSettingsSection canManage={canManage} rates={rates.data ?? []} />
      </Section>
      <Section id="finance-settings" title="Invoice details and payroll" hint="What appears on your invoices, and where payroll is run.">
        <form key={settings ? "loaded" : "loading"} onSubmit={submit} className="grid gap-5 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">Business name on invoices<input name="businessName" className={field} defaultValue={settings?.businessName} maxLength={160} disabled={!canManage} placeholder="Your registered business name" /></label>
            <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">ABN<input name="abn" className={field} defaultValue={settings?.abn} maxLength={20} disabled={!canManage} placeholder="00 000 000 000" /></label>
            <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">Invoice number prefix<input name="invoicePrefix" className={field} defaultValue={settings?.invoicePrefix ?? "INV-"} maxLength={12} disabled={!canManage} /><span className="text-[12px] font-normal text-muted">Next invoice: {settings?.invoicePrefix ?? "INV-"}{String(settings?.nextInvoiceNumber ?? 1001).padStart(4, "0")}</span></label>
            <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">Payment terms (days)<input name="paymentTermsDays" type="number" min="0" max="120" className={field} defaultValue={settings?.paymentTermsDays ?? 14} disabled={!canManage} /></label>
          </div>
          <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">How to pay (shown on invoices)<textarea name="paymentDetails" className="workspace-field min-h-20 py-2.5" defaultValue={settings?.paymentDetails} maxLength={600} disabled={!canManage} placeholder="e.g. BSB 000-000 · Account 12345678 · Account name" /></label>
          <label className="flex items-start gap-3 rounded-xl border border-line p-3 text-[13.5px] text-ink"><input type="checkbox" name="gstRegistered" defaultChecked={settings?.gstRegistered} disabled={!canManage} className="mt-0.5 size-4" /><span><strong className="block font-semibold">We are registered for GST</strong><span className="text-[12.5px] text-muted">GST is added only to rates that are not marked GST-free. Most NDIS supports are GST-free.</span></span></label>
          <fieldset className="m-0 grid gap-2 border-0 p-0"><legend className="mb-1 p-0 text-[12.5px] font-semibold text-ink">Where payroll is run</legend>
            <div role="radiogroup" aria-label="Where payroll is run" className="grid gap-2 sm:grid-cols-2">{([["built_in", "In VivaWorkbench", "Prepare pay runs here from approved timesheets (gross pay)."], ["external", "In another payroll system", "Export approved hours. Pay runs here are switched off."]] as const).map(([value, label, detail]) => { const on = mode === value; return <button key={value} type="button" role="radio" aria-checked={on} disabled={!canManage} onClick={() => setMode(value)} className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-colors ${on ? "border-[#cfd6d2] bg-[#f4f6f5]" : "border-line bg-white hover:border-[#c3ccc7]"}`}><span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border ${on ? "border-brand-600" : "border-[#c9d1cd]"}`}>{on && <span className="size-2 rounded-full bg-brand-600" />}</span><span><strong className="block text-[13.5px] font-semibold text-ink">{label}</strong><span className="text-[12.5px] text-muted">{detail}</span></span></button>; })}</div>
            {mode === "external" && <label className="mt-1 grid max-w-[420px] gap-1.5 text-[12.5px] font-semibold text-ink">Which payroll system?<input name="payrollProvider" className={field} defaultValue={settings?.payrollProvider} maxLength={80} required placeholder="e.g. Employment Hero, Xero Payroll, MYOB" /></label>}
          </fieldset>
          {save.isError && <p role="alert" className="m-0 text-[13px] font-medium text-danger">{problemText(save.error, "Could not save the settings.")}</p>}
          {canManage && <div><button className="primary-button" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save settings"}</button></div>}
        </form>
      </Section>
    </div>
  );
}
