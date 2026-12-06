import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Car } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Select } from "../../components/Select";
import { Skeleton } from "../../components/Skeleton";
import { ApiError, claimsApi, expenseCategoryLabel, type ClaimSettings, type ExpenseCategory, type SupportRate } from "../../liveApi";

const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
const field = "workspace-field min-h-10";
const label = "grid gap-1.5 text-[12.5px] font-semibold text-ink";
const hint = "text-[12px] font-normal leading-5 text-muted";
const categories = Object.keys(expenseCategoryLabel) as ExpenseCategory[];

/**
 * Finance › Set-up › Travel and expenses: what workers are paid back per km, which support items travel and expenses
 * are billed under, which expenses are claimed and billed, when a receipt is needed, and how much Tick may approve.
 */
export function ClaimSettingsSection({ canManage, rates }: { canManage: boolean; rates: SupportRate[] }) {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: ["finance", "claim-settings"], queryFn: claimsApi.settings, retry: false });
  const [draft, setDraft] = useState<ClaimSettings | null>(null);
  useEffect(() => { if (settings.data) setDraft(settings.data); }, [settings.data]);
  const save = useMutation({
    mutationFn: (input: ClaimSettings) => claimsApi.saveSettings({ kmReimbursementRate: input.kmReimbursementRate, claimBetweenTravel: input.claimBetweenTravel, participantKmRateId: input.participantKmRateId, travelKmRateId: input.travelKmRateId, travelTimeRateId: input.travelTimeRateId, expenseRateId: input.expenseRateId, expenseCategories: input.expenseCategories, receiptRequiredOver: input.receiptRequiredOver, autoApproveLimit: input.autoApproveLimit }),
    onSuccess: (next) => { queryClient.setQueryData(["finance", "claim-settings"], next); void queryClient.invalidateQueries({ queryKey: ["finance"] }); void queryClient.invalidateQueries({ queryKey: ["claims", "options"] }); notify("Travel and expense settings saved."); },
  });

  if (settings.isError) {
    const code = settings.error instanceof ApiError ? settings.error.code : "";
    return <p className="m-0 p-5 text-[13.5px] text-muted">{code === "DATABASE_UPDATE_NEEDED" ? "Travel and expenses need a database update. Ask your administrator to run the latest update, then come back here." : "These settings couldn't be loaded."}</p>;
  }
  if (!draft) return <div className="grid gap-3 p-5"><Skeleton className="h-10 w-1/2 rounded-lg" /><Skeleton className="h-24 w-full rounded-xl" /><Skeleton className="h-32 w-full rounded-xl" /></div>;

  const pick = (units: SupportRate["unit"][]) => rates.filter((rate) => rate.active && units.includes(rate.unit)).map((rate) => ({ value: rate.id, label: rate.name, detail: `${rate.code || "No item number"} · ${rate.rate > 0 ? `$${rate.rate.toFixed(2)} ${rate.unit === "hour" ? "an hour" : rate.unit === "km" ? "per km" : "each"}` : "no amount set"}` }));
  const set = <K extends keyof ClaimSettings>(key: K, value: ClaimSettings[K]) => setDraft({ ...draft, [key]: value });
  const changed = JSON.stringify(draft) !== JSON.stringify(settings.data);
  const submit = (event: FormEvent) => { event.preventDefault(); save.mutate(draft); };
  const mapping: Array<[keyof ClaimSettings, string, string, SupportRate["unit"][]]> = [
    ["participantKmRateId", "Kilometres with the participant", "Usually activity-based transport, per km.", ["km"]],
    ...(draft.claimBetweenTravel ? [["travelKmRateId", "Kilometres between shifts", "Provider travel (non-labour costs), per km.", ["km"]] as [keyof ClaimSettings, string, string, SupportRate["unit"][]], ["travelTimeRateId", "Travel time between shifts", "Provider travel (labour costs), per hour. Left empty, the participant's own hourly support item is used.", ["hour"]] as [keyof ClaimSettings, string, string, SupportRate["unit"][]]] : []),
    ["expenseRateId", "Expenses billed to the participant", "Billed at what the worker paid. Only categories marked “Bill to participant” below.", ["each", "hour", "km"]],
  ];

  return (
    <form onSubmit={submit} className="grid gap-6 p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>Paid back to workers per km
          <span className="relative"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-muted">$</span><input type="number" min="0" max="5" step="0.01" inputMode="decimal" className={`${field} w-full pl-6 tabular-nums ${draft.kmReimbursementRate === null ? "border-warning!" : ""}`} disabled={!canManage} placeholder="e.g. 0.88" value={draft.kmReimbursementRate ?? ""} onChange={(event) => set("kmReimbursementRate", event.target.value === "" ? null : Number(event.target.value))} /></span>
          <span className={hint}>{draft.kmReimbursementRate === null ? "Not set yet. Approved kilometres can't go into a pay run until it is. Many businesses use the ATO cents-per-km rate." : "Added to the worker's pay as a reimbursement, not as wages."}</span>
        </label>
        <div className={label}>Travel between shifts
          <button type="button" role="switch" aria-checked={draft.claimBetweenTravel} disabled={!canManage} onClick={() => set("claimBetweenTravel", !draft.claimBetweenTravel)} className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-colors ${draft.claimBetweenTravel ? "border-[#cfd6d2] bg-[#f4f6f5]" : "border-line bg-white"}`}>
            <span className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors ${draft.claimBetweenTravel ? "bg-brand-600" : "bg-[#cdd5d1]"}`}><span className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left] duration-200 ${draft.claimBetweenTravel ? "left-[18px]" : "left-0.5"}`} /></span>
            <span><strong className="block text-[13.5px] font-semibold text-ink">{draft.claimBetweenTravel ? "Workers are asked about it" : "Not claimed"}</strong><span className="text-[12.5px] font-normal text-muted">Kilometres and minutes getting to a shift from the one before. Travel time is paid as hours.</span></span>
          </button>
        </div>
      </div>

      <fieldset className="m-0 grid gap-3 border-0 p-0">
        <legend className="mb-1 p-0 text-[12.5px] font-semibold text-ink">Which support item each is billed under</legend>
        <div className="grid gap-3 sm:grid-cols-2">{mapping.map(([key, name, help, units]) => (
          <div key={key} className={label}>{name}
            <Select ariaLabel={name} size="sm" disabled={!canManage} value={(draft[key] as string | null) ?? ""} placeholder="Not billed yet: choose an item" onChange={(value) => set(key, (value || null) as never)} options={[...pick(units)]} />
            <span className={hint}>{help}</span>
          </div>
        ))}</div>
        {rates.length > 0 && !rates.some((rate) => rate.unit === "km") && <p className="m-0 text-[12.5px] text-[#8a5a00]">Add a support rate with the unit “Per km” above to bill kilometres.</p>}
      </fieldset>

      <fieldset className="m-0 grid gap-2 border-0 p-0">
        <legend className="mb-1 p-0 text-[12.5px] font-semibold text-ink">Expenses workers can claim</legend>
        <div className="overflow-hidden rounded-xl border border-line">{categories.map((category) => {
          const value = draft.expenseCategories[category];
          return (
            <div key={category} className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-3.5 py-2.5 first:border-t-0">
              <span className="text-[13.5px] font-medium text-ink">{expenseCategoryLabel[category]}</span>
              <span className="flex items-center gap-4 text-[12.5px] text-copy">
                <label className="inline-flex items-center gap-1.5"><input type="checkbox" className="size-4 accent-[var(--color-brand-600)]" disabled={!canManage} checked={value.on} onChange={(event) => set("expenseCategories", { ...draft.expenseCategories, [category]: { ...value, on: event.target.checked } })} />Workers can claim</label>
                <label className={`inline-flex items-center gap-1.5 ${value.on ? "" : "opacity-50"}`}><input type="checkbox" className="size-4 accent-[var(--color-brand-600)]" disabled={!canManage || !value.on} checked={value.bill} onChange={(event) => set("expenseCategories", { ...draft.expenseCategories, [category]: { ...value, bill: event.target.checked } })} />Bill to participant</label>
              </span>
            </div>
          );
        })}</div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>A receipt is needed above
          <span className="relative"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-muted">$</span><input type="number" min="0" step="0.01" inputMode="decimal" className={`${field} w-full pl-6 tabular-nums`} disabled={!canManage} value={draft.receiptRequiredOver} onChange={(event) => set("receiptRequiredOver", Number(event.target.value || 0))} /></span>
          <span className={hint}>Expenses above this stay waiting until a photo or PDF of the receipt is attached. $0 means every expense.</span>
        </label>
        <label className={label}>Tick may approve claims up to
          <span className="relative"><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-muted">$</span><input type="number" min="0" step="0.01" inputMode="decimal" className={`${field} w-full pl-6 tabular-nums`} disabled={!canManage} value={draft.autoApproveLimit} onChange={(event) => set("autoApproveLimit", Number(event.target.value || 0))} /></span>
          <span className={hint}>{draft.autoApproveLimit > 0 ? `When Tick is set to act, a claim worth $${draft.autoApproveLimit.toFixed(2)} or less, with any receipt needed, is approved for you. Anything over is left for a person.` : "$0: Tick never approves a claim. A person checks every one."}</span>
        </label>
      </div>

      {save.isError && <p role="alert" className="m-0 text-[13px] font-medium text-danger">{save.error instanceof ApiError ? save.error.message : "These settings couldn't be saved."}</p>}
      {canManage && <div className="flex items-center gap-3"><button className="primary-button" disabled={save.isPending || !changed}><Car className="size-4" />{save.isPending ? "Saving…" : "Save travel and expenses"}</button>{changed && <span className="text-[12.5px] text-muted">Unsaved changes</span>}</div>}
    </form>
  );
}
