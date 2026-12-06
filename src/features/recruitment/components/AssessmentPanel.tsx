import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, CircleDashed, CircleHelp, MessageCircleQuestion, RefreshCw, Sparkles, ThumbsUp, XCircle, type LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";
import { Skeleton } from "../../../components/Skeleton";
import { liveApi, type CandidateAssessment, type Recommendation, type Verdict } from "../../../liveApi";

export const recommendationLook: Record<Recommendation, { label: string; pill: string; ring: string }> = {
  strong: { label: "Strong match", pill: "bg-[#e3f5ec] text-[#16815e]", ring: "#16815e" },
  possible: { label: "Possible match", pill: "bg-[#fbf3d9] text-[#8a6a12]", ring: "#d4a72c" },
  unlikely: { label: "Unlikely match", pill: "bg-[#fbe6ea] text-[#c44d63]", ring: "#c44d63" },
  not_enough_information: { label: "Needs more information", pill: "bg-[#eef0f3] text-[#4b5563]", ring: "#8a919c" },
};
const verdictLook: Record<Verdict, { label: string; icon: LucideIcon; tone: string }> = {
  met: { label: "Met", icon: CheckCircle2, tone: "text-[#16815e]" },
  partly: { label: "Partly", icon: CircleDashed, tone: "text-[#b8901f]" },
  not_met: { label: "Not met", icon: XCircle, tone: "text-[#c44d63]" },
  unknown: { label: "Not shown", icon: CircleHelp, tone: "text-muted" },
};

export function ScoreRing({ score, recommendation, size = 76 }: { score: number; recommendation: Recommendation; size?: number }) {
  const radius = size / 2 - 6;
  const length = 2 * Math.PI * radius;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`Match score ${score} out of 100`}>
      <svg viewBox={`0 0 ${size} ${size}`} className="size-full -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#ebf0ed" strokeWidth="7" />
        <circle className="ring-draw" cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={recommendationLook[recommendation].ring} strokeWidth="7" strokeLinecap="round" strokeDasharray={length} strokeDashoffset={length * (1 - score / 100)} style={{ "--ring-length": length } as CSSProperties} />
      </svg>
      <strong className="absolute inset-0 grid place-content-center text-[20px] font-semibold tracking-[-.03em] text-ink tabular-nums">{score}</strong>
    </div>
  );
}

function List({ title, icon: Icon, items, tone }: { title: string; icon: LucideIcon; items: string[]; tone: string }) {
  if (!items.length) return null;
  return (
    <section>
      <h3 className="m-0 mb-2 flex items-center gap-1.5 text-[12px]! font-semibold! uppercase tracking-[.06em] text-muted"><Icon size={13} className={tone} />{title}</h3>
      <ul className="m-0 grid list-none gap-1.5 p-0">{items.map((item) => <li key={item} className="rounded-lg bg-[#f8faf9] px-3 py-2 text-[13px] leading-5 text-copy">{item}</li>)}</ul>
    </section>
  );
}

/** How an applicant measures up to the job: the score, why, and what to ask them. */
export function AssessmentPanel({ candidateId, canManage = true }: { candidateId: string; canManage?: boolean }) {
  const queryClient = useQueryClient();
  const key = ["candidate-assessment", candidateId];
  const view = useQuery({ queryKey: key, queryFn: () => liveApi.candidateAssessment(candidateId), retry: false, staleTime: 30_000 });
  const assess = useMutation({
    mutationFn: () => liveApi.assessCandidate(candidateId),
    onSuccess: () => Promise.all([queryClient.invalidateQueries({ queryKey: key }), queryClient.invalidateQueries({ queryKey: ["candidates"] }), queryClient.invalidateQueries({ queryKey: ["job-analysis"] })]),
  });

  if (view.isLoading) return <Skeleton className="h-40 rounded-xl" />;
  if (view.isError || !view.data) return null;
  const { assessment, stale, hasCriteria, aiAvailable, answers } = view.data;
  const runLabel = assess.isPending ? "Scoring…" : assessment ? "Score again" : "Score now";
  const runButton = canManage && hasCriteria && <button className="secondary-button min-h-9!" disabled={assess.isPending} onClick={() => assess.mutate()}><RefreshCw className={`size-4 ${assess.isPending ? "animate-spin" : ""}`} />{runLabel}</button>;

  return (
    <section className="grid gap-4 rounded-2xl border border-line p-4">
      <header className="flex items-start justify-between gap-3">
        <div><h3 className="m-0 flex items-center gap-1.5 text-[14px]! font-semibold! text-ink"><Sparkles size={15} className="text-brand-600" />Match assessment</h3>
          <p className="m-0 mt-0.5 text-[12px] text-muted">{assessment ? `${assessment.source === "ai" ? "Sage read the application" : "From their form answers"} · ${new Date(assessment.assessedAt).toLocaleDateString("en-AU", { day: "numeric", month: "short" })}` : "Against what this job looks for"}</p></div>
        {runButton}
      </header>

      {!hasCriteria ? <p className="m-0 rounded-xl bg-[#f4f7f5] p-3 text-[12.5px] leading-5 text-muted">This job doesn’t say what it looks for yet. Open the job’s analysis and add its must-haves and nice-to-haves, and every applicant is scored against them.</p>
      : !assessment ? <p className="m-0 rounded-xl bg-[#f4f7f5] p-3 text-[12.5px] leading-5 text-muted">Not scored yet. {canManage ? "Press “Score now”." : ""}</p>
      : <AssessmentBody assessment={assessment} stale={stale} />}

      {assess.isError && <p role="alert" className="m-0 text-[12.5px] text-danger">{(assess.error as Error).message}</p>}
      {hasCriteria && !aiAvailable && <p className="m-0 text-[11.5px] leading-5 text-muted">Sage is switched off, so scores come from the form’s yes/no answers only. Switch Sage on to have resumes and cover letters read too.</p>}

      {answers.length > 0 && (
        <section>
          <h3 className="m-0 mb-2 text-[12px]! font-semibold! uppercase tracking-[.06em] text-muted">Their answers</h3>
          <dl className="m-0 grid gap-1.5">{answers.map((answer) => {
            const failed = answer.knockout && answer.answer && answer.answer !== answer.knockout;
            return <div key={answer.questionId} className={`rounded-lg px-3 py-2 ${failed ? "bg-[#fef3f5]" : "bg-[#f8faf9]"}`}><dt className="text-[12px] text-muted">{answer.prompt}</dt><dd className={`m-0 mt-0.5 text-[13px] font-medium ${failed ? "text-[#c44d63]" : "text-ink"}`}>{answer.answer ? (answer.kind === "yes_no" ? answer.answer[0]!.toUpperCase() + answer.answer.slice(1) : answer.answer) : <span className="font-normal text-muted">Not answered</span>}{failed && " · doesn’t meet a must-have"}</dd></div>;
          })}</dl>
        </section>
      )}
    </section>
  );
}

function AssessmentBody({ assessment, stale }: { assessment: CandidateAssessment; stale: boolean }) {
  const look = recommendationLook[assessment.recommendation];
  return (
    <>
      {stale && <p className="m-0 flex items-start gap-2 rounded-xl border border-[#f3e4b8] bg-[#fdf8e7] p-3 text-[12.5px] leading-5 text-[#8a6a12]"><AlertTriangle size={15} className="mt-0.5 shrink-0" />The job’s criteria changed after this was scored. Score again to measure them against the new ones.</p>}
      <div className="flex items-center gap-4">
        <ScoreRing score={assessment.score} recommendation={assessment.recommendation} />
        <div className="min-w-0">
          <span className={`inline-flex rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${look.pill}`}>{look.label}</span>
          {assessment.summary && <p className="m-0 mt-2 text-[13px] leading-5 text-copy">{assessment.summary}</p>}
        </div>
      </div>
      <ul className="m-0 grid list-none gap-1.5 p-0">
        {assessment.findings.map((finding) => {
          const verdict = verdictLook[finding.verdict];
          return (
            <li key={finding.criterionId} className="grid grid-cols-[20px_1fr_auto] items-start gap-2.5 rounded-lg bg-[#f8faf9] px-3 py-2.5">
              <verdict.icon size={17} className={`mt-0.5 ${verdict.tone}`} />
              <span className="min-w-0"><strong className="block text-[13px] font-medium text-ink">{finding.label}</strong>{finding.evidence && <span className="mt-0.5 block text-[12px] leading-5 text-muted">{finding.evidence}</span>}</span>
              <span className="flex flex-col items-end gap-1"><span className={`text-[11.5px] font-semibold ${verdict.tone}`}>{verdict.label}</span><span className="text-[10.5px] uppercase tracking-[.05em] text-muted">{finding.kind === "must" ? "Must-have" : "Nice-to-have"}</span></span>
            </li>
          );
        })}
      </ul>
      <List title="Strengths" icon={ThumbsUp} items={assessment.highlights} tone="text-[#16815e]" />
      <List title="To check" icon={AlertTriangle} items={assessment.concerns} tone="text-[#b8901f]" />
      <List title="Ask at interview" icon={MessageCircleQuestion} items={assessment.interviewQuestions} tone="text-brand-600" />
      <p className="m-0 text-[11px] leading-4 text-muted">A guide to help you decide, worked out from what the application shows. Read the application and make the decision yourself.</p>
    </>
  );
}
