import { useLayoutEffect } from "react";

/* Every shimmer runs on one shared clock (start time 0 on the page timeline), so when one placeholder replaces
   another — the pre-load outline, the workspace outline, then a page outline — the sweep carries on where it was
   instead of restarting and reading as a second, separate shimmer. One sync per frame however many mount. */
let syncQueued = false;
function syncShimmers() {
  if (syncQueued || typeof document === "undefined" || !document.getAnimations) return;
  syncQueued = true;
  requestAnimationFrame(() => {
    syncQueued = false;
    for (const animation of document.getAnimations()) {
      const name = (animation as Animation & { animationName?: string }).animationName;
      if (name === "provider-shimmer" || name === "pre-shimmer") animation.startTime = 0;
    }
  });
}

/** Shimmer placeholders shown while workspace data loads. */
export function Skeleton({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  useLayoutEffect(syncShimmers, []);
  return <span aria-hidden className={`shimmer block rounded-md ${className}`} style={style} />;
}

/** A still placeholder block, for chrome that should not shimmer (the sidebar). */
function Block({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`block rounded-md bg-[#eef2f0] ${className}`} />;
}

function Status({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  return <div role="status" aria-label={label} aria-busy="true" className={className}><span className="sr-only">{label}…</span>{children}</div>;
}

export function HeaderSkeleton({ action = true }: { action?: boolean }) {
  return <div className="mb-6 flex items-end justify-between gap-6 max-md:flex-col max-md:items-start">
    <div className="grid gap-2.5"><Skeleton className="h-3.5 w-28" /><Skeleton className="h-8 w-64" /><Skeleton className="h-4 w-[min(420px,80vw)]" /></div>
    {action && <Skeleton className="h-9 w-32 rounded-lg" />}
  </div>;
}

export function SummarySkeleton({ count = 4 }: { count?: number }) {
  return <div className="summary-grid">{Array.from({ length: count }, (_, index) => <div key={index} className="summary-card grid gap-3"><div className="flex justify-between"><Skeleton className="h-3.5 w-24" /><Skeleton className="size-8 rounded-lg" /></div><Skeleton className="h-7 w-20" /><Skeleton className="h-3 w-32" /></div>)}</div>;
}

export function TableSkeleton({ rows = 6, columns = 5, label = "Loading records" }: { rows?: number; columns?: number; label?: string }) {
  return <Status label={label} className="table-panel">
    <div className="flex items-center justify-between gap-3 border-b border-line p-3"><Skeleton className="h-8 w-56 rounded-lg" /><Skeleton className="h-8 w-28 rounded-lg" /></div>
    <div className="grid gap-4 bg-[#fbfcfb] px-4 py-3" style={{ gridTemplateColumns: `1.6fr repeat(${columns - 1}, 1fr)` }}>{Array.from({ length: columns }, (_, index) => <Skeleton key={index} className="h-2.5 w-16" />)}</div>
    {Array.from({ length: rows }, (_, row) => <div key={row} className="grid items-center gap-4 border-t border-[#ecf0ed] px-4 py-3.5" style={{ gridTemplateColumns: `1.6fr repeat(${columns - 1}, 1fr)` }}>
      <div className="flex items-center gap-3"><Skeleton className="size-9 shrink-0 rounded-lg" /><div className="grid flex-1 gap-1.5"><Skeleton className="h-3.5 w-3/5" /><Skeleton className="h-2.5 w-2/5" /></div></div>
      {Array.from({ length: columns - 1 }, (_, column) => <div key={column} className="grid gap-1.5"><Skeleton className={`h-3 ${(row + column) % 3 === 0 ? "w-3/4" : "w-1/2"}`} /><Skeleton className="h-2.5 w-1/3" /></div>)}
    </div>)}
  </Status>;
}

export function BoardSkeleton({ columns = 4, label = "Loading board" }: { columns?: number; label?: string }) {
  return <Status label={label} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: columns }, (_, column) => <div key={column} className="grid content-start gap-3 rounded-xl border border-line bg-[#f7f7f3] p-3">
    <div className="flex items-center gap-2"><Skeleton className="size-2.5 rounded-full" /><Skeleton className="h-3.5 w-20" /></div>
    {Array.from({ length: 2 + (column % 2) }, (_, card) => <div key={card} className="grid gap-2.5 rounded-lg border border-line bg-white p-3"><div className="flex items-center gap-2.5"><Skeleton className="size-8 rounded-full" /><div className="grid flex-1 gap-1.5"><Skeleton className="h-3.5 w-3/4" /><Skeleton className="h-2.5 w-1/2" /></div></div><Skeleton className="h-2.5 w-2/3" /><Skeleton className="h-5 w-20 rounded-full" /></div>)}
  </div>)}</Status>;
}

/** Full-height stand-in for the roster board: seven day columns across a working day, sized like the real grid. */
export function RosterSkeleton({ label = "Loading roster" }: { label?: string }) {
  const ROW = 56; const HOURS = 13; // 06:00–19:00, the same rhythm as the board
  // [day, start row, rows] — a believable spread so the shimmer reads as a roster, not a grid of boxes.
  const blocks = [[0, 1, 3], [0, 5.5, 2.5], [0, 9.5, 2.5], [1, 3, 3], [1, 7, 4], [2, 1, 3], [2, 5.5, 2.5], [2, 9.5, 2.5], [3, 3, 3], [3, 7, 4], [4, 1, 3], [4, 5.5, 2.5], [4, 9.5, 2.5], [5, 3, 3], [6, 7, 2.5]];
  const columns = "grid-cols-[56px_repeat(7,minmax(0,1fr))]";
  return <Status label={label} className="flex min-h-[calc(100dvh-250px)] flex-col overflow-hidden rounded-xl border border-line bg-white">
    <div className={`grid ${columns} border-b border-line`}><span className="px-2 py-4"><Skeleton className="h-2.5 w-8" /></span>{Array.from({ length: 7 }, (_, day) => <div key={day} className="flex items-center justify-center gap-2 border-l border-[#ecf0ed] px-3 py-4"><Skeleton className="h-3.5 w-9" /><Skeleton className="h-3.5 w-5" /></div>)}</div>
    <div className={`relative grid flex-1 ${columns}`} style={{ minHeight: HOURS * ROW }}>
      <div>{Array.from({ length: HOURS }, (_, hour) => <div key={hour} className="border-b border-[#f6f8f7] px-2 pt-2" style={{ height: ROW }}><Skeleton className="h-2.5 w-9" /></div>)}</div>
      {Array.from({ length: 7 }, (_, day) => <div key={day} className="relative border-l border-[#ecf0ed]" style={{ backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${ROW - 1}px, #f6f8f7 ${ROW - 1}px, #f6f8f7 ${ROW}px)` }}>
        {blocks.filter(([d]) => d === day).map(([, start, length], index) => <span key={index} className="absolute inset-x-1.5 grid content-start gap-2 overflow-hidden rounded-lg border border-[#e5eae7] bg-[#fbfcfb] p-2.5" style={{ top: start * ROW + 4, height: length * ROW - 8 }}><Skeleton className="h-3 w-4/5" /><Skeleton className="h-4 w-16 rounded-full" /><Skeleton className="h-2.5 w-3/4" /><Skeleton className="h-2.5 w-1/2" /></span>)}
      </div>)}
    </div>
  </Status>;
}

/** Full-page placeholder: header, summary cards and a table (or a custom body). */
export function PageSkeleton({ summary = 4, children, label = "Loading page" }: { summary?: number; children?: React.ReactNode; label?: string }) {
  return <section className="pinned-workspace-page" role="status" aria-label={label} aria-busy="true"><span className="sr-only">{label}…</span><HeaderSkeleton />{summary > 0 && <SummarySkeleton count={summary} />}{children ?? <TableSkeleton />}</section>;
}

/** Whole app outline (sidebar, top bar, dashboard) for the initial session check. */
export function AppShellSkeleton() {
  return <div role="status" aria-label="Preparing your workspace" aria-busy="true" className="grid min-h-dvh bg-canvas min-[821px]:grid-cols-[272px_minmax(0,1fr)]">
    <span className="sr-only">Preparing your workspace…</span>
    <aside className="hidden flex-col gap-2 border-r border-line bg-[#fbfcfb] px-[15px] py-[22px] min-[821px]:flex">
      <div className="mb-3 flex items-center gap-2.5 px-1"><img className="size-8 object-contain" src="/brand/vivaworkbench-mark-black-256.png" alt="" /><strong className="text-[17px] font-bold tracking-[-.04em] text-ink">Viva<span className="text-brand-600">Workbench</span></strong></div>
      {/* The sidebar outline is still (no shimmer): only the content area animates while it loads. */}
      <Block className="mb-3 h-12 rounded-lg" />
      {[4, 2, 2, 3, 2].map((count, group) => <div key={group} className="mb-2 grid gap-1.5"><Block className="mb-1 ml-2 h-2.5 w-20" />{Array.from({ length: count }, (_, item) => <div key={item} className="flex items-center gap-3 px-2 py-2"><Block className="size-4" /><Block className="h-3 w-24" /></div>)}</div>)}
    </aside>
    <main className="min-w-0">
      <div className="flex h-[60px] items-center justify-between border-b border-line bg-white px-5 lg:px-8"><Skeleton className="h-9 w-[min(420px,60vw)] rounded-lg" /><div className="flex gap-2"><Skeleton className="size-9 rounded-lg" /><Skeleton className="size-9 rounded-lg" /></div></div>
      <div className="px-3 pb-14 pt-8 md:px-6"><HeaderSkeleton /><SummarySkeleton /><div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]"><TableSkeleton rows={4} columns={3} /><div className="grid content-start gap-6"><Skeleton className="h-56 rounded-xl" /><Skeleton className="h-40 rounded-xl" /></div></div></div>
    </main>
  </div>;
}

/** Remembered on this device so the first paint can match where the person is heading. */
export const SIGNED_IN_HINT = "provider-ai-signed-in";
const onAuthRoute = () => window.location.hash.replace(/^#\/?/, "").split("?")[0] === "auth";
export const wasSignedIn = () => { try { return localStorage.getItem(SIGNED_IN_HINT) === "1"; } catch { return false; } };

/** Sign-in shaped placeholder: visual panel on the left, form on the right. */
export function AuthSkeleton() {
  return <div role="status" aria-label="Loading sign-in" aria-busy="true" className="grid min-h-dvh bg-white lg:grid-cols-2">
    <span className="sr-only">Loading…</span>
    <div className="flex flex-col px-6 py-6 sm:px-10">
      <Skeleton className="h-5 w-28" />
      <div className="mx-auto my-auto grid w-full max-w-[400px] justify-items-center gap-4 py-10"><Skeleton className="size-12 rounded-xl" /><Skeleton className="h-9 w-64" /><Skeleton className="h-4 w-72" /><Skeleton className="mt-6 h-12 w-full rounded-lg" /><Skeleton className="h-12 w-full rounded-lg" /><Skeleton className="h-12 w-full rounded-lg" /></div>
    </div>
    <div className="auth-showcase hidden lg:block" />
  </div>;
}

/** Public-site placeholder: header and a hero block, no workspace chrome. */
export function PublicSkeleton() {
  return <div role="status" aria-label="Loading VivaWorkbench" aria-busy="true" className="min-h-dvh bg-canvas">
    <span className="sr-only">Loading…</span>
    <div className="mx-auto flex h-[76px] w-full max-w-[1240px] items-center justify-between px-6 sm:px-10"><img src="/brand/vivaworkbench-mark-black-256.png" alt="" width={32} height={32} /><span className="h-12 w-[196px] rounded-full bg-brand-600" /></div>
    <div className="hero-wash mx-[clamp(8px,1vw,20px)] h-[calc(100dvh-76px)] rounded-t-[clamp(22px,2.6vw,40px)]" />
  </div>;
}

/** Shown while the session is being checked. Only people who were signed in see the workspace outline. */
export function BootSkeleton() {
  if (wasSignedIn()) return <AppShellSkeleton />;
  return onAuthRoute() ? <AuthSkeleton /> : <PublicSkeleton />;
}
