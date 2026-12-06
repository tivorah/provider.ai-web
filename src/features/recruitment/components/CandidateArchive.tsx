import { Pagination, usePagination } from "../../../components/Pagination";
import { Tip } from "../../../components/Tip";
import { Archive, Trash2 } from "lucide-react";
import { useState } from "react";
import { DeleteCandidateModal } from "./DeleteCandidateModal";
import type { Candidate } from "../../../types";

export function CandidateArchive({ candidates, jobs, onDelete }: { candidates: Candidate[]; jobs: Array<{ id: string; title: string }>; onDelete?: (candidate: Candidate) => void }) {
  const [deleting, setDeleting] = useState<Candidate | null>(null);
  const { pageItems, pagination } = usePagination(candidates);
  return (
    <article className="table-panel [border:1px_solid_var(--border)] [border-radius:14px] [background:white] [overflow:hidden] [box-shadow:none] max-[760px]:[overflow-x:auto] candidate-archive [&_.data-row]:[grid-template-columns:1.25fr_1fr_.7fr_.65fr_28px]">
      <div className="data-row [display:grid] [align-items:center] [min-height:60px] [padding:8px_15px] [border-top:1px_solid_#e2e7e4] [font-size:11px] [&:first-child]:[border-top:0] [&_strong]:[display:block] [&_small]:[display:block] [&_strong]:[font-size:11px] [&_small]:[margin-top:4px] [&_small]:[color:#9e9f9c] [&_small]:[font-size:11px] [font-size:11px] [&_strong]:[font-size:11px] [&_small]:[font-size:11px] [&_small]:[line-height:1.45] [font-size:11.5px] [&_strong]:[font-size:11.5px] [&_small]:[font-size:11px] [font-size:14px] [&_strong]:[font-size:14px] [&_small]:[font-size:12.5px] data-head [min-height:37px] [background:#f5f8f6] [color:#6b7483] [text-transform:uppercase] [letter-spacing:.5px] [font-size:11px] [font-weight:700] [font-size:14px]"><span>Candidate</span><span>Position</span><span>Outcome</span><span>Date</span><span /></div>
      {candidates.length ? pageItems.map((candidate) => (
        <div className="data-row [display:grid] [align-items:center] [min-height:60px] [padding:8px_15px] [border-top:1px_solid_#e2e7e4] [font-size:11px] [&:first-child]:[border-top:0] [&_strong]:[display:block] [&_small]:[display:block] [&_strong]:[font-size:11px] [&_small]:[margin-top:4px] [&_small]:[color:#9e9f9c] [&_small]:[font-size:11px] [font-size:11px] [&_strong]:[font-size:11px] [&_small]:[font-size:11px] [&_small]:[line-height:1.45] [font-size:11.5px] [&_strong]:[font-size:11.5px] [&_small]:[font-size:11px] [font-size:14px] [&_strong]:[font-size:14px] [&_small]:[font-size:12.5px]" key={candidate.id}>
          <span className="person-cell [display:flex] [align-items:center] [gap:9px] [&_strong]:[font-size:11.5px] [&_small]:[font-size:11px] [&_strong]:[font-size:12px] [&_small]:[font-size:11px] [&_strong]:[font-size:14px] [&_small]:[font-size:12.5px]"><span className="candidate-avatar [width:34px] [height:34px] [border-radius:50%] [display:grid] [place-items:center] [background:#ecfaf6] [color:var(--color-brand-600)] [font-size:11px] [font-weight:700]">{candidate.firstName[0]}{candidate.lastName[0]}</span><span><strong>{candidate.firstName} {candidate.lastName}</strong><small>{candidate.email}</small></span></span>
          <span>{jobs.find((job) => job.id === candidate.jobId)?.title ?? "General application"}</span>
          <span><Tip text={candidate.stage === "hired" ? "Hired: they are on Workforce as a team member." : candidate.stage === "withdrawn" ? "They withdrew their application." : "Not successful. Their details and resume are kept, and they can be brought back."} focusable><span className={`archive-status [padding:5px_8px] [border-radius:7px] [background:#e2e7e4] [text-transform:capitalize] [font-size:11px] [font-weight:700] [&.hired]:[color:#247f5f] [&.hired]:[background:#e8f7f1] [&.rejected]:[color:#b54c61] [&.rejected]:[background:#ffe9ed] [font-size:12px] ${candidate.stage}`}>{candidate.stage === "hired" ? "Moved to People" : candidate.stage}</span></Tip></span>
          <span>{new Date(candidate.createdAt).toLocaleDateString("en-AU")}</span>
          <span>{onDelete && candidate.stage !== "hired" && <button type="button" onClick={() => setDeleting(candidate)} aria-label={`Delete ${candidate.firstName} ${candidate.lastName}`} title="Delete (moves to Trash)" className="grid size-8 cursor-pointer place-items-center rounded-lg border-0 bg-transparent text-[#a0a19e] transition-colors hover:bg-danger/10 hover:text-danger"><Trash2 size={16} /></button>}</span>
        </div>
      )) : <div className="archive-empty [padding:60px] [display:grid] [place-items:center] [gap:8px] [color:#6b7483] [&_svg]:[color:var(--color-brand-400)] [&_strong]:[color:#454643]"><Archive /><strong>No candidates here yet</strong><small>Completed recruitment outcomes will appear here.</small></div>}
      <Pagination {...pagination} label="candidates" />
      {deleting && onDelete && <DeleteCandidateModal candidate={deleting} onCancel={() => setDeleting(null)} onConfirm={() => { const candidate = deleting; setDeleting(null); onDelete(candidate); }} />}
    </article>
  );
}
