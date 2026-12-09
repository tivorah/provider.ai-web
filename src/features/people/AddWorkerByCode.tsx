import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Link2, ShieldCheck, UserRoundPlus } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Select } from "../../components/Select";
import { ApiError, workerLinksApi, type WorkerLinkPreview } from "../../liveApi";
import type { Worker } from "../../types";
import { Modal } from "../access/live/shared";

const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
const problemText = (cause: unknown, fallback: string) => (cause instanceof ApiError ? (cause.status === 429 ? "Too many tries. Wait a minute and try again." : cause.message) : fallback);
const shapeCode = (value: string) => { const raw = value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10); return [raw.slice(0, 4), raw.slice(4, 8), raw.slice(8)].filter(Boolean).join("-"); };
const NEW = "new";

/**
 * Workforce → Add a worker by code. A worker who already uses VivaWorkbench for another business gives you their link
 * code. Enter it, see who it is, say which record on your list is them (or add them), and confirm. Only then does your
 * business open with their sign-in.
 */
export function AddWorkerByCode({ people, onClose, onAdded }: { people: Array<Worker & { name?: string }>; onClose: () => void; onAdded: (employeeId: string) => void }) {
  const queryClient = useQueryClient();
  const [code, setCode] = useState("");
  const [preview, setPreview] = useState<WorkerLinkPreview | null>(null);
  const [pick, setPick] = useState<string>("");
  const [fault, setFault] = useState("");
  const check = useMutation({
    mutationFn: workerLinksApi.check,
    onSuccess: (found) => { setPreview(found); setPick(found.tiedRecord?.id ?? found.suggestions[0]?.id ?? NEW); },
    onError: (cause) => setFault(problemText(cause, "That code could not be checked. Try again.")),
  });
  const accept = useMutation({
    mutationFn: workerLinksApi.accept,
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
      void queryClient.invalidateQueries({ queryKey: ["app-access-states"] });
      void queryClient.invalidateQueries({ queryKey: ["app-access", result.employeeId] });
      notify(result.joined || result.reactivated ? `${result.name} is linked. Their sign-in now opens your business.` : `${result.name}'s record is now tied to their sign-in.`);
      onAdded(result.employeeId); onClose();
    },
    onError: (cause) => setFault(problemText(cause, "That did not work. Try again.")),
  });

  // Records that are free to tie: not left, and not already signing in as someone. Suggestions first.
  const others = useMemo(() => people.filter((person) => person.status !== "terminated" && !preview?.suggestions.some((item) => item.id === person.id)).sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`)), [people, preview]);

  const submitCode = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setFault("");
    if (code.replace(/-/g, "").length < 10) { setFault("Codes have 10 letters and numbers, like 7KQ4-M9XP-2H."); return; }
    check.mutate(code);
  };
  const confirm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setFault("");
    if (pick === NEW) {
      const form = new FormData(event.currentTarget);
      const jobTitle = form.get("jobTitle")?.toString().trim() ?? "";
      if (jobTitle.length < 2) { setFault("Enter their job title."); return; }
      accept.mutate({ code, newWorker: { jobTitle, employmentType: form.get("employmentType")?.toString() || "Casual", status: form.get("status") === "active" ? "active" : "onboarding" } });
    } else accept.mutate({ code, employeeId: pick });
  };

  if (!preview) return (
    <Modal title="Add a worker by code" icon={KeyRound} busy={check.isPending} onClose={onClose} onSubmit={submitCode}
      description="For someone who already uses VivaWorkbench with another business. They make a link code in their Settings and give it to you."
      footer={<><button type="button" className="secondary-button max-sm:min-h-11" onClick={onClose} disabled={check.isPending}>Cancel</button><button type="submit" className="primary-button max-sm:min-h-11" disabled={check.isPending}>{check.isPending ? "Checking…" : "Check code"}</button></>}>
      <div className="grid gap-3">
        <label className="grid gap-1.5 text-[13px] font-semibold text-ink">Their link code
          <input value={code} onChange={(event) => { setCode(shapeCode(event.target.value)); setFault(""); }} autoFocus placeholder="XXXX-XXXX-XX" autoComplete="off" spellCheck={false} className="workspace-field font-mono tracking-[.1em] uppercase" />
        </label>
        <p className="m-0 flex gap-2 rounded-xl bg-canvas p-3 text-[12.5px] leading-5 text-copy"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-ink" /><span>Nothing changes yet. You'll see who the code belongs to and confirm before they're added. They only ever see your business's shifts and records for themselves.</span></p>
        {fault && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] font-medium text-danger">{fault}</p>}
      </div>
    </Modal>
  );

  const name = `${preview.firstName} ${preview.lastName}`;
  const blocked = preview.atLimit;
  const options = [
    ...(preview.tiedRecord ? [{ value: preview.tiedRecord.id, label: preview.tiedRecord.name, detail: "Already tied to their sign-in" }] : [
      ...preview.suggestions.map((item) => ({ value: item.id, label: item.name, detail: `${item.reason === "email" ? "Same email" : "Same name"} · ${item.jobTitle}${item.status === "terminated" ? " · marked as left" : ""}` })),
      { value: NEW, label: `Add ${preview.firstName} as a new worker`, detail: "A new record on your Workforce list" },
      ...others.map((person) => ({ value: person.id, label: `${person.firstName} ${person.lastName}`, detail: `${person.jobTitle} · ${person.email}` })),
    ]),
  ];
  return (
    <Modal title={`Add ${name}?`} icon={Link2} busy={accept.isPending} onClose={onClose} onSubmit={confirm}
      footer={<><button type="button" className="secondary-button max-sm:min-h-11" onClick={() => { setPreview(null); setFault(""); }} disabled={accept.isPending}>Back</button><button type="submit" className="primary-button max-sm:min-h-11" disabled={accept.isPending || blocked}><UserRoundPlus className="size-4" />{accept.isPending ? "Adding…" : preview.membership === "active" ? "Tie to their sign-in" : `Add ${preview.firstName}`}</button></>}>
      <div className="grid gap-4">
        <div className="flex items-center gap-3 rounded-xl border border-line p-3.5">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-pine-900 text-[13px] font-semibold text-white">{`${preview.firstName[0] ?? ""}${preview.lastName[0] ?? ""}`.toUpperCase()}</span>
          <div className="min-w-0 leading-5"><strong className="block truncate text-[15px] font-semibold text-ink">{name}</strong><span className="block truncate text-[12.5px] text-muted">Signs in as {preview.email}</span></div>
        </div>
        {preview.membership === "active" && <p className="m-0 rounded-lg bg-canvas px-3 py-2 text-[12.5px] text-muted">{preview.firstName} already signs in to your business. Confirming ties their record to that sign-in.</p>}
        {preview.membership === "suspended" && <p className="m-0 rounded-lg bg-canvas px-3 py-2 text-[12.5px] text-muted">{preview.firstName}'s access to your business is switched off. Confirming switches it back on.</p>}
        {blocked && <p role="alert" className="m-0 rounded-lg border border-[#e7cf8a] bg-[#fbf3d9] p-3 text-[13px] text-[#6d5410]">{preview.firstName} already works shifts for the most businesses one sign-in can hold. They need to leave one first.</p>}
        <div className="grid gap-1.5 text-[13px] font-semibold text-ink">
          <span>Who are they on your Workforce list?</span>
          <Select name="record" value={pick} onChange={setPick} ariaLabel="Their Workforce record" options={options} searchable={options.length > 8} searchPlaceholder="Search your Workforce list…" />
          <span className="text-[12px] font-normal text-muted">{preview.tiedRecord ? "Their sign-in is already tied to this record." : preview.suggestions.length ? "We found a likely match. Check it's the same person." : "Nobody on your list matches their name or email. Add them as new, or pick their record."}</span>
        </div>
        {pick === NEW && (
          <div className="grid gap-3 rounded-xl border border-line p-3.5">
            <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">Job title<input className="workspace-field" name="jobTitle" required maxLength={120} defaultValue="Disability Support Worker" /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5 text-[12.5px] font-semibold text-ink">Employment type<Select name="employmentType" defaultValue="Casual" ariaLabel="Employment type" options={["Full-time", "Permanent part-time", "Casual", "Contractor"].map((type) => ({ value: type, label: type }))} /></div>
              <div className="grid gap-1.5 text-[12.5px] font-semibold text-ink">Status<Select name="status" defaultValue="onboarding" ariaLabel="Status" options={[{ value: "onboarding", label: "Onboarding", detail: "Not yet available to roster" }, { value: "active", label: "Active", detail: "Can be assigned to shifts now" }]} /></div>
            </div>
          </div>
        )}
        <p className="m-0 text-[12.5px] leading-5 text-muted">They join as a support worker. They'll see only their own shifts, notes and pay here, and you can switch their access off at any time from their profile.</p>
        {fault && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] font-medium text-danger">{fault}</p>}
      </div>
    </Modal>
  );
}
