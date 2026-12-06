import { createPortal } from "react-dom";
import type { Candidate } from "../../../types";

/** The warning shown before a job applicant is deleted: exactly what goes, where it goes, and for how long it can come back. */
export function DeleteCandidateModal({ candidate, onCancel, onConfirm }: { candidate: Candidate; onCancel: () => void; onConfirm: () => void }) {
  const name = `${candidate.firstName} ${candidate.lastName}`;
  return createPortal(
    <div className="modal-backdrop app-backdrop z-[120]! font-sans text-ink" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
      <div role="alertdialog" aria-modal="true" aria-label={`Delete ${name}`} className="modal-card max-w-[480px]!">
        <h2 className="m-0 text-[18px]! font-semibold!">Delete {name}?</h2>
        <div className="mt-2 grid gap-2.5 text-[13.5px] leading-6 text-copy">
          <p className="m-0">This moves to <strong className="font-semibold text-ink">Trash</strong>:</p>
          <ul className="m-0 grid list-disc gap-1 pl-5 marker:text-[#b9beb9]">
            <li>Their application and contact details</li>
            <li>Their resume and cover letter, if they sent them</li>
            <li>Their place and score on the recruitment board</li>
          </ul>
          <p className="m-0 rounded-lg bg-canvas p-3 text-[13px] text-muted">You can put them back from Trash for 30 days. After that they are deleted for good. To keep them on file instead, close this and use Remove and archive.</p>
        </div>
        <div className="mt-5 flex justify-end gap-2"><button type="button" className="secondary-button" onClick={onCancel}>Cancel</button><button type="button" className="primary-button bg-danger!" onClick={onConfirm}>Move to Trash</button></div>
      </div>
    </div>, document.body);
}
