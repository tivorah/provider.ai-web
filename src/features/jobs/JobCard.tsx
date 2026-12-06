import { ArrowRight, BriefcaseBusiness, Clock3, MapPin } from "lucide-react";
import { Skeleton } from "../../components/Skeleton";
import type { PublicJob } from "../../liveApi";

const posted = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short" });
export const workLabel = (value: string) => value.replace(/[-_]/g, " ").replace(/^\w/, (letter) => letter.toUpperCase());
/** Two letters for a business "logo" tile, from the first two words of its name. */
export const logoLetters = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join("").toUpperCase() || "·";

/** A business's logo tile. Businesses do not upload artwork yet, so it is drawn from their initials. */
export function BusinessLogo({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const box = size === "lg" ? "size-16 rounded-2xl text-[20px]" : size === "sm" ? "size-9 rounded-xl text-[12px]" : "size-11 rounded-xl text-[14px]";
  return <span aria-hidden className={`grid shrink-0 place-items-center bg-brand-600 font-semibold tracking-[-.02em] text-[#fff] ${box}`}>{logoLetters(name)}</span>;
}

/**
 * One role, as shown on the job board and on a business's careers page. The whole card opens the role;
 * when `organisation` is given, its name is a separate link to that business's own page.
 */
export function JobCard({ job, onOpen, organisation }: { job: PublicJob; onOpen: () => void; organisation?: { name: string; slug: string } }) {
  return (
    <article className="feature-card group relative flex h-full flex-col rounded-[22px] border border-line bg-white p-5 sm:p-6">
      {organisation && <a href={`#/careers/${organisation.slug}`} title={`All roles at ${organisation.name}`} className="relative z-[1] flex w-fit max-w-full items-center gap-2.5 text-[13px] font-medium text-copy no-underline hover:text-ink"><BusinessLogo name={organisation.name} size="sm" /><span className="truncate underline-offset-2 hover:underline">{organisation.name}</span></a>}
      <h3 className={`m-0 ${organisation ? "mt-4" : ""}`}><button type="button" onClick={onOpen} className="border-0 bg-transparent p-0 text-left text-[20px] font-semibold leading-tight tracking-[-.02em] text-ink after:absolute after:inset-0 after:rounded-[22px] sm:text-[21px]">{job.title}</button></h3>
      <p className="m-0 mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13.5px] text-muted"><span className="inline-flex items-center gap-1.5"><MapPin size={14} />{job.location}</span><span className="inline-flex items-center gap-1.5"><BriefcaseBusiness size={14} />{workLabel(job.employmentType)}</span><span className="inline-flex items-center gap-1.5"><Clock3 size={14} />{posted.format(new Date(job.postedAt))}</span></p>
      <p className="m-0 mt-3 line-clamp-2 text-[14px] leading-6 text-copy">{job.description.split("\n")[0]}</p>
      <span aria-hidden className="mt-auto inline-flex items-center gap-2 pt-5 text-[15px] font-medium text-ink">View and apply<span className="grid size-7 place-items-center rounded-full border-[1.5px] border-brand-700 transition-all group-hover:translate-x-1 group-hover:bg-brand-700 group-hover:text-[#fff]"><ArrowRight size={15} /></span></span>
    </article>
  );
}

/** The outline of a job card while roles are loading. Same size as the real card, so nothing jumps. */
export function JobCardSkeleton({ organisation = false }: { organisation?: boolean }) {
  return (
    <div className="flex h-full flex-col rounded-[22px] border border-line bg-white p-5 sm:p-6">
      {organisation && <div className="mb-4 flex items-center gap-2.5"><Skeleton className="size-9 rounded-xl" /><Skeleton className="h-3.5 w-32" /></div>}
      <Skeleton className="h-6 w-3/4" /><Skeleton className="mt-3 h-3.5 w-2/3" /><Skeleton className="mt-4 h-3.5 w-full" /><Skeleton className="mt-2 h-3.5 w-4/5" /><Skeleton className="mt-6 h-7 w-36 rounded-full" />
    </div>
  );
}
export const jobGrid = "grid gap-4 md:grid-cols-2 xl:grid-cols-3";
export const careersWidth = "mx-auto w-full max-w-[1240px] px-4 sm:px-10";
const page = careersWidth;

/** The careers page while it loads: the same header, banner and card grid as the real page, in outline. */
export function CareersSkeleton({ embedded = false }: { embedded?: boolean }) {
  return (
    <div role="status" aria-label="Loading open roles" aria-busy="true" className={`font-sans ${embedded ? "bg-transparent pt-4" : "min-h-dvh bg-canvas"}`}>
      <span className="sr-only">Loading…</span>
      {!embedded && <div className={`${page} flex h-[76px] items-center justify-between gap-4`}><div className="flex items-center gap-3"><Skeleton className="size-11 rounded-xl" /><Skeleton className="h-5 w-40" /></div><Skeleton className="h-10 w-36 rounded-full" /></div>}
      <div className={`${page} pb-20`}>
        <div className="sage-dark grid gap-4 rounded-[28px] px-7 py-10 sm:px-12 sm:py-14"><span className="size-16 rounded-2xl bg-[#fff]/10" /><span className="h-3 w-24 rounded bg-[#fff]/10" /><span className="h-10 w-[min(420px,80%)] rounded-lg bg-[#fff]/10" /><span className="h-4 w-[min(360px,70%)] rounded bg-[#fff]/10" /></div>
        <Skeleton className="mt-5 h-12 max-w-[560px] rounded-xl" />
        <div className={`mt-5 ${jobGrid}`}>{Array.from({ length: 6 }, (_, index) => <JobCardSkeleton key={index} />)}</div>
      </div>
    </div>
  );
}
