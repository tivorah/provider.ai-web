/**
 * One job's recruitment at a glance: how applications are arriving, where they come from, how they score against
 * what the job looks for, and who the best matches are. Also where the recruiter sets the criteria and the questions
 * on the application form (or takes Sage's suggestion).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, BarChart3, CalendarDays, Check, ListChecks, Plus, RefreshCw, Save, Sparkles, Star, Trash2, TrendingUp, UsersRound, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { api } from "../../../api";
import { CountUp } from "../../../components/CountUp";
import { Skeleton } from "../../../components/Skeleton";
import { liveApi, type JobAnalysis as Analysis, type JobCriterion, type JobQuestion } from "../../../liveApi";
import type { Candidate } from "../../../types";
import { recruitmentStages } from "../../../utils/content";
import { channelName } from "../channels";
import { recommendationLook, ScoreRing } from "./AssessmentPanel";
import { CandidateApplication } from "./CandidateApplication";

type Tab = "overview" | "applicants" | "criteria";
const dayLabel = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short" });
const stageName = (stage: string) => recruitmentStages.find((item) => item.id === stage)?.label ?? ({ hired: "Hired", rejected: "Not progressed", withdrawn: "Withdrew" } as Record<string, string>)[stage] ?? stage;

function Card({ title, subtitle, children, action }: { title: string; subtitle: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <article className="rounded-2xl border border-line bg-white p-6">
      <header className="mb-4 flex items-start justify-between gap-3"><div><h2 className="text-base font-semibold tracking-[-.02em]">{title}</h2><p className="mt-1 text-xs text-muted">{subtitle}</p></div>{action}</header>
      {children}
    </article>
  );
}

function Tile({ icon: Icon, title, value, detail, surface, tone }: { icon: LucideIcon; title: string; value: string; detail: string; surface: string; tone: string }) {
  return (
    <div className={`rounded-2xl border p-5 ${surface}`}>
      <div className="flex items-center gap-2.5"><span className={`grid size-9 place-items-center rounded-xl bg-white shadow-[0_1px_2px_rgba(20,22,26,.08)] ${tone}`}><Icon size={17} strokeWidth={1.9} /></span><span className="text-[13px] font-medium text-copy">{title}</span></div>
      <strong className="mt-5 block text-[34px] font-semibold leading-none tracking-[-.04em] text-ink tabular-nums"><CountUp value={value} /></strong>
      <span className="mt-2 block text-[12.5px] leading-5 text-copy">{detail}</span>
    </div>
  );
}

/** Vertical bars, one series: a hover label per bar and a table for screen readers. */
function Bars({ items, caption, height = 120 }: { items: Array<{ key: string; label: string; value: number; tip: string }>; caption: string; height?: number }) {
  const top = Math.max(1, ...items.map((item) => item.value));
  return (
    <figure className="m-0">
      <div className="flex items-end gap-[2px]" style={{ height }} aria-hidden>
        {items.map((item, index) => (
          <span key={item.key} className="group relative flex h-full flex-1 items-end justify-center">
            <span className="bar-rise w-full max-w-[28px] rounded-t-[4px]" style={{ height: item.value ? `${Math.max(6, (item.value / top) * 100)}%` : 3, background: item.value ? "var(--chart-main)" : "#e1e7e3", animationDelay: `${index * 15}ms` }} />
            <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 w-max -translate-x-1/2 rounded-lg bg-ink px-2.5 py-1.5 text-[11px] leading-4 text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100">{item.tip}</span>
          </span>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-muted" aria-hidden><span>{items[0]?.label}</span><span>{items.at(-1)?.label}</span></div>
      <table className="sr-only"><caption>{caption}</caption><tbody>{items.map((item) => <tr key={item.key}><th scope="row">{item.label}</th><td>{item.value}</td></tr>)}</tbody></table>
    </figure>
  );
}

/** Horizontal bars with the count beside each: the pipeline, the score spread, the sources. */
function Rows({ items, caption }: { items: Array<{ key: string; label: string; value: number; note?: string }>; caption: string }) {
  const top = Math.max(1, ...items.map((item) => item.value));
  return (
    <ul className="m-0 grid list-none gap-2.5 p-0" aria-label={caption}>
      {items.map((item) => (
        <li key={item.key} className="grid grid-cols-[120px_1fr_auto] items-center gap-3 text-[13px] max-[560px]:grid-cols-[92px_1fr_auto]">
          <span className="truncate text-copy">{item.label}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-[#ebf0ed]" aria-hidden><i className="bar-grow block h-full rounded-full" style={{ width: item.value ? `${Math.max(3, (item.value / top) * 100)}%` : 0, background: "var(--chart-main)" }} /></span>
          <span className="min-w-[52px] text-right font-semibold text-ink tabular-nums">{item.value}{item.note && <span className="ml-1 font-normal text-muted">{item.note}</span>}</span>
        </li>
      ))}
    </ul>
  );
}

const coverage = [
  { key: "met", label: "Met", colour: "#16815e" },
  { key: "partly", label: "Partly", colour: "#d4a72c" },
  { key: "notMet", label: "Not met", colour: "#c44d63" },
  { key: "unknown", label: "Not shown", colour: "#c9cfcb" },
] as const;

export function JobAnalysis({ jobId, onBack, initialTab = "overview" }: { jobId: string; onBack: () => void; initialTab?: "overview" | "criteria" }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [opened, setOpened] = useState<Candidate | null>(null);
  const queryClient = useQueryClient();
  const analysis = useQuery({ queryKey: ["job-analysis", jobId], queryFn: () => liveApi.jobAnalysis(jobId), refetchInterval: (query) => ((query.state.data?.scores.unassessed ?? 0) > 0 && query.state.data?.hasCriteria ? 8000 : false) });
  const candidates = useQuery({ queryKey: ["candidates"], queryFn: api.candidates });
  const assessAll = useMutation({ mutationFn: () => liveApi.assessJob(jobId), onSuccess: () => setTimeout(() => queryClient.invalidateQueries({ queryKey: ["job-analysis", jobId] }), 1500) });
  const open = (candidateId: string) => { const found = candidates.data?.find((item) => item.id === candidateId); if (found) setOpened(found); };

  const data = analysis.data;
  return (
    <section className="page w-full max-w-none px-[clamp(12px,1.5vw,24px)] pb-14 pt-7">
      <button onClick={onBack} className="mb-5 flex items-center gap-2 border-0 bg-transparent p-0 text-[12px] font-bold text-ink"><ArrowLeft size={16} />Back</button>
      {analysis.isLoading ? <div className="grid gap-4"><Skeleton className="h-20 rounded-2xl" /><div className="grid gap-3 sm:grid-cols-4">{[0, 1, 2, 3].map((index) => <Skeleton key={index} className="h-32 rounded-2xl" />)}</div><Skeleton className="h-64 rounded-2xl" /></div>
      : analysis.isError || !data ? <p role="alert" className="rounded-2xl border border-danger/20 bg-danger/5 p-5 text-sm text-danger">This job’s analysis couldn’t be loaded. {(analysis.error as Error | null)?.message}</p>
      : <>
        <header className="mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
          <div className="min-w-0">
            <span className="text-[11px] font-bold uppercase tracking-wide text-ink">Job analysis</span>
            <h1 className="mt-1">{data.job.title}</h1>
            <p className="mt-1 text-[13px] text-muted">{data.job.location} · {data.job.employmentType} · <span className="capitalize">{data.job.status}</span> · open {data.daysOpen} {data.daysOpen === 1 ? "day" : "days"}</p>
          </div>
          {data.hasCriteria && <button className="secondary-button" disabled={assessAll.isPending} onClick={() => assessAll.mutate()}><RefreshCw className={`size-4 ${assessAll.isPending ? "animate-spin" : ""}`} />{assessAll.isSuccess ? `Scoring ${assessAll.data.queued}…` : "Score everyone again"}</button>}
        </header>
        <div role="tablist" className="mb-5 flex w-fit gap-1 rounded-lg bg-[#ecfaf6] p-1">
          {([["overview", "Overview", BarChart3], ["applicants", `Ranked applicants · ${data.scores.assessed}`, Star], ["criteria", "What we look for", ListChecks]] as const).map(([id, label, Icon]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`flex items-center gap-2 rounded-md border-0 px-3 py-2 text-[12px] font-bold ${tab === id ? "bg-white text-ink shadow-sm" : "bg-transparent text-[#7d7e7b]"}`}><Icon size={14} />{label}</button>
          ))}
        </div>
        {!data.hasCriteria && tab !== "criteria" && (
          <button onClick={() => setTab("criteria")} className="mb-5 flex w-full items-center gap-3 rounded-2xl border border-[#dfe4e1] bg-[#f4f6f5] px-5 py-3.5 text-left transition-all hover:-translate-y-0.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-600 text-white"><Sparkles size={18} /></span>
            <span className="min-w-0 flex-1"><strong className="block text-[14px] font-semibold text-ink">Tell VivaWorkbench what this job looks for</strong><span className="text-[12.5px] text-copy">Add must-haves and nice-to-haves (or let Sage suggest them), and every applicant is scored and ranked against them.</span></span>
          </button>
        )}
        {tab === "overview" && <Overview data={data} onOpen={open} />}
        {tab === "applicants" && <Ranked data={data} onOpen={open} />}
        {tab === "criteria" && <CriteriaEditor jobId={jobId} onSaved={() => { queryClient.invalidateQueries({ queryKey: ["job-analysis", jobId] }); }} />}
      </>}
      {opened && <CandidateApplication candidate={opened} jobTitle={data?.job.title} onClose={() => { setOpened(null); queryClient.invalidateQueries({ queryKey: ["job-analysis", jobId] }); }} />}
    </section>
  );
}

function Overview({ data, onOpen }: { data: Analysis; onOpen: (candidateId: string) => void }) {
  const strong = data.scores.recommendations.strong;
  return (
    <div className="grid gap-4">
      <div className="stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tile icon={UsersRound} title="Applicants" value={String(data.totals.applicants)} detail={`${data.totals.lastSevenDays} in the last 7 days`} surface="border-[#ffe0c7] bg-[#f4f6f5]" tone="text-ink" />
        <Tile icon={TrendingUp} title="Still in the running" value={String(data.totals.active)} detail={`${data.totals.hired} hired · ${data.totals.archived} not progressed`} surface="border-[#e1e5eb] bg-[#f4f6f8]" tone="text-[#3a4251]" />
        <Tile icon={BarChart3} title="Average match" value={data.scores.average !== undefined ? `${data.scores.average}%` : "–"} detail={data.scores.assessed ? `${data.scores.assessed} scored${data.scores.unassessed ? ` · ${data.scores.unassessed} waiting` : ""}` : "No one scored yet"} surface="border-[#f3e4b8] bg-[#fdf8e7]" tone="text-[#8a6a12]" />
        <Tile icon={Star} title="Strong matches" value={String(strong)} detail={strong ? "Worth calling first" : "None yet"} surface="border-[#cfeadd] bg-[#eef8f3]" tone="text-[#16815e]" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)]">
        <Card title="Applications per day" subtitle="Last 30 days">
          <Bars caption="Applications per day, last 30 days" items={data.daily.map((day) => { const label = dayLabel.format(new Date(`${day.date}T12:00:00`)); return { key: day.date, label, value: day.count, tip: `${label}: ${day.count} ${day.count === 1 ? "application" : "applications"}` }; })} />
        </Card>
        <Card title="Pipeline" subtitle="Where applicants are now">
          <Rows caption="Applicants at each stage" items={data.funnel.filter((step) => step.count || ["applied", "screening", "interview", "offer", "hired"].includes(step.stage)).map((step) => ({ key: step.stage, label: stageName(step.stage), value: step.count }))} />
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="How applicants measure up" subtitle={data.hasCriteria ? "Each criterion across everyone scored against the current criteria" : "Add criteria to see this"}>
          {data.criteria.length ? (
            <>
              <ul className="m-0 mb-4 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-xs text-copy">{coverage.map((item) => <li key={item.key} className="flex items-center gap-1.5"><i className="size-2.5 rounded-[3px]" style={{ background: item.colour }} />{item.label}</li>)}</ul>
              <ul className="m-0 grid list-none gap-3 p-0">
                {data.criteria.map((criterion) => {
                  const total = criterion.met + criterion.partly + criterion.notMet + criterion.unknown;
                  return (
                    <li key={criterion.id}>
                      <div className="mb-1 flex items-center justify-between gap-3 text-[13px]"><span className="min-w-0 truncate text-ink">{criterion.label} <span className="text-[11px] uppercase tracking-[.05em] text-muted">· {criterion.kind === "must" ? "must" : "nice"}</span></span><span className="shrink-0 text-xs text-muted tabular-nums">{criterion.met}/{total} met</span></div>
                      <div className="flex h-2.5 gap-[2px] overflow-hidden rounded-full bg-[#ebf0ed]" title={coverage.map((item) => `${item.label}: ${criterion[item.key]}`).join(" · ")}>
                        {total > 0 && coverage.map((item) => criterion[item.key] > 0 && <i key={item.key} className="bar-grow block h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(criterion[item.key] / total) * 100}%`, background: item.colour }} />)}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : <p className="m-0 rounded-xl bg-[#f4f7f5] p-6 text-center text-sm text-muted">Nothing to show until this job says what it looks for.</p>}
        </Card>
        <Card title="Score spread" subtitle={data.scores.assessed ? `${data.scores.assessed} applicants scored` : "No one scored yet"}>
          <Rows caption="Applicants by match score" items={[...data.scores.buckets].reverse().map((bucket) => ({ key: `${bucket.from}`, label: `${bucket.from}–${bucket.to}%`, value: bucket.count }))} />
          <dl className="m-0 mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {([["strong", data.scores.recommendations.strong], ["possible", data.scores.recommendations.possible], ["unlikely", data.scores.recommendations.unlikely], ["not_enough_information", data.scores.recommendations.notEnoughInformation]] as const).map(([key, count]) => (
              <div key={key} className="rounded-xl bg-[#f4f7f5] px-3 py-2.5"><dt className="text-[11px] text-muted">{recommendationLook[key].label}</dt><dd className="m-0 mt-0.5 text-lg font-semibold text-ink tabular-nums">{count}</dd></div>
            ))}
          </dl>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)]">
        <Card title="Top matches" subtitle="Highest scores first · open one to see why">
          {data.ranked.length ? <RankedList items={data.ranked.slice(0, 5)} onOpen={onOpen} /> : <p className="m-0 rounded-xl bg-[#f4f7f5] p-6 text-center text-sm text-muted">Scored applicants will appear here, best first.</p>}
        </Card>
        <Card title="Where applicants come from" subtitle="Applicants, average match and hires by channel">
          {data.sources.length ? (
            <ul className="m-0 grid list-none gap-2 p-0">
              {data.sources.map((source) => (
                <li key={source.source} className="flex items-center justify-between gap-3 rounded-xl bg-[#f8faf9] px-3 py-2.5 text-[13px]">
                  <span className="min-w-0 truncate font-medium text-ink">{channelName(source.source)}</span>
                  <span className="flex shrink-0 gap-3 text-xs text-muted tabular-nums"><span><strong className="font-semibold text-ink">{source.count}</strong> applied</span><span>{source.averageScore !== undefined ? <><strong className="font-semibold text-ink">{source.averageScore}%</strong> avg</> : "unscored"}</span><span><strong className="font-semibold text-ink">{source.hired}</strong> hired</span></span>
                </li>
              ))}
            </ul>
          ) : <p className="m-0 rounded-xl bg-[#f4f7f5] p-6 text-center text-sm text-muted">No applications yet.</p>}
        </Card>
      </div>
    </div>
  );
}

function RankedList({ items, onOpen }: { items: Analysis["ranked"]; onOpen: (candidateId: string) => void }) {
  return (
    <ol className="stagger m-0 grid list-none gap-1.5 p-0">
      {items.map((item, index) => {
        const look = recommendationLook[item.recommendation];
        return (
          <li key={item.candidateId}>
            <button onClick={() => onOpen(item.candidateId)} className="grid w-full grid-cols-[22px_48px_1fr_auto] items-center gap-3 rounded-xl border border-transparent p-2.5 text-left transition-colors hover:border-line hover:bg-[#faf9f8]">
              <span className="text-center text-xs font-semibold text-muted tabular-nums">{index + 1}</span>
              <ScoreRing score={item.score} recommendation={item.recommendation} size={48} />
              <span className="min-w-0">
                <strong className="block truncate text-sm font-medium text-ink">{item.name}</strong>
                <span className="mt-0.5 line-clamp-1 block text-xs leading-5 text-muted">{item.summary || `${item.met} of ${item.total} criteria met`}</span>
              </span>
              <span className="flex flex-col items-end gap-1"><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${look.pill}`}>{look.label}</span><span className="text-[11px] text-muted">{stageName(item.stage)}{item.stale ? " · out of date" : ""}</span></span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function Ranked({ data, onOpen }: { data: Analysis; onOpen: (candidateId: string) => void }) {
  return (
    <Card title="Ranked applicants" subtitle={`${data.scores.assessed} scored${data.scores.unassessed ? ` · ${data.scores.unassessed} not scored yet` : ""}${data.scores.stale ? ` · ${data.scores.stale} out of date` : ""}`}>
      {data.ranked.length ? <RankedList items={data.ranked} onOpen={onOpen} /> : <p className="m-0 rounded-xl bg-[#f4f7f5] p-6 text-center text-sm text-muted">{data.hasCriteria ? "No one has been scored yet. Press “Score everyone again”." : "Add what this job looks for, and applicants are scored and ranked here."}</p>}
    </Card>
  );
}

// ── What the job looks for ──────────────────────────────────────────────────
type DraftCriterion = JobCriterion;
type DraftQuestion = JobQuestion;
const newId = () => crypto.randomUUID();

function CriteriaEditor({ jobId, onSaved }: { jobId: string; onSaved: () => void }) {
  const screening = useQuery({ queryKey: ["job-screening", jobId], queryFn: () => liveApi.jobScreening(jobId) });
  const [criteria, setCriteria] = useState<DraftCriterion[]>([]);
  const [questions, setQuestions] = useState<DraftQuestion[]>([]);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (screening.data && !dirty) { setCriteria(screening.data.criteria); setQuestions(screening.data.questions); } }, [screening.data, dirty]);
  const change = <T,>(setter: (update: (current: T[]) => T[]) => void) => (update: (current: T[]) => T[]) => { setter(update); setDirty(true); setMessage(null); };
  const editCriteria = change(setCriteria);
  const editQuestions = change(setQuestions);
  const musts = useMemo(() => criteria.filter((item) => item.kind === "must" && item.label.trim().length >= 3), [criteria]);

  const suggest = useMutation({
    mutationFn: () => liveApi.suggestJobScreening(jobId),
    onSuccess: (result) => {
      editCriteria((current) => [...current, ...result.criteria.filter((item) => !current.some((existing) => existing.label.toLowerCase() === item.label.toLowerCase()))]);
      editQuestions((current) => [...current, ...result.questions.filter((item) => !current.some((existing) => existing.prompt.toLowerCase() === item.prompt.toLowerCase()))]);
      setMessage({ tone: "ok", text: result.source === "ai" ? "Sage added its suggestions below. Change anything, then save." : "Added the standard checks for this kind of role. Change anything, then save." });
    },
    onError: (problem: Error) => setMessage({ tone: "error", text: problem.message }),
  });
  const save = useMutation({
    mutationFn: () => liveApi.saveJobScreening(jobId, {
      criteria: criteria.filter((item) => item.label.trim().length >= 3).map((item) => ({ id: item.id, label: item.label.trim(), kind: item.kind })),
      questions: questions.filter((item) => item.prompt.trim().length >= 5).map((item) => ({ ...item, prompt: item.prompt.trim(), criterionId: item.criterionId && musts.some((must) => must.id === item.criterionId) ? item.criterionId : undefined })),
    }),
    onSuccess: (result) => { setDirty(false); setCriteria(result.criteria); setQuestions(result.questions); setMessage({ tone: "ok", text: result.queued ? `Saved. Rescoring ${result.queued} ${result.queued === 1 ? "applicant" : "applicants"} against the new criteria.` : "Saved." }); onSaved(); },
    onError: (problem: Error) => setMessage({ tone: "error", text: problem.message }),
  });

  if (screening.isLoading) return <Skeleton className="h-64 rounded-2xl" />;
  if (screening.isError) return <p role="alert" className="rounded-2xl border border-danger/20 bg-danger/5 p-5 text-sm text-danger">{(screening.error as Error).message}</p>;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4">
        <p className="m-0 max-w-[70ch] text-[13px] leading-5 text-copy"><strong className="font-semibold text-ink">Must-haves</strong> carry most of the score, and missing one caps it. <strong className="font-semibold text-ink">Nice-to-haves</strong> lift it. A yes/no question can settle a must-have on the spot.</p>
        <span className="flex gap-2">
          <button className="secondary-button" disabled={suggest.isPending} onClick={() => suggest.mutate()}><Sparkles className={`size-4 text-brand-600 ${suggest.isPending ? "animate-pulse" : ""}`} />{suggest.isPending ? "Thinking…" : "Suggest with Sage"}</button>
          <button className="primary-button" disabled={save.isPending || !dirty} onClick={() => save.mutate()}><Save className="size-4" />{save.isPending ? "Saving…" : "Save and rescore"}</button>
        </span>
      </div>
      {message && <p role={message.tone === "error" ? "alert" : "status"} className={`m-0 flex items-center gap-2 rounded-xl p-3 text-[13px] ${message.tone === "error" ? "border border-danger/20 bg-danger/5 text-danger" : "bg-[#e3f5ec] text-[#16815e]"}`}>{message.tone === "ok" && <Check size={15} />}{message.text}</p>}

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Criteria" subtitle={`${criteria.filter((item) => item.kind === "must").length} must-haves · ${criteria.filter((item) => item.kind === "nice").length} nice-to-haves`} action={<button className="secondary-button" onClick={() => editCriteria((current) => [...current, { id: newId(), label: "", kind: "must" }])}><Plus size={15} />Add</button>}>
          {criteria.length === 0 ? <p className="m-0 rounded-xl bg-[#f4f7f5] p-6 text-center text-sm text-muted">No criteria yet. Add your own, or press “Suggest with Sage”.</p> : (
            <ul className="m-0 grid list-none gap-2 p-0">
              {criteria.map((criterion) => (
                <li key={criterion.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
                  <span className="flex rounded-lg bg-[#f1f4f2] p-0.5">{(["must", "nice"] as const).map((kind) => <button key={kind} onClick={() => editCriteria((current) => current.map((item) => item.id === criterion.id ? { ...item, kind } : item))} className={`rounded-md border-0 px-2 py-1 text-[11px] font-semibold ${criterion.kind === kind ? (kind === "must" ? "bg-brand-600 text-[#fff]" : "bg-white text-ink shadow-sm") : "bg-transparent text-muted"}`}>{kind === "must" ? "Must" : "Nice"}</button>)}</span>
                  <input value={criterion.label} maxLength={160} aria-label="Criterion" placeholder="e.g. Current first aid and CPR" onChange={(event) => editCriteria((current) => current.map((item) => item.id === criterion.id ? { ...item, label: event.target.value } : item))} className="workspace-field min-h-10!" />
                  <button aria-label={`Remove ${criterion.label || "criterion"}`} onClick={() => { editCriteria((current) => current.filter((item) => item.id !== criterion.id)); editQuestions((current) => current.map((item) => item.criterionId === criterion.id ? { ...item, criterionId: undefined, knockout: undefined } : item)); }} className="grid size-10 place-items-center rounded-lg border-0 bg-transparent text-muted hover:bg-[#fbe6ea] hover:text-[#c44d63]"><Trash2 size={15} /></button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Questions on the application form" subtitle="Shown on your careers page and the job board" action={<button className="secondary-button" onClick={() => editQuestions((current) => [...current, { id: newId(), prompt: "", kind: "yes_no", required: false }])}><Plus size={15} />Add</button>}>
          {questions.length === 0 ? <p className="m-0 rounded-xl bg-[#f4f7f5] p-6 text-center text-sm text-muted">No questions. Applicants just send their details and documents.</p> : (
            <ul className="m-0 grid list-none gap-3 p-0">
              {questions.map((question) => (
                <li key={question.id} className="grid gap-2 rounded-xl border border-line p-3">
                  <div className="grid grid-cols-[1fr_auto] gap-2">
                    <input value={question.prompt} maxLength={240} aria-label="Question" placeholder="e.g. Do you hold an NDIS Worker Screening Check?" onChange={(event) => editQuestions((current) => current.map((item) => item.id === question.id ? { ...item, prompt: event.target.value } : item))} className="workspace-field min-h-10!" />
                    <button aria-label="Remove question" onClick={() => editQuestions((current) => current.filter((item) => item.id !== question.id))} className="grid size-10 place-items-center rounded-lg border-0 bg-transparent text-muted hover:bg-[#fbe6ea] hover:text-[#c44d63]"><Trash2 size={15} /></button>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] text-copy">
                    <span className="flex rounded-lg bg-[#f1f4f2] p-0.5">{(["yes_no", "text"] as const).map((kind) => <button key={kind} onClick={() => editQuestions((current) => current.map((item) => item.id === question.id ? { ...item, kind, ...(kind === "text" ? { knockout: undefined, criterionId: undefined } : {}) } : item))} className={`rounded-md border-0 px-2 py-1 text-[11px] font-semibold ${question.kind === kind ? "bg-white text-ink shadow-sm" : "bg-transparent text-muted"}`}>{kind === "yes_no" ? "Yes / No" : "Written"}</button>)}</span>
                    <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={question.required || Boolean(question.knockout)} disabled={Boolean(question.knockout)} onChange={(event) => editQuestions((current) => current.map((item) => item.id === question.id ? { ...item, required: event.target.checked } : item))} className="accent-[var(--color-brand-600)]" />Required</label>
                    {question.kind === "yes_no" && musts.length > 0 && (
                      <label className="inline-flex items-center gap-1.5">Must answer “Yes” for
                        <select value={question.criterionId && question.knockout ? question.criterionId : ""} onChange={(event) => editQuestions((current) => current.map((item) => item.id === question.id ? { ...item, criterionId: event.target.value || undefined, knockout: event.target.value ? "yes" : undefined, required: event.target.value ? true : item.required } : item))} className="workspace-field min-h-8! py-0! text-[12.5px]!">
                          <option value="">no must-have (just asked)</option>
                          {musts.map((must) => <option key={must.id} value={must.id}>{must.label}</option>)}
                        </select>
                      </label>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <p className="m-0 flex items-center gap-1.5 text-[12px] text-muted"><CalendarDays size={13} />{screening.data?.updatedAt ? `Last saved ${new Date(screening.data.updatedAt).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}.` : "Not saved yet."} {screening.data?.aiAvailable ? "Sage reads each application’s resume, cover letter and answers to score it." : "Sage is switched off: scores come from the yes/no answers only."}</p>
    </div>
  );
}
