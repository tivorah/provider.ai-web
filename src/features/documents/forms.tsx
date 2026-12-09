/** The dialogs on Policies: add or change a document, upload a version, publish it, and record a review. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck2, FilePlus2, FileUp, Search, Send } from "lucide-react";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { Select } from "../../components/Select";
import { documentsApi, type ControlledDocument, type DocumentArea, type DocumentAudience, type DocumentInput, type DocumentKind } from "../../liveApi";
import type { Role } from "../../types";
import { fieldLabel, Modal, notify } from "../access/live/shared";
import { addMonths, areaLabels, fileSize, kindLabels, problem, roleLabels, roleOrder, showDay, todayHere } from "./model";

const reviewChoices = [6, 12, 24, 36];
const ackChoices = [7, 14, 30];
const audienceChoices: Array<{ value: DocumentAudience; label: string; detail: string }> = [
  { value: "everyone", label: "Everyone", detail: "Every person with a sign-in" },
  { value: "roles", label: "Some roles", detail: "For example support workers" },
  { value: "people", label: "Chosen people", detail: "Name each person" },
  { value: "nobody", label: "Nobody", detail: "Kept for reference only" },
];
const refresh = (client: ReturnType<typeof useQueryClient>) => client.invalidateQueries({ queryKey: ["documents"] });
const Fault = ({ text }: { text: string }) => (text ? <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] font-medium text-danger">{text}</p> : null);

function Pills<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: Array<{ value: T; label: string }>; onChange: (value: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <button key={String(option.value)} type="button" role="radio" aria-checked={value === option.value} onClick={() => onChange(option.value)}
          className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${value === option.value ? "border-ink bg-ink text-[#fff]" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>{option.label}</button>
      ))}
    </div>
  );
}

/** Add a document to the register, or change its details. A new document starts as a draft with no file. */
export function DocumentFormModal({ document, onClose, onSaved }: { document?: ControlledDocument; onClose: () => void; onSaved?: (id: string) => void }) {
  const client = useQueryClient();
  const options = useQuery({ queryKey: ["documents", "options"], queryFn: documentsApi.options, staleTime: 60_000 });
  const [title, setTitle] = useState(document?.title ?? "");
  const [reference, setReference] = useState(document?.reference ?? "");
  const [kind, setKind] = useState<DocumentKind>(document?.kind ?? "policy");
  const [area, setArea] = useState<DocumentArea>(document?.area ?? "governance");
  const [summary, setSummary] = useState(document?.summary ?? "");
  const [ownerId, setOwnerId] = useState(document?.ownerId ?? "");
  const [reviewMonths, setReviewMonths] = useState(document?.reviewMonths ?? 12);
  const [audience, setAudience] = useState<DocumentAudience>(document?.audience ?? "everyone");
  const [roles, setRoles] = useState<Role[]>(document?.audienceRoles ?? ["support_worker"]);
  const [people, setPeople] = useState<string[]>(document?.audienceUserIds ?? []);
  const [find, setFind] = useState("");
  const [ackDays, setAckDays] = useState(document?.acknowledgeWithinDays ?? 14);
  const [nextReviewOn, setNextReviewOn] = useState(document?.nextReviewOn ?? "");
  const [fault, setFault] = useState("");
  const save = useMutation({
    mutationFn: (input: DocumentInput) => (document ? documentsApi.update(document.id, input) : documentsApi.create(input)),
    onSuccess: (saved) => { void refresh(client); notify(document ? "Details saved." : `${saved.reference} added. Upload the file next.`); onSaved?.(saved.id); onClose(); },
    onError: (cause) => setFault(problem(cause, "The document could not be saved. Try again.")),
  });
  const everyone = options.data?.people ?? [];
  const shown = useMemo(() => everyone.filter((person) => !find.trim() || person.name.toLowerCase().includes(find.trim().toLowerCase())), [everyone, find]);
  const suggestion = useMemo(() => {
    const prefix = { policy: "POL", procedure: "PRO", form: "FRM", guide: "GDE", plan: "PLN", other: "DOC" }[kind];
    const numbers = (options.data?.references ?? []).map((value) => new RegExp(`^${prefix}-(\\d+)$`, "i").exec(value)?.[1]).filter(Boolean).map(Number);
    return `${prefix}-${String((numbers.length ? Math.max(...numbers) : 0) + 1).padStart(3, "0")}`;
  }, [kind, options.data]);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setFault("");
    if (title.trim().length < 2) { setFault("Give the document a title."); return; }
    if (audience === "roles" && !roles.length) { setFault("Choose at least one role that needs to read it."); return; }
    if (audience === "people" && !people.length) { setFault("Choose at least one person who needs to read it."); return; }
    save.mutate({ title: title.trim(), reference: reference.trim() || (document ? undefined : ""), kind, area, summary: summary.trim() || null, ownerId: ownerId || null, reviewMonths, audience,
      audienceRoles: audience === "roles" ? roles : [], audienceUserIds: audience === "people" ? people : [], acknowledgeWithinDays: ackDays, ...(document && nextReviewOn !== (document.nextReviewOn ?? "") ? { nextReviewOn: nextReviewOn || null } : {}) });
  };
  const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((value) => value !== item) : [...list, item]);
  return (
    <Modal title={document ? `Change ${document.reference}` : "Add a policy or procedure"} icon={FilePlus2} busy={save.isPending} onClose={onClose} onSubmit={submit} width="max-w-[680px]"
      description={document ? "The file itself is changed by uploading a new version." : "Describe it first. Then upload the file and publish it when it is ready for people to read."}
      footer={<><button type="button" className="secondary-button" onClick={onClose} disabled={save.isPending}>Cancel</button><button type="submit" className="primary-button" disabled={save.isPending}>{save.isPending ? "Saving…" : document ? "Save details" : "Add document"}</button></>}>
      <div className="grid grid-cols-[minmax(0,1fr)_150px] gap-3 max-sm:grid-cols-1">
        <label className={fieldLabel}>Title<input className="workspace-field" maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Incident management policy" autoFocus /></label>
        <label className={fieldLabel}>Reference<input className="workspace-field" maxLength={30} value={reference} onChange={(event) => setReference(event.target.value)} placeholder={document ? undefined : suggestion} /></label>
      </div>
      <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
        <label className={fieldLabel}>Kind<Select ariaLabel="Kind" value={kind} onChange={(value) => setKind(value as DocumentKind)} options={(Object.keys(kindLabels) as DocumentKind[]).map((value) => ({ value, label: kindLabels[value] }))} /></label>
        <label className={fieldLabel}>Practice Standards area<Select ariaLabel="Area" value={area} onChange={(value) => setArea(value as DocumentArea)} options={(Object.keys(areaLabels) as DocumentArea[]).map((value) => ({ value, label: areaLabels[value] }))} /></label>
      </div>
      <label className={fieldLabel}><span>What it covers <span className="font-normal text-muted">(optional)</span></span><textarea className="workspace-field min-h-[72px] py-2" maxLength={1000} value={summary} onChange={(event) => setSummary(event.target.value)} placeholder="One or two sentences, shown to staff in the library" /></label>
      <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
        <label className={fieldLabel}>Owner<Select ariaLabel="Owner" searchable placeholder={options.isLoading ? "Loading…" : "Who keeps it up to date"} value={ownerId} onChange={setOwnerId}
          options={[{ value: "", label: "No owner yet" }, ...everyone.filter((person) => person.role !== "support_worker").map((person) => ({ value: person.userId, label: person.name, detail: roleLabels[person.role].replace(/s$/, "") }))]} /></label>
        <div className={fieldLabel}>Review every<Pills label="Review every" value={reviewMonths} onChange={setReviewMonths} options={reviewChoices.map((months) => ({ value: months, label: months % 12 === 0 ? `${months / 12} ${months === 12 ? "year" : "years"}` : `${months} months` }))} /></div>
      </div>
      {document && document.status !== "draft" && (
        <label className={`${fieldLabel} max-w-[240px]`}>Next review<input type="date" className="workspace-field" value={nextReviewOn} min="2000-01-01" max="2100-12-31" onChange={(event) => setNextReviewOn(event.target.value)} /></label>
      )}
      <div className="grid gap-2 rounded-xl border border-line bg-[#fbfcfb] p-3.5">
        <span className="text-[12.5px] font-semibold text-ink">Who must read and acknowledge it</span>
        <div role="radiogroup" aria-label="Who must read it" className="grid grid-cols-4 gap-1.5 max-sm:grid-cols-2">
          {audienceChoices.map((choice) => (
            <button key={choice.value} type="button" role="radio" aria-checked={audience === choice.value} onClick={() => setAudience(choice.value)}
              className={`grid gap-0.5 rounded-lg border p-2.5 text-left transition-colors ${audience === choice.value ? "border-ink bg-white shadow-sm" : "border-line bg-white/60 hover:border-[#c3ccc7]"}`}>
              <strong className="text-[12.5px] font-semibold text-ink">{choice.label}</strong><span className="text-[11.5px] leading-4 text-muted">{choice.detail}</span>
            </button>
          ))}
        </div>
        {audience === "roles" && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {roleOrder.map((role) => (
              <label key={role} className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-[12.5px] font-medium ${roles.includes(role) ? "border-ink bg-white text-ink" : "border-line bg-white/60 text-copy"}`}>
                <input type="checkbox" className="size-3.5 accent-brand-600" checked={roles.includes(role)} onChange={() => setRoles((list) => toggle(list, role))} />{roleLabels[role]}
              </label>
            ))}
          </div>
        )}
        {audience === "people" && (
          <div className="grid gap-2 pt-1">
            <label className="flex h-9 items-center gap-2 rounded-lg border border-[#d5dcd8] bg-white px-2.5"><Search className="size-4 text-[#9a9d94]" /><input className="min-w-0 flex-1 border-0 bg-transparent text-[13px] outline-0" value={find} onChange={(event) => setFind(event.target.value)} placeholder="Find a person…" aria-label="Find a person" /></label>
            <ul className="m-0 grid max-h-48 list-none gap-0.5 overflow-y-auto rounded-lg border border-line bg-white p-1.5">
              {shown.map((person) => (
                <li key={person.userId}><label className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-[13px] hover:bg-[#f6f8f7]"><input type="checkbox" className="size-3.5 accent-brand-600" checked={people.includes(person.userId)} onChange={() => setPeople((list) => toggle(list, person.userId))} /><span className="min-w-0 flex-1 truncate text-ink">{person.name}</span><span className="text-[11.5px] text-muted">{roleLabels[person.role].replace(/s$/, "")}</span></label></li>
              ))}
              {!shown.length && <li className="px-2 py-3 text-center text-[12.5px] text-muted">{options.isLoading ? "Loading people…" : "Nobody matches that."}</li>}
            </ul>
            <span className="text-[12px] text-muted">{people.length} chosen</span>
          </div>
        )}
        {audience !== "nobody" && <div className="grid gap-1.5 pt-1"><span className="text-[12.5px] font-semibold text-ink">Time to read each new version</span><Pills label="Time to read" value={ackDays} onChange={setAckDays} options={ackChoices.map((days) => ({ value: days, label: `${days} days` }))} /></div>}
      </div>
      <Fault text={fault} />
    </Modal>
  );
}

/** A new version as a draft. It is not shown to staff until it is published. */
export function UploadVersionModal({ document, onClose }: { document: ControlledDocument; onClose: () => void }) {
  const client = useQueryClient();
  const picker = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [changeSummary, setChangeSummary] = useState("");
  const first = !document.current;
  const [needsAck, setNeedsAck] = useState(true);
  const [progress, setProgress] = useState<number>();
  const [fault, setFault] = useState("");
  const upload = useMutation({
    mutationFn: () => documentsApi.uploadVersion(document.id, file!, { changeSummary: changeSummary.trim() || undefined, needsAcknowledgement: first || needsAck }, setProgress),
    onSuccess: () => { void refresh(client); notify("Draft uploaded. Publish it when it is ready."); onClose(); },
    onError: (cause) => { setProgress(undefined); setFault(problem(cause, "The file could not be uploaded. Try again.")); },
  });
  const busy = upload.isPending;
  return (
    <Modal title={first ? `Upload ${document.reference}` : `New version of ${document.reference}`} icon={FileUp} busy={busy} onClose={onClose} onSubmit={() => { setFault(""); if (!file) { setFault("Choose the file to upload."); return; } upload.mutate(); }}
      description={document.draft ? `This replaces the draft waiting to be published (${document.draft.fileName}).` : first ? "Upload the document as people should read it: a PDF is best." : `Version ${document.current!.versionNo} stays in use until you publish this one.`}
      footer={<><button type="button" className="secondary-button" onClick={onClose} disabled={busy}>Cancel</button><button type="submit" className="primary-button" disabled={busy}>{progress !== undefined ? `Uploading ${Math.round(progress * 100)}%` : "Upload draft"}</button></>}>
      <input ref={picker} type="file" hidden accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.txt" onChange={(event) => setFile(event.target.files?.[0])} />
      <button type="button" onClick={() => picker.current?.click()} className="grid w-full cursor-pointer justify-items-center gap-1.5 rounded-xl border border-dashed border-[#cfd6d2] bg-[#fbfcfb] p-5 text-center hover:border-[#aab5af]">
        <FileUp className="size-6 text-ink" />
        <strong className="text-[13.5px] font-semibold text-ink">{file ? file.name : "Choose a file"}</strong>
        <span className="text-[12px] text-muted">{file ? fileSize(file.size) : "PDF, Word, picture or text, up to 10 MB"}</span>
      </button>
      {!first && <label className={fieldLabel}><span>What changed <span className="font-normal text-muted">(shown in the version history)</span></span><input className="workspace-field" maxLength={500} value={changeSummary} onChange={(event) => setChangeSummary(event.target.value)} placeholder="e.g. Updated reporting timeframes for the NDIS Commission" /></label>}
      {!first && (
        <label className="flex items-start gap-2.5 rounded-lg border border-line p-3 text-[13px]">
          <input type="checkbox" className="mt-0.5 size-4 accent-brand-600" checked={needsAck} onChange={(event) => setNeedsAck(event.target.checked)} />
          <span><strong className="block font-semibold text-ink">Everyone must read this version again</strong><span className="text-[12.5px] leading-5 text-muted">Untick for a small correction, such as a typo or a new phone number. Earlier acknowledgements then still count.</span></span>
        </label>
      )}
      <Fault text={fault} />
    </Modal>
  );
}

/** The draft becomes the version in use. Counts as a review, so the next review date is set from today. */
export function PublishModal({ document, emailReady, onClose }: { document: ControlledDocument; emailReady: boolean; onClose: () => void }) {
  const client = useQueryClient();
  const draft = document.draft!;
  const [nextReviewOn, setNextReviewOn] = useState(addMonths(todayHere(), document.reviewMonths));
  const [emailThem, setEmailThem] = useState(true);
  const [fault, setFault] = useState("");
  const asks = draft.needsAcknowledgement && document.audience !== "nobody";
  const publish = useMutation({
    mutationFn: () => documentsApi.publish(document.id, { nextReviewOn, notify: asks && emailReady && emailThem }),
    onSuccess: (result) => { void refresh(client); notify(`Version ${draft.versionNo} published.${result.meta.emailed ? ` Emailed ${result.meta.emailed} ${result.meta.emailed === 1 ? "person" : "people"}.` : ""}`); onClose(); },
    onError: (cause) => setFault(problem(cause, "It could not be published. Try again.")),
  });
  return (
    <Modal title={`Publish version ${draft.versionNo}`} icon={Send} busy={publish.isPending} onClose={onClose} onSubmit={() => { setFault(""); publish.mutate(); }}
      description={<>{document.reference} {document.title}: {draft.fileName}</>}
      footer={<><button type="button" className="secondary-button" onClick={onClose} disabled={publish.isPending}>Cancel</button><button type="submit" className="primary-button" disabled={publish.isPending}>{publish.isPending ? "Publishing…" : "Publish"}</button></>}>
      <p className="m-0 text-[13px] leading-6 text-copy">
        {document.current ? `Version ${document.current.versionNo} is kept in the history. ` : ""}
        {asks ? `Everyone it is for is asked to read it within ${document.acknowledgeWithinDays} days.` : document.audience === "nobody" ? "Nobody is asked to read it: it is kept for reference." : "Nobody is asked to read it again: earlier acknowledgements still count."}
      </p>
      <label className={`${fieldLabel} max-w-[240px]`}>Next review<input type="date" className="workspace-field" required value={nextReviewOn} min={todayHere()} max="2100-12-31" onChange={(event) => setNextReviewOn(event.target.value)} /></label>
      {asks && (emailReady
        ? <label className="flex items-center gap-2.5 text-[13px] font-medium text-ink"><input type="checkbox" className="size-4 accent-brand-600" checked={emailThem} onChange={(event) => setEmailThem(event.target.checked)} />Email everyone who needs to read it</label>
        : <p className="m-0 text-[12.5px] text-muted">Email is not set up, so people will see it in their notifications instead.</p>)}
      <Fault text={fault} />
    </Modal>
  );
}

/** Read through and still right: no new version, the next review is set. */
export function ReviewedModal({ document, onClose }: { document: ControlledDocument; onClose: () => void }) {
  const client = useQueryClient();
  const [nextReviewOn, setNextReviewOn] = useState(addMonths(todayHere(), document.reviewMonths));
  const [fault, setFault] = useState("");
  const save = useMutation({
    mutationFn: () => documentsApi.reviewed(document.id, nextReviewOn),
    onSuccess: () => { void refresh(client); notify(`${document.reference} marked as reviewed. Next review ${showDay(nextReviewOn)}.`); onClose(); },
    onError: (cause) => setFault(problem(cause, "The review could not be recorded. Try again.")),
  });
  return (
    <Modal title={`Mark ${document.reference} as reviewed`} icon={CalendarCheck2} busy={save.isPending} onClose={onClose} onSubmit={() => { setFault(""); save.mutate(); }}
      description="Use this when you have read it through and it is still right. If it needs changes, upload a new version instead."
      footer={<><button type="button" className="secondary-button" onClick={onClose} disabled={save.isPending}>Cancel</button><button type="submit" className="primary-button" disabled={save.isPending}>{save.isPending ? "Saving…" : "Mark as reviewed"}</button></>}>
      <label className={`${fieldLabel} max-w-[240px]`}>Next review<input type="date" className="workspace-field" required value={nextReviewOn} min={todayHere()} max="2100-12-31" onChange={(event) => setNextReviewOn(event.target.value)} /></label>
      <Fault text={fault} />
    </Modal>
  );
}
