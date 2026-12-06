import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { Car, Check, Clock3, FileText, Paperclip, Pencil, Plus, ReceiptText, Route, Trash2, Undo2, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Select } from "../../components/Select";
import { Tip } from "../../components/Tip";
import { ApiError, claimsApi, claimText, expenseCategoryLabel, type Claim, type ClaimInput, type ClaimKind, type ExpenseCategory } from "../../liveApi";

const money = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" });
const problem = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);
const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));

/** Where a claim is up to, as coloured text, with what it means. */
export const claimLook = {
  pending: { label: "Waiting", colour: "#b86e00", means: "Not checked yet. It can still be changed or removed." },
  receipt: { label: "Needs a receipt", colour: "#b86e00", means: "This expense is over the amount your business needs a receipt for. Attach a photo or PDF so it can be approved." },
  approved: { label: "Approved", colour: "#1a6fb0", means: "Approved. It will be paid back in the next pay run." },
  auto: { label: "Approved by Tick", colour: "#1a6fb0", means: "Within the limit your business set, with a receipt where needed, so Tick approved it. It will be paid back in the next pay run." },
  rejected: { label: "Not approved", colour: "var(--color-danger)", means: "This claim won't be paid back. The reason is shown beside it." },
  paid: { label: "Paid back", colour: "#16815e", means: "Paid back in a pay run. It is on the payslip for that pay day." },
} as const;
export const lookFor = (claim: Pick<Claim, "status" | "needsReceipt" | "paid" | "autoApproved">) =>
  claim.paid ? claimLook.paid : claim.status === "approved" ? (claim.autoApproved ? claimLook.auto : claimLook.approved) : claim.status === "rejected" ? claimLook.rejected : claim.needsReceipt ? claimLook.receipt : claimLook.pending;
const kindIcon: Record<ClaimKind, typeof Car> = { participant_km: Car, travel_km: Route, travel_time: Clock3, expense: ReceiptText };
const kindName: Record<ClaimKind, string> = { participant_km: "Kilometres with the participant", travel_km: "Kilometres between shifts", travel_time: "Travel time between shifts", expense: "Expense" };
const quickReasons = ["No receipt", "Not part of this shift", "More than we agreed", "Already paid another way"];

/** The status of a claim as coloured text with its meaning on hover. */
export function ClaimStatus({ claim }: { claim: Pick<Claim, "status" | "needsReceipt" | "paid" | "autoApproved"> }) {
  const look = lookFor(claim);
  return <Tip title={look.label} text={look.means} focusable><span className="whitespace-nowrap text-[12px] font-semibold" style={{ color: look.colour }}>{look.label}</span></Tip>;
}

function ReceiptButton({ claim, onSaved, disabled }: { claim: Claim; onSaved: (claim: Claim) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const upload = useMutation({ mutationFn: (file: File) => claimsApi.receipt(claim.id, file), onSuccess: (saved) => { onSaved(saved); notify("Receipt attached."); } });
  return <>
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) upload.mutate(file); }} />
    <button type="button" className={`inline-flex items-center gap-1 border-0 bg-transparent p-0 text-[12px] font-semibold ${claim.needsReceipt ? "text-ink" : "text-muted"} underline-offset-2 hover:underline`} disabled={disabled || upload.isPending} onClick={() => input.current?.click()}>
      <Paperclip className="size-3.5" />{upload.isPending ? "Attaching…" : claim.hasReceipt ? "Replace receipt" : "Attach receipt"}
    </button>
    {upload.isError && <span role="alert" className="text-[12px] font-medium text-danger">{problem(upload.error, "The receipt didn't upload.")}</span>}
  </>;
}

/** The fields for one claim: how far, how long or how much, and what it was for. */
function ClaimFields({ kind, value, onChange, categories }: { kind: ClaimKind; value: ClaimInput; onChange: (next: ClaimInput) => void; categories: Array<{ id: ExpenseCategory; label: string }> }) {
  const field = "workspace-field min-h-10";
  if (kind === "expense") return <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_130px]">
    <Select ariaLabel="What it was for" size="sm" value={value.category ?? ""} placeholder="What was it for?" onChange={(next) => onChange({ ...value, category: next as ExpenseCategory })} options={categories.map((item) => ({ value: item.id, label: item.label }))} />
    <label className="relative"><span className="sr-only">Amount paid</span><span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-muted">$</span><input aria-label="Amount paid" type="number" min="0" max="5000" step="0.01" inputMode="decimal" className={`${field} w-full pl-6 text-right tabular-nums`} placeholder="0.00" value={value.amount ?? ""} onChange={(event) => onChange({ ...value, amount: event.target.value === "" ? undefined : Number(event.target.value) })} /></label>
    <input aria-label="What it was (optional)" className={`${field} sm:col-span-2`} maxLength={300} placeholder="What it was, e.g. Cinema tickets (optional)" value={value.note ?? ""} onChange={(event) => onChange({ ...value, note: event.target.value })} />
  </div>;
  return <div className="grid gap-2 sm:grid-cols-[150px_minmax(0,1fr)]">
    <label className="relative"><span className="sr-only">{kind === "travel_time" ? "Minutes" : "Kilometres"}</span><input aria-label={kind === "travel_time" ? "Minutes" : "Kilometres"} type="number" min="0" max={kind === "travel_time" ? 600 : 2000} step={kind === "travel_time" ? 1 : 0.1} inputMode="decimal" className={`${field} w-full pr-12 text-right tabular-nums`} placeholder="0" value={value.quantity ?? ""} onChange={(event) => onChange({ ...value, quantity: event.target.value === "" ? undefined : Number(event.target.value) })} /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12.5px] text-muted">{kind === "travel_time" ? "min" : "km"}</span></label>
    <input aria-label="Where to (optional)" className={field} maxLength={300} placeholder={kind === "participant_km" ? "Where you went, e.g. Library and shops (optional)" : "From where (optional)"} value={value.note ?? ""} onChange={(event) => onChange({ ...value, note: event.target.value })} />
  </div>;
}

/**
 * Travel and expenses on one shift. Workers add and change their own until they are decided; coordinators can too;
 * finance approves or rejects each one (with a reason the worker is emailed). Decisions show at once and are put
 * back if the server refuses them.
 */
export function ClaimsEditor({ shiftId, claims, canDecide = false, canEdit = true, refresh, empty }: { shiftId: string; claims: Claim[]; canDecide?: boolean; canEdit?: boolean; refresh: QueryKey[]; empty?: ReactNode }) {
  const queryClient = useQueryClient();
  const [list, setList] = useState(claims);
  useEffect(() => setList(claims), [claims]);
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<ClaimKind>("participant_km");
  const [draft, setDraft] = useState<ClaimInput>({ kind: "participant_km" });
  const [file, setFile] = useState<File | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [edit, setEdit] = useState<ClaimInput>({ kind: "participant_km" });
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const options = useQuery({ queryKey: ["claims", "options"], queryFn: claimsApi.options, staleTime: 60_000, enabled: canEdit });
  const done = () => { for (const key of refresh) void queryClient.invalidateQueries({ queryKey: key }); };
  const replace = (saved: Claim) => setList((current) => current.map((item) => (item.id === saved.id ? saved : item)));

  const add = useMutation({
    mutationFn: async () => {
      const [created] = await claimsApi.add(shiftId, [{ ...draft, kind }]);
      return file && created && kind === "expense" ? claimsApi.receipt(created.id, file).catch(() => created) : created!;
    },
    onSuccess: (created) => { setList((current) => [...current, created]); setAdding(false); setDraft({ kind }); setFile(null); setError(""); done(); notify("Added."); },
    onError: (cause) => setError(problem(cause, "That couldn't be added.")),
  });
  const save = useMutation({ mutationFn: (id: string) => claimsApi.update(id, { quantity: edit.quantity, amount: edit.amount, category: edit.category, note: edit.note ?? "" }), onSuccess: (saved) => { replace(saved); setEditing(null); setError(""); done(); }, onError: (cause) => setError(problem(cause, "That couldn't be saved.")) });
  const remove = useMutation({ mutationFn: (id: string) => claimsApi.remove(id), onSuccess: (_result, id) => { setList((current) => current.filter((item) => item.id !== id)); done(); }, onError: (cause) => setError(problem(cause, "That couldn't be removed.")) });
  // Optimistic: the claim changes on screen straight away, and goes back if the server says no.
  const decide = useMutation({
    mutationFn: ({ ids, decision, why }: { ids: string[]; decision: "approve" | "reject" | "reopen"; why?: string }) => claimsApi.decide(ids, decision, why),
    onMutate: ({ ids, decision, why }) => {
      const before = list;
      setList((current) => current.map((item) => (ids.includes(item.id) ? { ...item, status: decision === "approve" ? "approved" : decision === "reject" ? "rejected" : "pending", reason: decision === "reject" ? why : undefined, autoApproved: false, needsReceipt: decision === "reopen" ? item.needsReceipt : false } : item)));
      setRejecting(null); setReason(""); setError("");
      return { before };
    },
    onError: (cause, _input, context) => { if (context) setList(context.before); setError(problem(cause, "That decision couldn't be saved.")); },
    onSuccess: (result, input) => { done(); if (input.decision === "reject") notify(result.told ? "Not approved. The worker has been emailed the reason." : "Not approved. The worker will see the reason in their pay."); },
  });
  const billable = useMutation({
    mutationFn: ({ id, value }: { id: string; value: boolean }) => claimsApi.update(id, { billable: value }),
    onMutate: ({ id, value }) => { const before = list; setList((current) => current.map((item) => (item.id === id ? { ...item, billable: value } : item))); return { before }; },
    onError: (cause, _input, context) => { if (context) setList(context.before); setError(problem(cause, "That couldn't be changed.")); },
    onSuccess: () => done(),
  });

  const kinds: ClaimKind[] = ["participant_km", ...(options.data?.betweenTravel ? (["travel_km", "travel_time"] as const) : []), "expense"];
  const waiting = list.filter((claim) => claim.status === "pending");
  const canAdd = kind === "expense" ? Boolean(draft.category && (draft.amount ?? 0) > 0) : (draft.quantity ?? 0) > 0;
  const updateNeeded = options.error instanceof ApiError && options.error.code === "DATABASE_UPDATE_NEEDED";

  return (
    <div className="grid gap-2">
      {list.length === 0 && !adding && (empty ?? null)}
      {list.length > 0 && <ul className="m-0 grid list-none gap-1.5 p-0">{list.map((claim) => {
        const Icon = kindIcon[claim.kind];
        const open = claim.status === "pending";
        const mayEdit = canEdit && open;
        return (
          <li key={claim.id} className="pop-in rounded-xl border border-line bg-white px-3 py-2.5">
            {editing === claim.id ? (
              <div className="grid gap-2">
                <span className="text-[12.5px] font-semibold text-ink">{kindName[claim.kind]}</span>
                <ClaimFields kind={claim.kind} value={edit} onChange={setEdit} categories={options.data?.categories ?? (Object.keys(expenseCategoryLabel) as ExpenseCategory[]).map((id) => ({ id, label: expenseCategoryLabel[id] }))} />
                <div className="flex gap-2"><button type="button" className="primary-button min-h-9!" disabled={save.isPending} onClick={() => save.mutate(claim.id)}>{save.isPending ? "Saving…" : "Save"}</button><button type="button" className="secondary-button min-h-9!" onClick={() => setEditing(null)}>Cancel</button></div>
              </div>
            ) : (
              <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
                <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-[#f4f6f5] text-ink"><Icon className="size-3.5" /></span>
                <span className="min-w-0 flex-1">
                  <strong className="block text-[13px] font-semibold text-ink">{claimText(claim)}</strong>
                  <span className="block text-[12px] text-muted">{[claim.note, claim.employeeName && canDecide ? claim.employeeName : "", claim.invoiced ? "On an invoice" : ""].filter(Boolean).join(" · ") || kindName[claim.kind]}</span>
                  {claim.status === "rejected" && claim.reason && <span className="mt-0.5 block text-[12px] font-medium text-danger">Reason: {claim.reason}</span>}
                </span>
                <span className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
                  <ClaimStatus claim={claim} />
                  {claim.kind === "expense" && claim.hasReceipt && <a className="inline-flex items-center gap-1 text-[12px] font-semibold text-ink" href={claimsApi.receiptUrl(claim.id)} target="_blank" rel="noreferrer"><FileText className="size-3.5" />Receipt</a>}
                  {claim.kind === "expense" && mayEdit && <ReceiptButton claim={claim} onSaved={(saved) => { replace(saved); done(); }} />}
                  {canDecide && !claim.paid && !claim.invoiced && claim.status !== "rejected" && claim.kind !== "travel_time" && <label className="inline-flex items-center gap-1.5 text-[12px] text-copy"><input type="checkbox" className="size-3.5 accent-[var(--color-brand-600)]" checked={claim.billable} onChange={(event) => billable.mutate({ id: claim.id, value: event.target.checked })} />Bill to participant</label>}
                  {mayEdit && <Tip text="Change it"><button type="button" aria-label="Change this claim" className="grid size-7 place-items-center rounded-lg border-0 bg-transparent text-muted hover:bg-canvas hover:text-ink" onClick={() => { setEditing(claim.id); setEdit({ kind: claim.kind, quantity: claim.quantity, amount: claim.amount, category: claim.category, note: claim.note }); }}><Pencil className="size-3.5" /></button></Tip>}
                  {mayEdit && <Tip text="Remove it"><button type="button" aria-label="Remove this claim" className="grid size-7 place-items-center rounded-lg border-0 bg-transparent text-muted hover:bg-danger/5 hover:text-danger" disabled={remove.isPending} onClick={() => remove.mutate(claim.id)}><Trash2 className="size-3.5" /></button></Tip>}
                  {canDecide && open && <>
                    <button type="button" className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[#cfe3f3] bg-[#f1f8fd] px-2.5 text-[12px] font-semibold text-[#1a5f9c]" onClick={() => decide.mutate({ ids: [claim.id], decision: "approve" })}><Check className="size-3.5" />Approve</button>
                    <button type="button" className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-line bg-white px-2.5 text-[12px] font-semibold text-copy" onClick={() => { setRejecting(claim.id); setReason(""); }}><X className="size-3.5" />Not approve</button>
                  </>}
                  {canDecide && claim.status !== "pending" && !claim.paid && !claim.invoiced && <Tip text="Put it back to waiting"><button type="button" aria-label="Put back to waiting" className="grid size-7 place-items-center rounded-lg border-0 bg-transparent text-muted hover:bg-canvas hover:text-ink" onClick={() => decide.mutate({ ids: [claim.id], decision: "reopen" })}><Undo2 className="size-3.5" /></button></Tip>}
                </span>
                {rejecting === claim.id && (
                  <form className="pop-in mt-1 grid w-full gap-2 rounded-lg bg-canvas p-2.5" onSubmit={(event) => { event.preventDefault(); if (reason.trim().length >= 3) decide.mutate({ ids: [claim.id], decision: "reject", why: reason.trim() }); }}>
                    <span className="text-[12px] font-semibold text-ink">Why isn't it approved? The worker is told.</span>
                    <div className="flex flex-wrap gap-1.5">{quickReasons.map((text) => <button key={text} type="button" className={`rounded-full border px-2.5 py-1 text-[11.5px] font-medium ${reason === text ? "border-ink bg-ink text-[#fff]" : "border-line bg-white text-copy"}`} onClick={() => setReason(text)}>{text}</button>)}</div>
                    <div className="flex flex-wrap gap-2"><input autoFocus aria-label="Reason" className="workspace-field min-h-9 min-w-0 flex-1" maxLength={300} placeholder="Or write the reason" value={reason} onChange={(event) => setReason(event.target.value)} /><button className="primary-button min-h-9!" disabled={reason.trim().length < 3}>Send</button><button type="button" className="secondary-button min-h-9!" onClick={() => setRejecting(null)}>Cancel</button></div>
                  </form>
                )}
              </div>
            )}
          </li>
        );
      })}</ul>}
      {canDecide && waiting.length > 1 && <div className="flex justify-end"><button type="button" className="secondary-button min-h-8! text-[12px]!" onClick={() => decide.mutate({ ids: waiting.filter((claim) => !claim.needsReceipt).map((claim) => claim.id), decision: "approve" })} disabled={!waiting.some((claim) => !claim.needsReceipt)}><Check className="size-3.5" />Approve all {waiting.filter((claim) => !claim.needsReceipt).length} waiting</button></div>}
      {canEdit && !updateNeeded && (adding ? (
        <form className="pop-in grid gap-2.5 rounded-xl border border-[#dfe4e1] bg-[#f4f6f5]/40 p-3" onSubmit={(event) => { event.preventDefault(); if (canAdd) add.mutate(); }}>
          <div role="radiogroup" aria-label="What to add" className="flex flex-wrap gap-1.5">{kinds.map((item) => { const Icon = kindIcon[item]; return <button key={item} type="button" role="radio" aria-checked={kind === item} onClick={() => { setKind(item); setDraft({ kind: item }); setFile(null); }} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold transition-colors ${kind === item ? "border-brand-600 bg-brand-600 text-[#fff]" : "border-line bg-white text-copy hover:border-[#cfd6d2]"}`}><Icon className="size-3.5" />{kindName[item]}</button>; })}</div>
          <ClaimFields kind={kind} value={draft} onChange={setDraft} categories={options.data?.categories ?? []} />
          {kind === "expense" && <label className="flex flex-wrap items-center gap-2 text-[12.5px] text-copy"><Paperclip className="size-3.5 text-muted" /><span>Receipt{options.data && (draft.amount ?? 0) > options.data.receiptRequiredOver ? <strong className="font-semibold text-ink"> (needed over {money.format(options.data.receiptRequiredOver)})</strong> : " (optional)"}</span><input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="text-[12px]" onChange={(event) => setFile(event.target.files?.[0] ?? null)} /></label>}
          <div className="flex gap-2"><button className="primary-button min-h-9!" disabled={!canAdd || add.isPending}>{add.isPending ? "Adding…" : "Add"}</button><button type="button" className="secondary-button min-h-9!" onClick={() => { setAdding(false); setError(""); }}>Cancel</button></div>
        </form>
      ) : <div><button type="button" className="inline-flex items-center gap-1.5 border-0 bg-transparent p-0 text-[12.5px] font-semibold text-ink" onClick={() => setAdding(true)}><Plus className="size-3.5" />Add travel or an expense</button></div>)}
      {updateNeeded && <p className="m-0 text-[12.5px] text-muted">Travel and expenses need a database update before they can be added here.</p>}
      {error && <p role="alert" className="m-0 text-[12.5px] font-medium text-danger">{error}</p>}
    </div>
  );
}
