import { Skeleton, SummarySkeleton, TableSkeleton } from "../../../components/Skeleton";

/** Mirrors the Home layout: greeting banner + coverage card, headline numbers, then the two work columns. */
export function DashboardSkeleton() {
  return <section className="pinned-workspace-page grid gap-4" role="status" aria-label="Loading overview" aria-busy="true">
    <span className="sr-only">Loading your overview…</span>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,1fr)]">
      <div className="grid min-h-[264px] content-between gap-8 rounded-[22px] border border-line bg-white p-8"><div className="grid gap-4"><Skeleton className="h-6 w-40 rounded-full" /><Skeleton className="h-10 w-3/5" /><Skeleton className="h-4 w-4/5" /></div><div className="grid gap-3"><Skeleton className="h-12 w-full max-w-[640px] rounded-xl" /><div className="flex gap-2"><Skeleton className="h-7 w-44 rounded-full" /><Skeleton className="h-7 w-52 rounded-full" /></div></div></div>
      <div className="grid content-between gap-5 rounded-[22px] border border-line bg-white p-6"><div className="grid gap-2"><Skeleton className="h-4 w-32" /><Skeleton className="h-3 w-44" /></div><div className="flex items-center gap-6"><Skeleton className="size-[156px] shrink-0 rounded-full" /><div className="grid flex-1 gap-3"><Skeleton className="h-16 rounded-xl" /><Skeleton className="h-16 rounded-xl" /></div></div><Skeleton className="h-3.5 w-48" /></div>
    </div>
    <div className="[&>.summary-grid]:mb-0"><SummarySkeleton /></div>
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,1fr)]">
      <div className="grid gap-4"><Skeleton className="h-64 rounded-2xl" /><TableSkeleton rows={4} columns={3} label="Loading today’s roster" /></div>
      <div className="grid gap-4"><Skeleton className="h-64 rounded-2xl" /><Skeleton className="h-44 rounded-2xl" /></div>
    </div>
  </section>;
}
