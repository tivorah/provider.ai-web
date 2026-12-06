import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Mail, RefreshCw, Send, Sparkles, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Skeleton } from "../../../components/Skeleton";
import { Tip } from "../../../components/Tip";
import { ApiError, candidateEmailApi, type CandidateEmailStage } from "../../../liveApi";
import { fieldLabel, Modal } from "../../access/live/shared";

const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
/** What happened to them, in words, for the window's heading. */
const moved: Record<CandidateEmailStage, string> = {
  screening: "moved to Screening", interview: "moved to Interview", offer: "moved to Offer", hired: "hired", rejected: "moved to Archive as not successful",
};
const why: Record<CandidateEmailStage, string> = {
  screening: "Ask them for the checks you need before an interview.", interview: "Invite them to an interview.", offer: "Offer them the job.",
  hired: "Welcome them to the team.", rejected: "Let them know kindly that their application isn't going ahead.",
};
const SKIP = (stage: CandidateEmailStage) => `provider-ai-candidate-email-skip:${stage}`;
/** Whether the recruiter asked not to be offered an email for this step. */
export function skipsEmail(stage: CandidateEmailStage) { try { return localStorage.getItem(SKIP(stage)) === "1"; } catch { return false; } }
export const emailableStages: CandidateEmailStage[] = ["screening", "interview", "offer", "hired", "rejected"];
const placeholders = (text: string) => [...new Set(text.match(/\[[^\]\n]{2,60}\]/g) ?? [])];

/**
 * After a candidate moves to a new step: a suggested email to them (written by Sage, or ready-made wording), to read,
 * change and send, or to skip. Nothing is sent until Send is pressed.
 */
export function CandidateEmailModal({ candidate, stage, onClose }: { candidate: { id: string; firstName: string; lastName: string }; stage: CandidateEmailStage; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [skip, setSkip] = useState(false);
  const [problem, setProblem] = useState("");
  const [copied, setCopied] = useState(false);
  const draft = useQuery({ queryKey: ["candidate-email-draft", candidate.id, stage], queryFn: () => candidateEmailApi.draft(candidate.id, stage), staleTime: Infinity, retry: false });
  useEffect(() => { if (draft.data) { setSubject(draft.data.subject); setBody(draft.data.body); } }, [draft.data]);
  const rewrite = useMutation({ mutationFn: () => candidateEmailApi.draft(candidate.id, stage, note), onSuccess: (next) => { setSubject(next.subject); setBody(next.body); setNote(""); }, onError: (cause) => setProblem(cause instanceof ApiError ? cause.message : "Sage could not rewrite it. Edit it yourself instead.") });
  const send = useMutation({
    mutationFn: () => candidateEmailApi.send(candidate.id, { stage, subject: subject.trim(), body: body.trim(), draftedByAi: (draft.data?.source ?? "template") === "ai" }),
    onSuccess: (result) => { remember(); void queryClient.invalidateQueries({ queryKey: ["candidate-emails", candidate.id] }); notify(`Email sent to ${candidate.firstName} (${result.to}).`); onClose(); },
    onError: (cause) => setProblem(cause instanceof ApiError ? cause.message : "The email could not be sent. Try again."),
  });
  const remember = () => { try { if (skip) localStorage.setItem(SKIP(stage), "1"); } catch { /* not kept */ } };
  const close = () => { remember(); onClose(); };
  const left = placeholders(`${subject}\n${body}`);
  const ready = draft.data?.emailReady ?? true;
  const busy = send.isPending || rewrite.isPending;
  const copy = async () => { try { await navigator.clipboard.writeText(`${subject}\n\n${body}`); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { /* nothing to copy to */ } };
  const mailto = draft.data ? `mailto:${draft.data.to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` : undefined;

  return createPortal(
    <div onSubmit={(event) => event.stopPropagation()}>
      <Modal title={`Let ${candidate.firstName} know?`} description={<>{candidate.firstName} {candidate.lastName} was {moved[stage]}. {why[stage]} Read it and change anything before sending.</>} icon={Mail} busy={busy} onClose={close} width="max-w-[760px]"
        onSubmit={() => { setProblem(""); if (left.length) { setProblem(`Fill in ${left.join(", ")} before sending.`); return; } send.mutate(); }}
        footer={<>
          <label className="mr-auto flex cursor-pointer items-center gap-2 text-[12.5px] text-muted max-sm:order-last max-sm:w-full"><input type="checkbox" className="size-4 accent-[var(--color-brand-600)]" checked={skip} onChange={(event) => setSkip(event.target.checked)} />Don't suggest emails when someone is {moved[stage].replace(" as not successful", "")}</label>
          <button type="button" className="secondary-button max-sm:min-h-11" onClick={close} disabled={busy}>Not now</button>
          {ready ? <button className="primary-button max-sm:min-h-11" disabled={busy || draft.isLoading || !subject.trim() || body.trim().length < 10}><Send className="size-4" />{send.isPending ? "Sending…" : "Send email"}</button>
            : <a className="primary-button no-underline max-sm:min-h-11" href={mailto} onClick={() => { remember(); }}><Mail className="size-4" />Open in my email</a>}
        </>}>
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span className="text-muted">To</span>
          <span className="rounded-full bg-canvas px-2.5 py-1 font-medium text-ink">{candidate.firstName} {candidate.lastName}{draft.data ? <span className="font-normal text-muted"> · {draft.data.to}</span> : null}</span>
          {draft.data && <Tip title={draft.data.source === "ai" ? "Suggested by Sage" : "Ready-made wording"} text={draft.data.source === "ai" ? "Sage wrote this from the step, the job and your business name. Only their first name was used. Check every detail before sending." : "Standard wording for this step. Change anything you like before sending."}>
            <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-[#f4f6f5] px-2.5 py-1 text-[11.5px] font-semibold text-ink"><Sparkles className="size-3.5" />{draft.data.source === "ai" ? "Suggested by Sage" : "Ready-made wording"}</span>
          </Tip>}
        </div>
        {draft.isLoading || rewrite.isPending ? (
          <div className="grid gap-3" aria-label="Writing the email"><Skeleton className="h-11 w-full rounded-lg" /><Skeleton className="h-4 w-1/3" /><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-10/12" /><Skeleton className="h-4 w-9/12" /><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-1/2" /></div>
        ) : draft.isError ? (
          <p role="alert" className="m-0 rounded-xl border border-danger/20 bg-danger/5 p-4 text-[13.5px] text-danger">{draft.error instanceof ApiError ? draft.error.message : "The email could not be prepared."} <button type="button" className="border-0 bg-transparent p-0 font-semibold underline" onClick={() => void draft.refetch()}>Try again</button></p>
        ) : (
          <>
            <label className={fieldLabel}>Subject<input className="workspace-field" value={subject} maxLength={200} onChange={(event) => setSubject(event.target.value)} /></label>
            <label className={fieldLabel}><span className="flex items-center justify-between gap-2">Email<span className="text-[11.5px] font-normal tabular-nums text-muted">{body.length}/8000</span></span>
              <textarea className="workspace-field min-h-[300px] py-3 leading-6" value={body} maxLength={8000} onChange={(event) => setBody(event.target.value)} /></label>
            {draft.data?.creditsNote && <p className="pop-in m-0 flex gap-2 rounded-xl border border-line bg-[#f7f8f7] p-3 text-[12.5px] leading-5 text-copy"><Sparkles className="mt-0.5 size-4 shrink-0 text-muted" />{draft.data.creditsNote} The ready-made wording is shown instead.</p>}
            {left.length > 0 && <p className="pop-in m-0 flex gap-2 rounded-xl border border-[#ecdcae] bg-[#fdf8e7] p-3 text-[12.5px] font-medium leading-5 text-[#6f5510]"><TriangleAlert className="mt-0.5 size-4 shrink-0" />Fill in {left.join(", ")} before sending. Only you know these details.</p>}
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-canvas p-2.5">
              <Sparkles className="ml-1 size-4 shrink-0 text-ink" />
              <input className="min-w-0 flex-1 border-0 bg-transparent text-[13px] outline-0" value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} placeholder={stage === "interview" ? "Ask Sage to change it, e.g. suggest Tuesday 2pm at our Parramatta office" : "Ask Sage to change it, e.g. make it shorter, or mention the start date"}
                onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); if (note.trim() && draft.data?.aiReady) rewrite.mutate(); } }} disabled={!draft.data?.aiReady} />
              <button type="button" className="secondary-button min-h-9!" disabled={!note.trim() || busy || !draft.data?.aiReady} onClick={() => rewrite.mutate()}><RefreshCw className="size-4" />Rewrite</button>
            </div>
            {!ready && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line p-3 text-[12.5px] text-copy">
                <span className="flex-1">Sending email from VivaWorkbench isn't set up yet, so open this in your own email, or copy it.</span>
                <button type="button" className="secondary-button min-h-9!" onClick={copy}>{copied ? <><Check className="size-4" />Copied</> : <><Copy className="size-4" />Copy</>}</button>
              </div>
            )}
          </>
        )}
        {problem && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] font-medium text-danger">{problem}</p>}
      </Modal>
    </div>,
    document.body,
  );
}
