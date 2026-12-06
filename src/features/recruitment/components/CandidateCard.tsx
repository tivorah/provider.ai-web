import { ArrowRight, BriefcaseBusiness, Calendar, FileText, Mail, MapPin, Sparkles, Trash2, UserRoundCheck, UserX } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { isMockMode } from "../../../api";
import { Tip } from "../../../components/Tip";
import { channelName } from "../channels";
import { CandidateApplication } from "./CandidateApplication";
import { DeleteCandidateModal } from "./DeleteCandidateModal";
import type { Candidate } from "../../../types";

interface CandidateCardProps {
  candidate: Candidate;
  jobTitle?: string;
  onHire: () => void;
  onRemove: () => void;
  /** Delete the candidate (they go to Trash). Absent where deleting is not available. */
  onDelete?: () => void;
  /** Move the candidate to another stage of the pipeline. */
  onStage?: (stage: Candidate["stage"]) => void;
  /** Show which job they applied for (the board is showing every job). */
  showJob?: boolean;
  /** Switch the board to their job. */
  onOpenJob?: () => void;
}
const ago = (iso: string) => {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : days < 30 ? `${days} days ago` : new Date(iso).toLocaleDateString("en-AU", { day: "numeric", month: "short" });
};
/** The stage that follows each one, for the "move on" button. Offer leads to hiring, which has its own button. */
const nextStage: Partial<Record<Candidate["stage"], { stage: Candidate["stage"]; label: string }>> = {
  applied: { stage: "screening", label: "Move to screening" },
  screening: { stage: "interview", label: "Move to interview" },
  interview: { stage: "offer", label: "Make an offer" },
};

/** What a match score means, in words. */
function scoreMeaning(score: number) {
  if (!score) return "This application has no match score yet. Applications from your careers page arrive unscored; read the resume and cover letter to judge the fit.";
  const band = score >= 90 ? "A strong match" : score >= 70 ? "A good match, worth a closer look" : score >= 50 ? "A partial match: some of what the job needs" : "A weak match for this job";
  return `${band}. Worked out from how the application meets what the job looks for. Open the application to see each must-have and nice-to-have, with the evidence.`;
}
/** Where an application came from, in words. */
function sourceMeaning(source: string) {
  const channel = channelName(source);
  if (source === "referral") return "Someone on your team referred them.";
  if (channel === "Provider careers page") return "They applied on your own careers page, or contacted you directly.";
  if (channel === "VivaWorkbench job board") return "They found the job on the VivaWorkbench job board, where your open positions are listed.";
  return `They applied through ${channel}, where you advertised the job.`;
}

export function CandidateCard({ candidate, jobTitle, onHire, onRemove, onDelete, onStage, showJob = true, onOpenJob }: CandidateCardProps) {
  const [deleting, setDeleting] = useState(false);
  const [confirming, setConfirming] = useState<"remove" | "hire" | null>(null);
  const next = nextStage[candidate.stage];
  const name = `${candidate.firstName} ${candidate.lastName}`;
  const [showApplication, setShowApplication] = useState(false);
  const initials = `${candidate.firstName[0] ?? ""}${candidate.lastName[0] ?? ""}`;
  const avatarVariant = candidate.id.charCodeAt(0) % 5;
  const avatarColour =
    avatarVariant === 2 || avatarVariant === 5
      ? "bg-[#e5f5ef] text-[#267c60]"
      : avatarVariant === 3
        ? "bg-[#fff0df] text-ink"
        : "bg-[#ecfaf6] text-brand-600";
  return (
    <article className="candidate-card [background:white] [border:1px_solid_#fee4ce] [border-radius:11px] [padding:13px] [box-shadow:none] [cursor:grab] [&:active]:[cursor:grabbing] [&_>_p]:[display:flex] [&_>_p]:[gap:5px] [&_>_p]:[align-items:center] [&_>_p]:[margin:12px_0] [&_>_p]:[color:#959693] [&_>_p]:[font-size:11px] [&_strong]:[font-size:11.5px] [&_small]:[font-size:11px] [&_strong]:[font-size:12px] [&_small]:[font-size:11px] [&_strong]:[font-size:14px] [&_small]:[font-size:12.5px]" draggable onDragStart={(event) => event.dataTransfer.setData("candidate-id", candidate.id)}>
      <div className="candidate-top [display:grid] [grid-template-columns:34px_1fr_auto] [gap:8px] [align-items:center] [&_strong]:[display:block] [&_small]:[display:block] [&_strong]:[font-size:11px] [&_small]:[color:#9fa09c] [&_small]:[font-size:11px] [&_small]:[margin-top:3px] [&_small]:[white-space:nowrap] [&_small]:[overflow:hidden] [&_small]:[text-overflow:ellipsis] [&_small]:[max-width:135px]">
        <span className={`candidate-avatar grid size-[34px] place-items-center rounded-full text-[11px] font-bold ${avatarColour}`}>{initials}</span>
        <div><strong>{candidate.firstName} {candidate.lastName}</strong><small>Applied {ago(candidate.createdAt)}</small></div>
        <span className="flex items-center">
          <Tip title="Not successful" text="Marks them as not successful and moves them to Archive. Nothing is deleted, and you can bring them back."><button onClick={() => setConfirming("remove")} onMouseDown={(event) => event.stopPropagation()} aria-label={`Remove ${candidate.firstName} from active recruitment`} className="grid size-7 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-[#b2b3af] transition-colors hover:bg-danger/10 hover:text-danger"><UserX size={16} /></button></Tip>
          {onDelete && <Tip title="Delete" text="For someone added by mistake. They move to Trash with their resume and cover letter, and can be put back for 30 days."><button onClick={() => setDeleting(true)} onMouseDown={(event) => event.stopPropagation()} aria-label={`Delete ${name}`} className="grid size-7 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-[#b2b3af] transition-colors hover:bg-danger/10 hover:text-danger"><Trash2 size={15} /></button></Tip>}
        </span>
        {deleting && onDelete && <DeleteCandidateModal candidate={candidate} onCancel={() => setDeleting(false)} onConfirm={() => { setDeleting(false); onDelete(); }} />}
      </div>
      {showJob && (onOpenJob
        ? <Tip text="Show only this job’s applicants on the board."><button type="button" onClick={(event) => { event.stopPropagation(); onOpenJob(); }} onMouseDown={(event) => event.stopPropagation()} className="mb-2 flex w-full cursor-pointer items-start gap-1.5 rounded-lg border border-solid border-[#e6eae8] bg-[#fafbfa] px-2 py-1.5 text-left text-[12px] font-semibold leading-4 text-ink transition-colors hover:border-[#dfe4e1] hover:bg-[#f4f6f5]"><BriefcaseBusiness size={13} className="mt-px shrink-0" /><span className="line-clamp-2">{jobTitle ?? "Job no longer listed"}</span></button></Tip>
        : <span className="mb-2 flex items-start gap-1.5 rounded-lg bg-[#f4f5f3] px-2 py-1.5 text-[12px] font-semibold leading-4 text-copy"><BriefcaseBusiness size={13} className="mt-px shrink-0" /><span className="line-clamp-2">{jobTitle ?? "No job: added to the pipeline"}</span></span>)}
      <p><Tip text="Where they live or want to work, as they gave it." focusable><span className="inline-flex items-center gap-[5px]"><MapPin size={14} />{candidate.location}</span></Tip></p>
      <Tip title="Where they applied" text={sourceMeaning(candidate.source)} focusable className="mb-2"><span className="candidate-source inline-block bg-transparent p-0 text-[11px] font-normal leading-none text-[#777972]">Applied via {channelName(candidate.source)}</span></Tip>
      {!isMockMode && <Tip text="Read the resume and cover letter they sent, and download them."><button type="button" onClick={(event) => { event.stopPropagation(); setShowApplication(true); }} onMouseDown={(event) => event.stopPropagation()} className="mb-2 ml-2 inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-[11.5px] font-semibold text-ink underline-offset-2 hover:underline"><FileText size={12} />Resume and cover letter</button></Tip>}
      {showApplication && <CandidateApplication candidate={candidate} jobTitle={jobTitle} onClose={() => setShowApplication(false)} />}
      <div className="candidate-footer [border-top:1px_solid_#e2e7e4] [padding-top:10px] [display:flex] [align-items:center] [justify-content:space-between] [&_>_div]:[display:flex]">
        <Tip title={candidate.score ? `${candidate.score}% match` : "Awaiting score"} text={scoreMeaning(candidate.score)} focusable>
          <span className={`flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-bold ${candidate.score >= 90 ? "bg-[#e8f6f1] text-[#27785f]" : candidate.score ? "bg-[#fff4e5] text-[#8c6b37]" : "bg-[#f1f3f2] text-[#6b716d]"}`}><Sparkles size={13} />{candidate.score ? `${candidate.score}% match` : "Awaiting score"}</span>
        </Tip>
        <div className="gap-1">
          <Tip text={`Write to ${candidate.email} from your own email.`}><a href={`mailto:${candidate.email}?subject=${encodeURIComponent(`Your application${jobTitle ? ` for ${jobTitle}` : ""}`)}`} onMouseDown={(event) => event.stopPropagation()} aria-label={`Email ${name}`} className="grid size-8 place-items-center rounded-lg text-[#8a8d84] transition-colors hover:bg-[#f4f6f5] hover:text-ink"><Mail size={15} /></a></Tip>
          {candidate.stage !== "interview" && candidate.stage !== "offer" && onStage && <Tip title="Straight to interview" text="Skip ahead to the Interview column, for example when you have already spoken with them."><button type="button" onClick={() => onStage("interview")} onMouseDown={(event) => event.stopPropagation()} aria-label={`Move ${name} to interview`} className="grid size-8 cursor-pointer place-items-center rounded-lg border-0 bg-transparent text-[#8a8d84] transition-colors hover:bg-[#f4f6f5] hover:text-ink"><Calendar size={15} /></button></Tip>}
        </div>
      </div>
      {next && onStage && <button type="button" onClick={() => onStage(next.stage)} onMouseDown={(event) => event.stopPropagation()} className="mt-2.5 flex min-h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-solid border-line bg-white text-[12px] font-semibold text-ink transition-colors hover:border-[#cfd6d2] hover:bg-[#f4f6f5]">{next.label}<ArrowRight size={13} /></button>}
      {candidate.stage === "offer" && <button type="button" onClick={() => setConfirming("hire")} onMouseDown={(event) => event.stopPropagation()} className="mt-2.5 flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border-0 bg-[#16815e] text-[12.5px] font-semibold text-[#fff] transition-colors hover:bg-[#126b4e]"><UserRoundCheck size={15} />Accept and start onboarding</button>}
      {confirming && createPortal(
        <div className="modal-backdrop app-backdrop z-[120]! font-sans text-ink" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirming(null); }}>
          <div role="alertdialog" aria-modal="true" aria-label={confirming === "remove" ? `Remove ${name}` : `Hire ${name}`} className="modal-card max-w-[460px]!">
            <h2 className="m-0 text-[18px]! font-semibold!">{confirming === "remove" ? `Remove ${name} from the pipeline?` : `Hire ${name}?`}</h2>
            {confirming === "remove" ? (
              <div className="mt-2 grid gap-2 text-[13.5px] leading-6 text-copy"><p className="m-0">They are marked as not successful and moved to the <strong className="font-semibold text-ink">Archive</strong> tab.</p><p className="m-0 rounded-lg bg-canvas p-3 text-[13px] text-muted">Nothing is deleted: their details, resume and cover letter are kept, and you can bring them back from Archive.</p></div>
            ) : (
              <div className="mt-2 grid gap-2 text-[13.5px] leading-6 text-copy"><p className="m-0">They are added to <strong className="font-semibold text-ink">Workforce</strong> as a new team member with the status <strong className="font-semibold text-ink">Onboarding</strong>{jobTitle ? <>, in the role <strong className="font-semibold text-ink">{jobTitle}</strong></> : null}.</p><p className="m-0 rounded-lg bg-canvas p-3 text-[13px] text-muted">They leave the pipeline and appear under Hired. You can then roster them and set up their access from Team &amp; access.</p></div>
            )}
            <div className="mt-5 flex justify-end gap-2"><button type="button" className="secondary-button" onClick={() => setConfirming(null)}>Cancel</button><button type="button" className={`primary-button ${confirming === "remove" ? "bg-danger!" : ""}`} onClick={() => { const action = confirming; setConfirming(null); if (action === "remove") onRemove(); else onHire(); }}>{confirming === "remove" ? "Remove and archive" : "Hire and start onboarding"}</button></div>
          </div>
        </div>, document.body)}
    </article>
  );
}
