import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, CalendarDays, Pencil, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Skeleton } from "../../components/Skeleton";
import { liveApi } from "../../liveApi";
import type { CredentialKind, WorkerCredential } from "../../types";

export const credentialNames: Record<CredentialKind, string> = {
  ndis_worker_screening: "NDIS worker screening", ndis_orientation: "NDIS orientation module", police_check: "Police check", wwcc: "Working with children check",
  first_aid: "First aid certificate", cpr: "CPR certificate", drivers_licence: "Driver’s licence", car_insurance: "Car insurance",
  manual_handling: "Manual handling", medication: "Medication training", infection_control: "Infection control", other: "Other",
};
const required: CredentialKind[] = ["ndis_worker_screening", "ndis_orientation", "first_aid", "cpr"];
const today = () => new Date().toLocaleDateString("en-CA");
const display = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric" });
const shown = (day?: string) => (day ? display.format(new Date(`${day}T12:00:00`)) : "No expiry");
const nameOf = (credential: WorkerCredential) => (credential.kind === "other" && credential.label ? credential.label : credentialNames[credential.kind]);

function state(credential: WorkerCredential) {
  if (!credential.expiresOn) return { label: "Current", tone: "bg-[#e3f5ec] text-[#16815e]" };
  const days = Math.round((Date.parse(`${credential.expiresOn}T12:00:00`) - Date.parse(`${today()}T12:00:00`)) / 86_400_000);
  if (days < 0) return { label: "Expired", tone: "bg-[#fbe6ea] text-[#c44d63]" };
  if (days <= 60) return { label: `Expires in ${days} day${days === 1 ? "" : "s"}`, tone: "bg-[#fbf3d9] text-[#8a6a12]" };
  return { label: "Current", tone: "bg-[#e3f5ec] text-[#16815e]" };
}

/** A worker's checks and certificates, birthday and next review: what the compliance and expiry widgets read. */
export function CredentialsCard({ employeeId, canEdit }: { employeeId: string; canEdit: boolean }) {
  const queryClient = useQueryClient();
  const key = ["worker-credentials", employeeId];
  const query = useQuery({ queryKey: key, queryFn: () => liveApi.workerCredentials(employeeId), retry: false });
  const [editing, setEditing] = useState<WorkerCredential | "new" | null>(null);
  const [kind, setKind] = useState<CredentialKind>("first_aid");
  const [error, setError] = useState("");
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: key }), queryClient.invalidateQueries({ queryKey: ["dashboard"] })]);

  const save = useMutation({
    mutationFn: (input: { kind: CredentialKind; label: string; reference: string | null; issuedOn: string | null; expiresOn: string | null }) =>
      editing && editing !== "new" ? liveApi.updateCredential(editing.id, input) : liveApi.addCredential(employeeId, input),
    onSuccess: () => { setEditing(null); setError(""); return refresh(); },
    onError: (problem: Error) => setError(problem.message),
  });
  const remove = useMutation({ mutationFn: liveApi.removeCredential, onSettled: refresh });
  const dates = useMutation({
    mutationFn: (input: { dateOfBirth?: string | null; nextReviewOn?: string | null }) => liveApi.saveWorkerDates(employeeId, input),
    onSuccess: refresh,
    onError: (problem: Error) => setError(problem.message),
  });

  const open = (target: WorkerCredential | "new") => { setEditing(target); setKind(target === "new" ? "first_aid" : target.kind); setError(""); };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    save.mutate({ kind, label: text("label"), reference: text("reference") || null, issuedOn: text("issuedOn") || null, expiresOn: text("expiresOn") || null });
  };

  if (query.isLoading) return <Skeleton className="h-40 w-full rounded-2xl" />;
  if (query.isError || !query.data) return null; // Older database without credentials: the rest of the profile still works.
  const { credentials } = query.data;
  const held = (wanted: CredentialKind) => credentials.some((item) => item.kind === wanted && state(item).label !== "Expired");
  const done = required.filter(held).length;

  return (
    <section className="rounded-2xl border border-line p-4">
      <div className="flex items-start justify-between gap-3">
        <div><h3 className="m-0 text-[14px] font-semibold text-ink">Checks & certificates</h3><p className="m-0 mt-0.5 text-[12px] text-muted">{done} of {required.length} required checks current</p></div>
        {canEdit && editing === null && <button className="secondary-button" onClick={() => open("new")}><Plus size={15} />Add</button>}
      </div>
      <span className="mt-3 block h-2 overflow-hidden rounded-full bg-[#ebf0ed]" aria-hidden><i className={`bar-grow block h-full rounded-full ${done === required.length ? "bg-[#16815e]" : done >= 2 ? "bg-[#d4a72c]" : "bg-[#c44d63]"}`} style={{ width: `${Math.max(4, (done / required.length) * 100)}%` }} /></span>
      <ul className="m-0 mt-3 flex list-none flex-wrap gap-1.5 p-0">
        {required.map((item) => <li key={item} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-medium ${held(item) ? "bg-[#e3f5ec] text-[#16815e]" : "bg-[#fbe6ea] text-[#c44d63]"}`}>{held(item) ? <BadgeCheck size={12} /> : <ShieldAlert size={12} />}{credentialNames[item]}</li>)}
      </ul>

      {editing !== null && (
        <form onSubmit={submit} className="mt-3 grid gap-2 rounded-xl border border-[#dfe4e1] bg-[#fafbfa] p-3 sm:grid-cols-2">
          <label className="grid gap-1 text-[12px] font-medium text-ink">Type
            <select value={kind} onChange={(event) => setKind(event.target.value as CredentialKind)} className="workspace-field">{(Object.keys(credentialNames) as CredentialKind[]).map((item) => <option key={item} value={item}>{credentialNames[item]}</option>)}</select>
          </label>
          <label className="grid gap-1 text-[12px] font-medium text-ink">{kind === "other" ? "Name" : "Note (optional)"}
            <input name="label" required={kind === "other"} maxLength={120} defaultValue={editing !== "new" ? editing.label : ""} className="workspace-field" />
          </label>
          <label className="grid gap-1 text-[12px] font-medium text-ink">Reference number
            <input name="reference" maxLength={80} defaultValue={editing !== "new" ? editing.reference ?? "" : ""} className="workspace-field" />
          </label>
          <span className="grid grid-cols-2 gap-2">
            <label className="grid gap-1 text-[12px] font-medium text-ink">Issued<input type="date" name="issuedOn" defaultValue={editing !== "new" ? editing.issuedOn ?? "" : ""} className="workspace-field" /></label>
            <label className="grid gap-1 text-[12px] font-medium text-ink">Expires<input type="date" name="expiresOn" defaultValue={editing !== "new" ? editing.expiresOn ?? "" : ""} className="workspace-field" /></label>
          </span>
          {error && <p role="alert" className="m-0 text-[12.5px] text-danger sm:col-span-2">{error}</p>}
          <span className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="secondary-button" onClick={() => setEditing(null)}>Cancel</button><button type="submit" disabled={save.isPending} className="primary-button">{save.isPending ? "Saving…" : "Save"}</button></span>
        </form>
      )}

      {credentials.length > 0 && (
        <ul className="m-0 mt-3 grid list-none gap-1.5 p-0">
          {credentials.map((credential) => {
            const status = state(credential);
            return (
              <li key={credential.id} className="group flex items-center gap-3 rounded-xl bg-[#f8faf9] px-3 py-2.5">
                <span className="min-w-0 flex-1"><strong className="block truncate text-[13px] font-medium text-ink">{nameOf(credential)}</strong><span className="block truncate text-[11.5px] text-muted">{credential.reference ? `${credential.reference} · ` : ""}{credential.expiresOn ? `Expires ${shown(credential.expiresOn)}` : "No expiry date"}</span></span>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${status.tone}`}>{status.label}</span>
                {canEdit && <span className="flex shrink-0 gap-0.5">
                  <button onClick={() => open(credential)} aria-label={`Edit ${nameOf(credential)}`} className="grid size-8 place-items-center rounded-lg border-0 bg-transparent text-muted hover:bg-white hover:text-ink"><Pencil size={14} /></button>
                  <button onClick={() => remove.mutate(credential.id)} disabled={remove.isPending} aria-label={`Remove ${nameOf(credential)}`} className="grid size-8 place-items-center rounded-lg border-0 bg-transparent text-muted hover:bg-white hover:text-danger"><Trash2 size={14} /></button>
                </span>}
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-4 grid gap-2 border-t border-line pt-4 sm:grid-cols-2">
        {([["dateOfBirth", "Date of birth", "For the birthdays widget"], ["nextReviewOn", "Next performance review", "Shows when it is due"]] as const).map(([field, title, hint]) => (
          <label key={field} className="grid gap-1 text-[12px] font-medium text-ink">
            <span className="flex items-center gap-1.5"><CalendarDays size={13} className="text-muted" />{title}</span>
            <input type="date" disabled={!canEdit || dates.isPending} max={field === "dateOfBirth" ? today() : undefined} defaultValue={query.data.dates[field] ?? ""}
              onBlur={(event) => { const value = event.target.value || null; if (value !== (query.data.dates[field] ?? null)) dates.mutate({ [field]: value }); }} className="workspace-field" />
            <span className="text-[11px] font-normal text-muted">{hint}</span>
          </label>
        ))}
      </div>
      {error && editing === null && <p role="alert" className="m-0 mt-2 text-[12.5px] text-danger">{error}</p>}
    </section>
  );
}
