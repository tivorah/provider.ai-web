import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ClipboardCheck, Copy, FileText, Flag, Link2, MessageSquarePlus, NotebookPen, Send, ShieldAlert, ShieldCheck, Siren, UserRound, X, type LucideIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Select } from "../../components/Select";
import { Skeleton } from "../../components/Skeleton";
import { ApiError, incidentsApi, type Incident, type IncidentChange, type IncidentStatus, type ReportableDecision, type ReportableKind } from "../../liveApi";
import { fieldLabel } from "../access/live/shared";
import { categories, categoryLabel, commissionColour, commissionState, dayTime, reportableKinds, reportableLabel, severities, severityOf, statuses, statusOrder, timeOnly, toLocalInput } from "./model";

const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
const problem = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);
const updateIcon: Record<string, LucideIcon> = { submitted: Siren, comment: MessageSquarePlus, status: Flag, reportable: ShieldAlert, commission: ShieldCheck, review: ClipboardCheck, note_linked: Link2 };
const yes = (value: boolean) => (value ? "Yes" : "No");

function Block({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return <section className="grid gap-2.5"><div className="flex items-center justify-between gap-2"><h3 className="m-0 text-[12px]! font-semibold! uppercase tracking-[.06em] text-muted">{title}</h3>{action}</div>{children}</section>;
}
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div className="min-w-0"><dt className="text-[11.5px] font-medium text-muted">{label}</dt><dd className="m-0 mt-0.5 text-[13.5px] font-medium leading-5 text-ink">{children}</dd></div>;
}
const prose = "m-0 whitespace-pre-wrap text-[13.5px] leading-6 text-copy";

/** The review tools: status steps, the reportable decision, the Commission, and what was found and will change. */
function Review({ incident, onSaved }: { incident: Incident; onSaved: (next: Incident) => void }) {
  const [reportableKind, setReportableKind] = useState<ReportableKind | "">(incident.reportableKind ?? "");
  const [reportable, setReportable] = useState<ReportableDecision>(incident.reportable);
  const [notifiedAt, setNotifiedAt] = useState(incident.commissionNotifiedAt ? toLocalInput(new Date(incident.commissionNotifiedAt)) : "");
  const [reference, setReference] = useState(incident.commissionReference ?? "");
  const [investigation, setInvestigation] = useState(incident.investigation ?? "");
  const [correctiveActions, setCorrectiveActions] = useState(incident.correctiveActions ?? "");
  const [outcome, setOutcome] = useState(incident.outcome ?? "");
  const [category, setCategory] = useState(incident.category);
  const [policeTold, setPoliceTold] = useState(incident.policeNotified);
  const [policeReference, setPoliceReference] = useState(incident.policeReference ?? "");
  const [severity, setSeverity] = useState(incident.severity);
  const [refusal, setRefusal] = useState("");
  // When the report changes elsewhere (another reviewer, a refetch), start from what is saved.
  useEffect(() => {
    setReportableKind(incident.reportableKind ?? ""); setReportable(incident.reportable); setNotifiedAt(incident.commissionNotifiedAt ? toLocalInput(new Date(incident.commissionNotifiedAt)) : "");
    setReference(incident.commissionReference ?? ""); setInvestigation(incident.investigation ?? ""); setCorrectiveActions(incident.correctiveActions ?? ""); setOutcome(incident.outcome ?? "");
    setCategory(incident.category); setSeverity(incident.severity); setPoliceTold(incident.policeNotified); setPoliceReference(incident.policeReference ?? "");
  }, [incident.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Only what changed is sent, so each change is written on the timeline once. */
  const changes = (): IncidentChange => {
    const change: IncidentChange = {};
    const text = (value: string, saved?: string) => (value.trim() === (saved ?? "") ? undefined : value.trim() || null);
    if (category !== incident.category) change.category = category;
    if (severity !== incident.severity) change.severity = severity;
    if ((reportableKind || null) !== (incident.reportableKind ?? null)) change.reportableKind = reportableKind || null;
    if (reportable !== incident.reportable) change.reportable = reportable;
    const notified = notifiedAt ? new Date(notifiedAt).toISOString() : null;
    if ((notified ? new Date(notified).getTime() : null) !== (incident.commissionNotifiedAt ? new Date(incident.commissionNotifiedAt).getTime() : null)) change.commissionNotifiedAt = notified;
    const ref = text(reference, incident.commissionReference); if (ref !== undefined) change.commissionReference = ref;
    const found = text(investigation, incident.investigation); if (found !== undefined) change.investigation = found;
    const fix = text(correctiveActions, incident.correctiveActions); if (fix !== undefined) change.correctiveActions = fix;
    const end = text(outcome, incident.outcome); if (end !== undefined) change.outcome = end;
    if (policeTold !== incident.policeNotified) change.policeNotified = policeTold;
    const police = policeTold ? text(policeReference.toUpperCase(), incident.policeReference) : undefined; if (police !== undefined) change.policeReference = police;
    return change;
  };
  const pending = Object.keys(changes()).length > 0;
  const save = useMutation({
    mutationFn: (change: IncidentChange) => incidentsApi.change(incident.id, change),
    onMutate: () => setRefusal(""),
    onSuccess: (next, change) => { onSaved(next); notify(change.status === "closed" ? `${next.number} closed.` : change.status ? `${next.number}: ${statuses[next.status].label.toLowerCase()}.` : `${next.number} saved.`); },
    onError: (cause) => setRefusal(problem(cause, "That could not be saved. Try again.")),
  });
  const move = (status: IncidentStatus) => save.mutate({ ...changes(), status });
  const step = statuses[incident.status].step;
  const commission = commissionState({ ...incident, reportableKind: reportableKind || undefined, reportable });

  return (
    <div className="grid gap-5 rounded-2xl border border-[#dfe4e1] bg-[#fafbfa] p-4">
      <div className="flex items-center gap-2"><ClipboardCheck className="size-4 text-ink" /><strong className="text-[14px] font-semibold text-ink">Review</strong><span className="text-[12px] text-muted">{incident.reviewerName ? `Picked up by ${incident.reviewerName}` : "Not picked up yet"}</span></div>
      <div className="incident-steps" role="group" aria-label="Where the report is up to">
        {statusOrder.map((status) => (
          <button key={status} type="button" className="incident-step disabled:cursor-default" data-reached={statuses[status].step <= step} style={{ ["--step-colour" as string]: statuses[incident.status].colour }} disabled={save.isPending || status === incident.status || status === "submitted"} onClick={() => move(status)} aria-current={status === incident.status ? "step" : undefined}>
            <span className="text-[12px] font-semibold" style={{ color: statuses[status].step <= step ? statuses[status].colour : "#8a948f" }}>{statuses[status].label}</span>
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className={fieldLabel}>Kind of incident<Select ariaLabel="Kind of incident" value={category} onChange={(value) => setCategory(value as typeof category)} options={categories.map((item) => ({ value: item.value, label: item.label }))} /></div>
        <div className={fieldLabel}>How serious<Select ariaLabel="How serious" value={severity} onChange={(value) => setSeverity(value as typeof severity)} options={severities.map((item) => ({ value: item.value, label: item.label, detail: item.hint }))} /></div>
      </div>

      <div className="grid gap-3 rounded-xl border border-line bg-white p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-[13.5px] font-semibold text-ink">NDIS Commission</strong>
          {commission && <span className={`text-[12px] font-semibold ${commission.tone === "urgent" || commission.tone === "overdue" ? "pulse-text" : ""}`} style={{ color: commissionColour[commission.tone] }}>{commission.tone === "done" ? "Told" : commission.text}{incident.commissionDueAt && commission.tone !== "done" ? ` · by ${dayTime.format(new Date(incident.commissionDueAt))}` : ""}</span>}</div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className={fieldLabel}>Reportable incident type<Select ariaLabel="Reportable incident type" value={reportableKind} onChange={(value) => { setReportableKind(value as ReportableKind | ""); if (!value) setReportable("no"); }} options={[{ value: "", label: "None of these" }, ...reportableKinds.map((item) => ({ value: item.value, label: item.label, detail: item.hint }))]} /></div>
          <div className={fieldLabel}>Is it reportable?
            <div role="radiogroup" aria-label="Is it reportable?" className="grid grid-cols-3 gap-1 rounded-lg bg-canvas p-1">
              {([["not_assessed", "Not decided"], ["yes", "Yes"], ["no", "No"]] as const).map(([value, label]) => (
                <button key={value} type="button" role="radio" aria-checked={reportable === value} disabled={value === "yes" && !reportableKind} onClick={() => setReportable(value)}
                  className={`min-h-8 rounded-md border-0 text-[12.5px] font-semibold transition-colors disabled:opacity-40 ${reportable === value ? "bg-white text-ink shadow-sm" : "bg-transparent text-muted hover:text-ink"}`}>{label}</button>
              ))}
            </div>
          </div>
        </div>
        {reportable === "yes" && (
          <div className="pop-in grid gap-3 sm:grid-cols-2">
            <label className={fieldLabel}>When the Commission was told<input type="datetime-local" className="workspace-field" value={notifiedAt} max={toLocalInput(new Date())} onChange={(event) => setNotifiedAt(event.target.value)} /></label>
            <label className={fieldLabel}><span>Commission reference <span className="font-normal text-muted">(optional)</span></span><input className="workspace-field" value={reference} maxLength={60} onChange={(event) => setReference(event.target.value)} placeholder="From the Commission's portal" /></label>
          </div>
        )}
        <p className="m-0 text-[12px] leading-5 text-muted">Most reportable incidents must be notified within 24 hours of you knowing; an unauthorised restrictive practice where nobody was hurt, within 5 business days. Check the NDIS Commission's current guidance if unsure.</p>
      </div>

      <div className="grid gap-3 rounded-xl border border-line bg-white p-3.5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-end">
        <label className="flex min-h-10 cursor-pointer items-center gap-2.5 text-[13px] font-semibold text-ink"><input type="checkbox" className="size-4 accent-[var(--color-brand-600)]" checked={policeTold} onChange={(event) => setPoliceTold(event.target.checked)} />The police were told</label>
        {policeTold && <label className={fieldLabel}>Police event or reference number<input className="workspace-field font-mono uppercase placeholder:font-sans placeholder:normal-case" value={policeReference} maxLength={60} onChange={(event) => setPoliceReference(event.target.value)} placeholder="e.g. E 123 456 789" /></label>}
      </div>

      <label className={fieldLabel}>What was found<textarea className="workspace-field min-h-20 py-2.5 leading-6" value={investigation} maxLength={5000} onChange={(event) => setInvestigation(event.target.value)} placeholder="What you learned looking into it: causes, who you spoke with" /></label>
      <label className={fieldLabel}>What will change<textarea className="workspace-field min-h-20 py-2.5 leading-6" value={correctiveActions} maxLength={5000} onChange={(event) => setCorrectiveActions(event.target.value)} placeholder="Actions to stop it happening again, who does them and by when" /></label>
      <label className={fieldLabel}><span>Outcome <span className="font-normal text-muted">(needed to close)</span></span><textarea className="workspace-field min-h-16 py-2.5 leading-6" value={outcome} maxLength={5000} onChange={(event) => setOutcome(event.target.value)} placeholder="How it ended for the person, and what was done" /></label>

      {refusal && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] font-medium text-danger">{refusal}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        {incident.status !== "closed" && <button type="button" className="secondary-button" disabled={save.isPending} onClick={() => move("closed")}><Check className="size-4" />Save and close</button>}
        <button type="button" className="primary-button" disabled={save.isPending || !pending} onClick={() => save.mutate(changes())}>{save.isPending ? "Saving…" : pending ? "Save review" : "Saved"}</button>
      </div>
    </div>
  );
}

/** One incident report: everything reported, the review (for reviewers), and its timeline. */
export function IncidentDrawer({ id, manage, onClose }: { id: string; manage: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const incident = useQuery({ queryKey: ["incidents", "one", id], queryFn: () => incidentsApi.get(id), retry: false });
  const [update, setUpdate] = useState("");
  const [copied, setCopied] = useState(false);
  const saved = (next: Incident) => { queryClient.setQueryData(["incidents", "one", id], next); void queryClient.invalidateQueries({ queryKey: ["incidents", "list"] }); void queryClient.invalidateQueries({ queryKey: ["notifications"] }); };
  const add = useMutation({ mutationFn: () => incidentsApi.addUpdate(id, update.trim()), onSuccess: (next) => { saved(next); setUpdate(""); notify("Added to the report."); } });
  useEffect(() => { const escape = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); }; window.addEventListener("keydown", escape); return () => window.removeEventListener("keydown", escape); }, [onClose]);
  const data = incident.data;
  const copy = async () => { if (!data) return; try { await navigator.clipboard.writeText(data.number); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { /* copying is a convenience */ } };
  const severity = data ? severityOf(data.severity) : undefined;
  // On a closed report the Commission line stays only as the record that it was told.
  const state = data ? commissionState(data) : undefined;
  const commission = state && (data!.status !== "closed" || state.tone === "done") ? state : undefined;

  return (
    <div className="app-backdrop fixed inset-0 z-[110] flex justify-end" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside role="dialog" aria-modal="true" aria-label={data ? `Incident ${data.number}` : "Incident report"} className="drawer-in flex h-full w-full max-w-[680px] flex-col bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-line p-5 sm:p-6">
          {data ? (
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={copy} title="Copy the number" className="inline-flex items-center gap-1.5 rounded-md border-0 bg-[#f4f6f5] px-2 py-0.5 font-mono text-[13px] font-bold text-ink transition-colors hover:bg-[#eceeed]">{data.number}{copied ? <Check className="size-3.5" /> : <Copy className="size-3.5 opacity-60" />}</button>
                <span className="text-[12.5px] font-semibold" style={{ color: statuses[data.status].colour }}>{statuses[data.status].label}</span>
                <span className="text-[12.5px] font-bold" style={{ color: severity!.colour }}>{severity!.label}</span>
              </div>
              <h2 className="m-0 mt-2 text-[20px]! font-semibold! leading-7">{data.summary}</h2>
              <p className="m-0 mt-0.5 text-[13px] text-muted">{categoryLabel[data.category]} · reported by {data.reporterName}, {dayTime.format(new Date(data.createdAt))}</p>
            </div>
          ) : <div className="grid flex-1 gap-2"><Skeleton className="h-5 w-32" /><Skeleton className="h-7 w-3/4" /><Skeleton className="h-4 w-1/2" /></div>}
          <button type="button" className="icon-button shrink-0 max-sm:size-11!" aria-label="Close" onClick={onClose}><X className="size-4" /></button>
        </header>

        <div className="grid content-start gap-6 overflow-y-auto p-5 sm:p-6">
          {incident.isLoading ? <div className="grid gap-3">{[0, 1, 2, 3].map((row) => <Skeleton key={row} className="h-16 w-full" />)}</div>
            : incident.isError || !data ? <p role="alert" className="m-0 rounded-xl border border-warning/30 bg-warning/5 p-4 text-[13.5px] text-copy">{problem(incident.error, "This report could not be opened.")}</p>
            : <>
                {commission && (
                  <div className={`flex gap-3 rounded-xl border p-3.5 text-[13px] leading-5 ${commission.tone === "done" ? "border-[#bfe0d1] bg-[#eef8f3]" : "border-[#f0c2cb] bg-[#fdf2f4]"}`}>
                    <ShieldAlert className="mt-0.5 size-4 shrink-0" style={{ color: commissionColour[commission.tone] }} />
                    <span className="text-copy">{commission.tone === "done"
                      ? <>The NDIS Commission was told {dayTime.format(new Date(data.commissionNotifiedAt!))}{data.commissionReference ? <> (reference <strong className="font-semibold text-ink">{data.commissionReference}</strong>)</> : ""}.</>
                      : <><strong className={`font-semibold ${commission.tone === "urgent" || commission.tone === "overdue" ? "pulse-text" : ""}`} style={{ color: commissionColour[commission.tone] }}>{commission.text}.</strong> Possibly {reportableLabel[data.reportableKind!].toLowerCase()}{data.reportable === "yes" ? ", and a reviewer has decided it is reportable" : ""}. Due {dayTime.format(new Date(data.commissionDueAt!))}.</>}</span>
                  </div>
                )}

                <Block title="What happened"><p className={prose}>{data.description}</p></Block>
                <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl bg-canvas p-4 sm:grid-cols-3">
                  <Fact label="When">{dayTime.format(new Date(data.occurredAt))}</Fact>
                  <Fact label="Where">{data.location ?? <span className="text-muted">Not given</span>}</Fact>
                  <Fact label="Participant">{data.participantName ?? <span className="text-muted">Not linked</span>}</Fact>
                  <Fact label="Someone hurt">{yes(data.injury)}</Fact>
                  <Fact label="Medical help">{yes(data.medicalAttention)}</Fact>
                  <Fact label="Police told">{yes(data.policeNotified)}{data.policeReference ? <small className="block font-mono text-[12px] font-semibold text-ink">Ref {data.policeReference}</small> : data.policeNotified ? <small className="block text-[12px] font-normal text-muted">No reference yet</small> : null}</Fact>
                  <Fact label="Family or guardian told">{yes(data.familyNotified)}</Fact>
                  {data.shift && <Fact label="Shift">{dayTime.format(new Date(data.shift.startsAt))} to {timeOnly.format(new Date(data.shift.endsAt))}{data.shift.workerName ? <small className="block text-[12px] font-normal text-muted">with {data.shift.workerName}</small> : null}</Fact>}
                </dl>
                {data.othersInvolved && <Block title="Others involved"><p className={prose}>{data.othersInvolved}</p></Block>}
                <Block title="What was done straight away"><p className={prose}>{data.immediateActions}</p></Block>

                {data.notes.length > 0 && (
                  <Block title="Shift notes with this number">
                    <ul className="m-0 grid list-none gap-1.5 p-0">{data.notes.map((note) => (
                      <li key={note.id} className="flex items-center gap-2.5 rounded-lg border border-line px-3 py-2 text-[13px]"><NotebookPen className="size-4 shrink-0 text-ink" /><span className="min-w-0 flex-1 truncate text-ink">{note.authorName}</span><span className="text-[12px] text-muted">{dayTime.format(new Date(note.createdAt))}</span></li>
                    ))}</ul>
                  </Block>
                )}

                {!manage && (data.investigation || data.correctiveActions || data.outcome) && (
                  <Block title="Review">
                    <div className="grid gap-3">
                      {data.investigation && <div><p className="m-0 text-[12px] font-semibold text-muted">What was found</p><p className={prose}>{data.investigation}</p></div>}
                      {data.correctiveActions && <div><p className="m-0 text-[12px] font-semibold text-muted">What will change</p><p className={prose}>{data.correctiveActions}</p></div>}
                      {data.outcome && <div><p className="m-0 text-[12px] font-semibold text-muted">Outcome</p><p className={prose}>{data.outcome}</p></div>}
                    </div>
                  </Block>
                )}
                {manage && <Review incident={data} onSaved={saved} />}

                <Block title="Timeline">
                  <ol className="m-0 grid list-none gap-0 p-0">
                    {data.updates.map((entry, index) => {
                      const Icon = updateIcon[entry.kind] ?? FileText;
                      return (
                        <li key={entry.id} className="relative flex gap-3 pb-4 last:pb-0">
                          {index < data.updates.length - 1 && <span aria-hidden className="absolute left-[15px] top-8 bottom-0 w-px bg-line" />}
                          <span className={`grid size-8 shrink-0 place-items-center rounded-full ${entry.kind === "comment" ? "bg-[#e3f0fa] text-[#1a5f9c]" : entry.kind === "submitted" ? "bg-[#f4f6f5] text-ink" : "bg-[#f1f5f3] text-copy"}`}><Icon className="size-4" /></span>
                          <div className="min-w-0 pt-1"><p className={`m-0 text-[13px] leading-5 ${entry.kind === "comment" ? "whitespace-pre-wrap text-ink" : "text-copy"}`}>{entry.body}</p><p className="m-0 mt-0.5 text-[11.5px] text-muted"><UserRound className="mr-1 inline size-3 align-[-2px]" />{entry.authorName} · {dayTime.format(new Date(entry.createdAt))}</p></div>
                        </li>
                      );
                    })}
                  </ol>
                </Block>

                <form className="grid gap-2" onSubmit={(event) => { event.preventDefault(); if (update.trim().length >= 2) add.mutate(); }}>
                  <label className={fieldLabel}>{manage ? "Add a comment" : "Add something you remember"}<textarea className="workspace-field min-h-16 py-2.5 leading-6" value={update} maxLength={3000} onChange={(event) => setUpdate(event.target.value)} placeholder={manage ? "Who you spoke with, what you are waiting on…" : "Anything you left out, or how the person was afterwards"} /></label>
                  {add.isError && <p role="alert" className="m-0 text-[12.5px] font-medium text-danger">{problem(add.error, "That could not be added. Try again.")}</p>}
                  <div className="flex justify-end"><button className="secondary-button" disabled={add.isPending || update.trim().length < 2}><Send className="size-4" />{add.isPending ? "Adding…" : "Add to the report"}</button></div>
                </form>
              </>}
        </div>
      </aside>
    </div>
  );
}
