import { useQuery } from "@tanstack/react-query";
import { AssistedTextarea } from "../components/AssistedTextarea";
import { ArrowLeft, ArrowRight, BriefcaseBusiness, Clock3, FileText, MapPin, Search, Upload, Zap } from "lucide-react";
import { useMemo, useRef, useState, type FormEvent, type CSSProperties } from "react";
import { api, isMockMode } from "../api";
import { Skeleton } from "../components/Skeleton";
import { BusinessLogo, CareersSkeleton, JobCard, careersWidth, jobGrid } from "../features/jobs/JobCard";
import { ApiError, liveApi, type PublicJob } from "../liveApi";
import type { ApplySettings } from "../types";

const posted = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric" });
const label = (value: string) => value.replace(/[-_]/g, " ").replace(/^\w/, (letter) => letter.toUpperCase());

/** In the demo workspace there is no public API, so the page reads the demo jobs instead. */
async function loadCareers(slug: string, jobId?: string) {
  if (!isMockMode) return liveApi.publicCareers(slug, jobId);
  const jobs = await api.jobs();
  return { organisation: { name: "Harbour Care", slug }, jobs: jobs.filter((job) => job.status === "open").map((job) => ({ id: job.id, title: job.title, location: job.location, employmentType: job.employmentType, description: job.description, postedAt: job.createdAt })) };
}

/** Public careers page for one organisation: open roles and an application form. No sign-in. */
const page = careersWidth;
const stateNames = ["NSW", "VIC", "QLD", "SA", "WA", "TAS", "NT", "ACT"];
const typeWords: [string, string][] = [["casual", "Casual"], ["part", "Part-time"], ["full", "Full-time"], ["contract", "Contract"]];

/** One business's own careers page: its name and logo, every open role, and the application form. */
export function Careers({ slug, embedded = false }: { slug: string; embedded?: boolean }) {
  // A link to one role (#/careers/<slug>?job=<id>, used by Indeed and the job's public page) opens it straight away.
  const [linkedJob] = useState(() => /[?&]job=([0-9a-f-]{36})\b/i.exec(window.location.hash)?.[1]);
  const careers = useQuery({ queryKey: ["careers", slug, linkedJob], queryFn: () => loadCareers(slug, linkedJob), retry: false });
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [openId, setOpenId] = useState<string | null>(linkedJob ?? null);
  const jobs = careers.data?.jobs ?? [];
  const visible = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return jobs.filter((job) => (!type || job.employmentType.toLowerCase().includes(type)) && words.every((word) => `${job.title} ${job.location} ${job.employmentType} ${job.description}`.toLowerCase().includes(word)));
  }, [jobs, query, type]);
  const open = jobs.find((job) => job.id === openId);
  const name = careers.data?.organisation.name;
  const places = useMemo(() => stateNames.filter((state) => jobs.some((job) => new RegExp(`\\b${state}\\b`, "i").test(job.location))), [jobs]);
  const types = typeWords.filter(([word]) => jobs.some((job) => job.employmentType.toLowerCase().includes(word)));

  if (careers.isLoading) return <CareersSkeleton embedded={embedded} />;
  return (
    <div className={`font-sans text-ink ${embedded ? "bg-transparent pt-4" : "min-h-dvh bg-canvas"}`}>
      {!embedded && <header className={`${page} flex h-[76px] items-center justify-between gap-4`}>
        <a href={`#/careers/${slug}`} onClick={() => setOpenId(null)} className="inline-flex min-w-0 items-center gap-3 text-ink no-underline"><BusinessLogo name={name ?? "Careers"} /><span className="truncate text-[18px] font-semibold tracking-[-.03em]">{name ?? "Careers"}</span></a>
        <a href="#/jobs" className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border border-line bg-white px-4 text-[13.5px] font-medium text-ink no-underline transition-colors hover:border-[#c3ccc7]"><span className="max-sm:hidden">Jobs from all providers</span><span className="sm:hidden">All jobs</span><ArrowRight size={15} /></a>
      </header>}

      <main className={`${page} pb-20`}>
        {careers.isError || !careers.data ? (
          <div className="grid place-items-center gap-3 rounded-[24px] border border-line bg-white px-6 py-20 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-[#f4f7f5] text-muted"><BriefcaseBusiness className="size-5" /></span>
            <h1 className="text-[24px]! font-semibold!">This careers page isn’t available</h1>
            <p className="m-0 max-w-[44ch] text-[15px] text-muted">The link may be out of date. Check with the organisation for their current careers page.</p>
            <a href="#/jobs" className="secondary-button mt-2 no-underline">Browse jobs from all providers</a>
          </div>
        ) : open ? (
          <Role job={open} slug={slug} organisation={name!} onBack={() => setOpenId(null)} />
        ) : (
          <>
            <section className="sage-dark stagger rounded-[28px] px-7 py-10 text-[#fff] sm:px-12 sm:py-14">
              <BusinessLogo name={name!} size="lg" />
              <p className="m-0 mt-6 text-[13px] font-semibold uppercase tracking-[.14em] text-accent-300">Careers at {name}</p>
              <h1 className="mt-3 max-w-[18ch] text-[clamp(34px,5vw,64px)]! font-semibold! leading-[1.02]! tracking-[-.05em]! [color:#fff]!">Work with <span className="text-brand-400">{name}.</span></h1>
              <p className="m-0 mt-4 max-w-[52ch] text-[17px] leading-7 text-[#fff]/75">{jobs.length ? `${jobs.length} open ${jobs.length === 1 ? "role" : "roles"}. Find one that fits and apply in a couple of minutes.` : "There are no open roles right now. Check back soon."}</p>
              {(places.length > 0 || types.length > 0) && <p className="m-0 mt-6 flex flex-wrap gap-2 text-[13px]">{places.map((place) => <span key={place} className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-[#fff]/15 bg-[#fff]/[.07] px-3 text-[#fff]/85"><MapPin size={13} />{place}</span>)}{types.map(([word, text]) => <span key={word} className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-[#fff]/15 bg-[#fff]/[.07] px-3 text-[#fff]/85"><BriefcaseBusiness size={13} />{text}</span>)}</p>}
            </section>

            {jobs.length > 0 && (
              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <label className="flex h-12 min-w-[min(100%,280px)] flex-1 items-center gap-2.5 rounded-xl border border-[#d5dcd8] bg-white px-3.5 sm:max-w-[560px]">
                  <Search className="size-[18px] shrink-0 text-muted" />
                  <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search roles by title or location" aria-label="Search roles" className="min-w-0 flex-1 border-0 bg-transparent text-[16px] outline-0 sm:text-[15px]" />
                </label>
                {types.length > 1 && <div className="flex gap-2 overflow-x-auto" role="group" aria-label="Work type">{[["", "All"], ...types].map(([word, text]) => <button key={word || "all"} type="button" aria-pressed={type === word} onClick={() => setType(word)} className={`inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-[14px] font-medium transition-colors ${type === word ? "border-pine-900 bg-pine-900 text-[#fff]" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>{text}</button>)}</div>}
                <p className="m-0 ml-auto text-[14px] text-muted" aria-live="polite">{visible.length} of {jobs.length} {jobs.length === 1 ? "role" : "roles"}</p>
              </div>
            )}

            <ul className={`stagger m-0 mt-4 list-none p-0 ${jobGrid}`}>
              {visible.map((job) => <li key={job.id}><JobCard job={job} onOpen={() => { setOpenId(job.id); window.scrollTo({ top: 0 }); }} /></li>)}
            </ul>
            {jobs.length > 0 && visible.length === 0 && <div className="mt-2 grid place-items-center gap-3 rounded-[22px] border border-line bg-white px-6 py-14 text-center"><strong className="text-[17px] font-semibold text-ink">No roles match that search</strong><button className="secondary-button min-h-11!" onClick={() => { setQuery(""); setType(""); }}>Show all roles</button></div>}
          </>
        )}
      </main>
      {!embedded && <footer className={`${page} flex flex-wrap items-center justify-between gap-3 border-t border-line py-6 text-[13px] text-muted`}><span>Recruitment powered by VivaWorkbench</span><a href="#/jobs" className="text-ink">See jobs from all providers</a></footer>}
    </div>
  );
}

const Need = ({ required }: { required: boolean }) => <span className={`ml-1 text-[11.5px] font-medium ${required ? "text-ink" : "text-muted"}`}>{required ? "Required" : "Optional"}</span>;
const fileSize = (bytes: number) => (bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** Choose one file (PDF, Word or text, up to 5 MB). Shows the chosen file with a way to remove it. */
function FilePick({ label, hideLabel = false, required, file, onChange, problem }: { label: string; hideLabel?: boolean; required: boolean; file: File | null; onChange: (file: File | null) => void; problem?: string }) {
  const [refused, setRefused] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const choose = (picked: File | undefined) => {
    setRefused("");
    if (!picked) return;
    if (!/\.(pdf|docx?|txt)$/i.test(picked.name)) return setRefused("Choose a PDF, Word document or text file.");
    if (picked.size > 5 * 1024 * 1024) return setRefused("That file is larger than 5 MB.");
    onChange(picked);
  };
  return (
    <div className="grid gap-1.5">
      {!hideLabel && <span className="text-[12.5px] font-semibold text-ink">{label} <Need required={required} /></span>}
      <input ref={input} type="file" accept=".pdf,.doc,.docx,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain" className="sr-only" aria-label={label} onChange={(event) => { choose(event.target.files?.[0]); event.target.value = ""; }} />
      {file ? (
        <div className="pop-in flex items-center gap-3 rounded-xl border border-[#dfe4e1] bg-[#f4f6f5] px-3.5 py-2.5"><FileText className="size-5 shrink-0 text-ink" /><span className="min-w-0 flex-1 leading-4"><strong className="block truncate text-[13.5px] font-semibold text-ink">{file.name}</strong><span className="text-[12px] text-muted">{fileSize(file.size)}</span></span><button type="button" onClick={() => onChange(null)} className="min-h-9 rounded-lg border-0 bg-transparent px-2 text-[12.5px] font-medium text-ink underline">Remove</button></div>
      ) : (
        <button type="button" onClick={() => input.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); choose(event.dataTransfer.files?.[0]); }} className="flex min-h-[68px] items-center gap-3 rounded-xl border border-dashed border-[#c3ccc7] bg-white px-3.5 text-left transition-colors hover:border-[#aab3ae] hover:bg-[#f4f6f5]"><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#f1f5f3] text-muted"><Upload className="size-[18px]" /></span><span className="leading-4"><strong className="block text-[13.5px] font-semibold text-ink">Choose a file or drop it here</strong><span className="text-[12px] text-muted">PDF or Word, up to 5 MB</span></span></button>
      )}
      {(refused || problem) && <span role="alert" className="text-[12.5px] font-medium text-danger">{refused || problem}</span>}
    </div>
  );
}

export function Role({ job, slug, organisation, onBack, backLabel }: { job: PublicJob; slug: string; organisation: string; onBack: () => void; backLabel?: string }) {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // What this employer asks for. Jobs from before this setting existed ask for nothing extra to be attached.
  const asks: ApplySettings = job.apply ?? { resume: "optional", coverLetter: "optional" };
  const [resume, setResume] = useState<File | null>(null);
  const [letterFile, setLetterFile] = useState<File | null>(null);
  const [letterMode, setLetterMode] = useState<"write" | "file">("write");
  const [fieldProblems, setFieldProblems] = useState<Record<string, string>>({});
  // The employer's own questions; yes/no answers are buttons, written ones a text box.
  const questions = job.questions ?? [];
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(""); setFieldProblems({});
    const form = new FormData(event.currentTarget);
    const text = (name: string) => form.get(name)?.toString().trim() ?? "";
    const missing: Record<string, string> = {};
    if (asks.resume === "required" && !resume) missing.resume = "Attach your resume to apply for this role.";
    if (asks.coverLetter === "required" && (letterMode === "file" ? !letterFile : text("coverLetter").length < 20)) missing.coverLetter = letterMode === "file" ? "Attach your cover letter, or switch to writing it." : "Write a cover letter of at least a few sentences.";
    const unanswered = questions.filter((question) => question.required && !(answers[question.id] ?? "").trim());
    if (unanswered.length) missing.answers = `Answer: ${unanswered.map((question) => question.prompt).join(" · ")}`;
    if (Object.keys(missing).length) { setFieldProblems(missing); return; }
    const answerList = questions.flatMap((question) => (answers[question.id] ?? "").trim() ? [{ questionId: question.id, answer: answers[question.id]!.trim() }] : []);
    setBusy(true);
    try {
      if (isMockMode) await api.createCandidate({ jobId: job.id, firstName: text("firstName"), lastName: text("lastName"), email: text("email"), phone: text("phone") || undefined, location: text("location"), score: 0, source: "careers", notes: text("coverLetter") || undefined });
      else {
        // Only what was asked for is sent, and only the cover letter in the form the person chose.
        const send = new FormData();
        for (const name of ["firstName", "lastName", "email", "phone", "location", "website"]) if (text(name) || name === "website") send.set(name, text(name));
        if (answerList.length) send.set("answers", JSON.stringify(answerList));
        if (asks.resume !== "off" && resume) send.set("resume", resume);
        if (asks.coverLetter !== "off") { if (letterMode === "file" && letterFile) send.set("coverLetterFile", letterFile); else if (text("coverLetter")) send.set("coverLetter", text("coverLetter")); }
        await liveApi.applyToJobForm(slug, job.id, send);
      }
      setSent(true);
    } catch (problem) {
      if (problem instanceof ApiError && problem.fields) setFieldProblems(Object.fromEntries(Object.entries(problem.fields).map(([name, messages]) => [name === "coverLetterFile" ? "coverLetter" : name, messages[0] ?? ""])));
      setError(problem instanceof ApiError ? problem.message : "We couldn’t send your application. Please try again.");
    } finally { setBusy(false); }
  };
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(340px,1fr)]">
      <article className="rounded-[24px] border border-line bg-white p-7 sm:p-9">
        <button onClick={onBack} className="mb-4 inline-flex min-h-11 items-center gap-2 border-0 bg-transparent p-0 text-[14px] font-medium text-ink"><ArrowLeft size={16} />{backLabel ?? `All roles at ${organisation}`}</button>
        <h1 className="text-[clamp(28px,3.4vw,40px)]! font-semibold! leading-[1.08]! tracking-[-.04em]!">{job.title}</h1>
        <p className="m-0 mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-muted"><span className="inline-flex items-center gap-1.5"><MapPin size={15} />{job.location}</span><span className="inline-flex items-center gap-1.5"><BriefcaseBusiness size={15} />{label(job.employmentType)}</span><span className="inline-flex items-center gap-1.5"><Clock3 size={15} />Posted {posted.format(new Date(job.postedAt))}</span></p>
        <button type="button" onClick={() => document.getElementById("apply")?.scrollIntoView({ behavior: "smooth" })} className="primary-button mt-5 min-h-12! w-full justify-center text-[15px]! lg:hidden">Apply for this role<ArrowRight size={16} /></button>
        <h2 className="mb-2 mt-8 text-[15px]! font-semibold!">About the role</h2>
        <p className="m-0 whitespace-pre-line text-[15px] leading-7 text-copy">{job.description}</p>
      </article>

      <aside id="apply" className="scroll-mt-24 rounded-[24px] border border-line bg-white p-6 sm:p-7 lg:sticky lg:top-24">
        {sent ? (
          <div className="grid justify-items-center gap-3 py-8 text-center">
            <span className="confetti relative grid size-16 place-items-center" aria-hidden>
              {[["-46px", "#e2560b", "-200deg"], ["-24px", "#1a80c4", "160deg"], ["0px", "#16815e", "260deg"], ["26px", "#f5a623", "-140deg"], ["48px", "#e2560b", "220deg"]].map(([dx, colour, spin], index) => <i key={index} className="absolute left-1/2 top-1/2 block h-2.5 w-1.5 rounded-[2px] opacity-0" style={{ background: colour, "--dx": dx, "--spin": spin } as CSSProperties} />)}
              <svg viewBox="0 0 56 56" className="size-16"><circle cx="28" cy="28" r="24" fill="#e3f5ec" /><circle className="tick-circle" cx="28" cy="28" r="24" fill="none" stroke="#16815e" strokeWidth="2.5" strokeLinecap="round" transform="rotate(-90 28 28)" /><path className="tick-mark" d="M18 29l7 7 13-15" fill="none" stroke="#16815e" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </span>
            <h2 className="m-0 text-[20px]! font-semibold!">Application sent</h2>
            <p className="m-0 max-w-[32ch] text-[14px] leading-6 text-muted">Thanks for applying. {organisation} has your details and will be in touch if there’s a fit.</p>
            <button onClick={onBack} className="secondary-button mt-2">See other roles</button>
          </div>
        ) : (
          <form onSubmit={submit} className="grid gap-4 max-sm:[&_input]:text-[16px]! max-sm:[&_textarea]:text-[16px]! max-sm:[&_input]:min-h-12">
            <div><h2 className="m-0 text-[18px]! font-semibold!">Apply for this role</h2><p className="m-0 mt-1 text-[13px] text-muted">Your details go straight to {organisation}.</p></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">First name<input className="workspace-field" name="firstName" required maxLength={80} autoComplete="given-name" /></label>
              <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">Last name<input className="workspace-field" name="lastName" required maxLength={80} autoComplete="family-name" /></label>
            </div>
            <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">Email<input className="workspace-field" name="email" type="email" required maxLength={254} autoComplete="email" /></label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">Phone<input className="workspace-field" name="phone" type="tel" maxLength={40} autoComplete="tel" placeholder="Optional" /></label>
              <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">Suburb<input className="workspace-field" name="location" required minLength={2} maxLength={120} placeholder="e.g. Ryde, NSW" /></label>
            </div>
            {questions.length > 0 && (
              <fieldset className="m-0 grid gap-3 rounded-2xl border border-line bg-canvas p-4">
                <legend className="px-1 text-[12.5px] font-semibold text-ink">A few questions from {organisation}</legend>
                {questions.map((question) => (
                  <div key={question.id} className="grid gap-1.5">
                    <span className="text-[13px] leading-5 text-ink">{question.prompt} <Need required={question.required} /></span>
                    {question.kind === "yes_no" ? (
                      <span role="radiogroup" aria-label={question.prompt} className="flex gap-2">
                        {(["yes", "no"] as const).map((value) => (
                          <button key={value} type="button" role="radio" aria-checked={answers[question.id] === value} onClick={() => setAnswers((current) => ({ ...current, [question.id]: value }))}
                            className={`min-h-10 flex-1 rounded-xl border text-[13.5px] font-semibold transition-colors ${answers[question.id] === value ? "border-brand-500 bg-[#f4f6f5] text-ink" : "border-line bg-white text-copy hover:border-[#dfe4e1]"}`}>{value === "yes" ? "Yes" : "No"}</button>
                        ))}
                      </span>
                    ) : (
                      <textarea aria-label={question.prompt} rows={2} maxLength={800} value={answers[question.id] ?? ""} onChange={(event) => setAnswers((current) => ({ ...current, [question.id]: event.target.value }))} className="workspace-field min-h-16 py-2 leading-6" />
                    )}
                  </div>
                ))}
                {fieldProblems.answers && <span role="alert" className="text-[12.5px] font-medium text-danger">{fieldProblems.answers}</span>}
              </fieldset>
            )}
            {asks.resume !== "off" && <FilePick label="Resume" required={asks.resume === "required"} file={resume} onChange={setResume} problem={fieldProblems.resume} />}
            {asks.coverLetter !== "off" && (
              <div className="grid gap-1.5">
                <span className="flex items-center justify-between gap-3 text-[12.5px] font-semibold text-ink"><span>Cover letter <Need required={asks.coverLetter === "required"} /></span>
                  <span className="inline-flex rounded-lg border border-line bg-white p-0.5 text-[12px] font-medium" role="group" aria-label="How to add your cover letter">{([["write", "Write it"], ["file", "Attach a file"]] as const).map(([mode, text]) => <button key={mode} type="button" aria-pressed={letterMode === mode} onClick={() => setLetterMode(mode)} className={`min-h-8 rounded-md px-2.5 transition-colors ${letterMode === mode ? "bg-pine-900 text-[#fff]" : "text-copy"}`}>{text}</button>)}</span></span>
                {letterMode === "write"
                  ? <AssistedTextarea tidy={false} aria-label="Cover letter" className="workspace-field min-h-32 py-2.5 leading-6" name="coverLetter" maxLength={5000} required={asks.coverLetter === "required"} minLength={asks.coverLetter === "required" ? 20 : undefined} placeholder="Tell them why this role, and what you would bring." />
                  : <FilePick label="Cover letter file" hideLabel required={asks.coverLetter === "required"} file={letterFile} onChange={setLetterFile} />}
                {fieldProblems.coverLetter && <span role="alert" className="text-[12.5px] font-medium text-danger">{fieldProblems.coverLetter}</span>}
              </div>
            )}
            {asks.resume === "off" && asks.coverLetter === "off" && <p className="m-0 inline-flex items-center gap-2 rounded-xl bg-[#e3f5ec] px-3.5 py-2.5 text-[13px] font-medium text-[#16815e]"><Zap size={15} />Easy apply: no resume or cover letter needed.</p>}
            {/* Honeypot for bots: hidden from people and assistive technology. */}
            <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
            {error && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] text-danger">{error}</p>}
            <button className="primary-button min-h-12! text-[15px]!" disabled={busy}>{busy ? "Sending…" : "Send application"}<ArrowRight size={17} /></button>
          </form>
        )}
      </aside>
    </div>
  );
}
