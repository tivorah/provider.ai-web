import { useQuery } from "@tanstack/react-query";
import { Download, FileText, Mail, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Skeleton } from "../../../components/Skeleton";
import { ApiError, candidateEmailApi, liveApi } from "../../../liveApi";
import type { Candidate, CandidateDocument } from "../../../types";
import { AssessmentPanel } from "./AssessmentPanel";

const fileSize = (bytes: number) => (bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const sentWhen = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const kindName = { resume: "Resume", cover_letter: "Cover letter" } as const;

/** What a candidate sent when they applied: their resume and cover letter. A typed cover letter is shown in place. */
export function CandidateApplication({ candidate, jobTitle, onClose }: { candidate: Candidate; jobTitle?: string; onClose: () => void }) {
  const documents = useQuery({ queryKey: ["candidate-documents", candidate.id], queryFn: () => liveApi.candidateDocuments(candidate.id), staleTime: 60_000 });
  const emails = useQuery({ queryKey: ["candidate-emails", candidate.id], queryFn: () => candidateEmailApi.list(candidate.id), staleTime: 30_000, retry: false });
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState("");
  useEffect(() => { const close = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); }; window.addEventListener("keydown", close); return () => window.removeEventListener("keydown", close); }, [onClose]);
  const download = async (document: CandidateDocument) => { setProblem(""); setBusy(document.id); try { await liveApi.downloadCandidateDocument(document); } catch (cause) { setProblem(cause instanceof ApiError ? cause.message : "Could not download that file."); } finally { setBusy(""); } };
  const list = documents.data ?? [];
  return createPortal(
    <div className="fixed inset-0 z-[120] flex justify-end app-backdrop font-sans text-ink" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside role="dialog" aria-label={`Application from ${candidate.firstName} ${candidate.lastName}`} className="flex h-full w-full max-w-[620px] flex-col bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-line p-6">
          <div className="min-w-0"><h2 className="m-0 truncate text-[19px]! font-semibold!">{candidate.firstName} {candidate.lastName}</h2><p className="m-0 mt-1 truncate text-[13px] text-muted">{jobTitle ? `Applied for ${jobTitle}` : "Application"} · {candidate.email}</p></div>
          <button className="icon-button" aria-label="Close" onClick={onClose}><X className="size-4" /></button>
        </header>
        <div className="grid content-start gap-4 overflow-y-auto p-6">
          {candidate.jobId && <AssessmentPanel candidateId={candidate.id} />}
          {documents.isLoading ? <><Skeleton className="h-16 rounded-xl" /><Skeleton className="h-32 rounded-xl" /></>
          : documents.isError ? <p role="alert" className="m-0 rounded-xl border border-danger/20 bg-danger/5 p-4 text-[13.5px] text-danger">Could not load this application. Try again.</p>
          : list.length === 0 ? <div className="grid place-items-center gap-2 rounded-xl border border-line bg-canvas px-6 py-12 text-center"><FileText className="size-6 text-muted" /><strong className="text-[15px] font-semibold text-ink">Nothing was attached</strong><p className="m-0 max-w-[36ch] text-[13.5px] text-muted">This person applied with their contact details only, or was added by hand.</p></div>
          : list.map((document) => (
            <section key={document.id} className="rounded-xl border border-line">
              <div className="flex items-center gap-3 p-4"><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#f4f6f5] text-ink"><FileText className="size-5" /></span><div className="min-w-0 flex-1 leading-5"><strong className="block text-[14px] font-semibold text-ink">{kindName[document.kind]}</strong><span className="block truncate text-[12.5px] text-muted">{document.text !== undefined ? "Written in the application form" : `${document.fileName} · ${fileSize(document.sizeBytes)}`}</span></div>
                <button className="secondary-button min-h-9!" disabled={busy === document.id} onClick={() => void download(document)}><Download className="size-4" />{busy === document.id ? "Downloading…" : "Download"}</button></div>
              {document.text !== undefined && <p className="m-0 whitespace-pre-wrap border-t border-line bg-canvas p-4 text-[14px] leading-7 text-copy">{document.text}</p>}
            </section>
          ))}
          {problem && <p role="alert" className="m-0 text-[13px] font-medium text-danger">{problem}</p>}
          {(emails.data?.length ?? 0) > 0 && (
            <section className="grid gap-2">
              <h3 className="m-0 text-[12px]! font-semibold! uppercase tracking-[.06em] text-muted">Emails sent to them</h3>
              {emails.data!.map((email) => (
                <details key={email.id} className="group rounded-xl border border-line">
                  <summary className="flex cursor-pointer list-none items-center gap-3 p-3.5">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#f4f6f5] text-ink"><Mail className="size-4" /></span>
                    <span className="min-w-0 flex-1 leading-5"><strong className="block truncate text-[13.5px] font-semibold text-ink">{email.subject}</strong><small className="block text-[12px] text-muted">{sentWhen.format(new Date(email.at))}{email.sentBy ? ` · by ${email.sentBy}` : ""}</small></span>
                    <span className="text-[12px] font-semibold" style={{ color: email.status === "sent" ? "#16815e" : "#c44d63" }}>{email.status === "sent" ? "Sent" : "Not sent"}</span>
                  </summary>
                  <p className="m-0 whitespace-pre-wrap border-t border-line bg-canvas p-4 text-[13.5px] leading-6 text-copy">{email.body}</p>
                </details>
              ))}
            </section>
          )}
        </div>
      </aside>
    </div>,
    document.body,
  );
}
