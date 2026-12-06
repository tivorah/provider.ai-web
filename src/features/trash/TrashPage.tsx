import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bot, Contact, FileText, IdCard, Phone, RotateCcw, Search, StickyNote, Trash2, TriangleAlert, UserRound, X, type LucideIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { CountUp } from "../../components/CountUp";
import { PageHeader } from "../../components/PageHeader";
import { Pagination, usePagination } from "../../components/Pagination";
import { TableSkeleton } from "../../components/Skeleton";
import { ApiError, trashApi, type TrashItem, type TrashKind } from "../../liveApi";
import { dangerButton, Modal } from "../access/live/shared";

const icons: Record<TrashKind, LucideIcon> = { candidate: UserRound, participant_note: StickyNote, participant_document: FileText, participant_contact: Phone, bot: Bot, employee: IdCard, participant: Contact };
const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
const problem = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);
const DAY = 86_400_000;
const daysLeft = (item: TrashItem) => Math.max(0, Math.ceil((new Date(item.expiresAt).getTime() - Date.now()) / DAY));
const when = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
/** What is lost if this is deleted for good, in words. */
const everything = (item: TrashItem) => `${item.label}${item.includes ? `, with ${item.includes}` : ""}`;

/** How long until it is gone: a bar that empties, and the days in words. Red in the last three days, amber in the last week. */
function TimeLeft({ item, days }: { item: TrashItem; days: number }) {
  const left = daysLeft(item);
  const colour = left <= 3 ? "#c44d63" : left <= 7 ? "#c98a12" : "#16815e";
  return (
    <div className="min-w-[120px]">
      <span className="text-[12.5px] font-semibold" style={{ color: colour }}>{left === 0 ? "Goes today" : `${left} ${left === 1 ? "day" : "days"} left`}</span>
      <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-[#edf1ee]" aria-hidden><span className="trash-bar block h-full rounded-full" style={{ width: `${Math.max(4, Math.round((left / days) * 100))}%`, background: colour }} /></span>
    </div>
  );
}

export function TrashPage() {
  const queryClient = useQueryClient();
  const trash = useQuery({ queryKey: ["trash"], queryFn: trashApi.list });
  const [kind, setKind] = useState<"all" | TrashKind>("all");
  const [find, setFind] = useState("");
  const [deleting, setDeleting] = useState<TrashItem | null>(null);
  const [emptying, setEmptying] = useState(false);
  const [refusal, setRefusal] = useState("");
  const items = trash.data?.items ?? [];
  const days = trash.data?.days ?? 30;
  // Putting something back changes other screens, so everything is fetched again.
  const changed = () => void queryClient.invalidateQueries();

  const restore = useMutation({
    mutationFn: (item: TrashItem) => trashApi.restore(item.id),
    onMutate: () => setRefusal(""),
    onSuccess: (_result, item) => { changed(); notify(`${item.label} put back.`); },
    onError: (cause) => setRefusal(problem(cause, "That could not be put back. Try again.")),
  });
  const purge = useMutation({ mutationFn: (item: TrashItem) => trashApi.purge(item.id), onSuccess: (_result, item) => { changed(); setDeleting(null); notify(`${item.label} deleted for good.`); } });
  const empty = useMutation({ mutationFn: trashApi.empty, onSuccess: (removed) => { changed(); setEmptying(false); notify(`Trash emptied: ${removed} ${removed === 1 ? "item" : "items"} deleted for good.`); } });

  const visible = useMemo(() => {
    const term = find.trim().toLowerCase();
    return items.filter((item) => (kind === "all" || item.kind === kind) && (!term || `${item.label} ${item.detail} ${item.title}`.toLowerCase().includes(term)));
  }, [items, kind, find]);
  const { pageItems, pagination } = usePagination(visible, 10);
  const soon = items.filter((item) => daysLeft(item) <= 7).length;
  const kinds = (trash.data?.kinds ?? []).filter((entry) => items.some((item) => item.kind === entry.kind));

  return (
    <section className="page w-full max-w-none px-[clamp(12px,1.5vw,24px)] pb-14 pt-8 text-[13px]">
      <PageHeader category="Administration" title="Trash" description={`What you delete is kept here for ${days} days. Put it back if it was a mistake, or delete it for good.`}>
        {items.length > 0 && <button className="secondary-button hover:border-danger/30! hover:bg-danger/5! hover:text-danger!" onClick={() => { empty.reset(); setEmptying(true); }}><Trash2 className="size-4" />Empty Trash</button>}
      </PageHeader>

      {trash.data && !trash.data.ready && (
        <div role="alert" className="mb-5 flex gap-3 rounded-xl border border-[#ecdcae] bg-[#fdf8e7] p-4 text-[13px] leading-6 text-[#6f5510]"><TriangleAlert className="mt-0.5 size-4 shrink-0" /><span><strong className="font-semibold">Trash needs a database update.</strong> Until whoever runs your VivaWorkbench applies it, deleting is paused so nothing is lost without a way back.</span></div>
      )}

      <div className="summary-grid">
        <div className="summary-card"><p className="text-[13px] font-medium text-muted">In Trash</p><strong className="mb-1.5 mt-3 block text-[26px] font-semibold leading-none tracking-[-.03em] text-ink">{trash.isLoading ? "…" : <CountUp value={String(items.length)} />}</strong><p className="text-xs leading-5 text-muted">{items.length ? "Can be put back" : "Nothing deleted lately"}</p></div>
        <div className="summary-card"><p className="text-[13px] font-medium text-muted">Going within 7 days</p><strong className="mb-1.5 mt-3 block text-[26px] font-semibold leading-none tracking-[-.03em]" style={{ color: soon ? "#c98a12" : undefined }}>{trash.isLoading ? "…" : <CountUp value={String(soon)} />}</strong><p className="text-xs leading-5 text-muted">Deleted for good after {days} days</p></div>
        <div className="summary-card sm:col-span-2">
          <p className="text-[13px] font-medium text-muted">What comes here</p>
          <p className="mb-0 mt-2.5 text-[13px] leading-6 text-copy"><strong className="font-semibold text-ink">Moved to Trash:</strong> job applicants (with their resume and cover letter), team members and participants added by mistake (with everything on their record), participant notes, documents and contacts, and bots you created (with their history).</p>
          <p className="mb-0 mt-1.5 text-[13px] leading-6 text-copy"><strong className="font-semibold text-ink">Removed straight away:</strong> roles, invitations and connections to other apps. Each one says so before you confirm. People with shifts, pay or invoices are never deleted: their records are kept, and they are marked as left or closed instead.</p>
        </div>
      </div>

      {refusal && <p role="alert" className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-[#f0c7cf] bg-[#fdf3f5] p-3 text-[13px] leading-5 text-[#a83c52]"><span className="flex gap-2"><TriangleAlert className="mt-0.5 size-4 shrink-0" />{refusal}</span><button className="border-0 bg-transparent p-0 text-current" aria-label="Dismiss" onClick={() => setRefusal("")}><X className="size-4" /></button></p>}

      {items.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-x-1 gap-y-2">
          {[{ kind: "all" as const, title: "Everything" }, ...kinds].map((entry) => (
            <button key={entry.kind} type="button" aria-pressed={kind === entry.kind} onClick={() => setKind(entry.kind)}
              className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${kind === entry.kind ? "border-ink bg-ink text-[#fff]" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>
              {entry.title}{entry.kind !== "all" && "s"} <span className={kind === entry.kind ? "opacity-70" : "text-muted"}>{entry.kind === "all" ? items.length : items.filter((item) => item.kind === entry.kind).length}</span>
            </button>
          ))}
          <label className="ml-auto flex h-9 min-w-0 items-center gap-2 rounded-lg border border-[#d5dcd8] bg-white px-2.5 max-sm:w-full sm:w-[260px]">
            <Search className="size-4 text-[#9a9d94]" /><input className="min-w-0 flex-1 border-0 bg-transparent text-[13px] outline-0" value={find} onChange={(event) => setFind(event.target.value)} placeholder="Search Trash…" aria-label="Search Trash" />
          </label>
        </div>
      )}

      {trash.isLoading ? <TableSkeleton rows={5} columns={5} label="Loading Trash" />
        : trash.isError ? <div role="alert" className="rounded-2xl border border-warning/30 bg-warning/5 p-6 text-[14px] leading-6 text-copy"><strong className="font-semibold text-ink">Trash could not be loaded.</strong> {problem(trash.error, "Check your connection.")} <button className="border-0 bg-transparent p-0 font-semibold text-ink underline" onClick={() => trash.refetch()}>Try again</button></div>
        : !items.length ? (
          <div className="grid min-h-72 place-content-center justify-items-center gap-3 rounded-2xl border border-dashed border-[#cfd6d2] bg-[#fbfcfb] p-8 text-center">
            <span className="trash-bin grid size-16 place-items-center rounded-full bg-white text-ink shadow-sm" aria-hidden><Trash2 className="size-7" /></span>
            <strong className="text-[16px] font-semibold text-ink">Trash is empty</strong>
            <p className="m-0 max-w-[42ch] text-[13.5px] leading-6 text-muted">When you delete something it waits here for {days} days, so a slip of the finger is never the end of it.</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-line bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-[13px]">
                <thead><tr className="border-b border-line bg-[#fbfcfb] text-[11.5px] uppercase tracking-[.04em] text-muted">
                  <th className="px-4 py-3 font-semibold">Item</th><th className="px-3 py-3 font-semibold">Deleted</th><th className="px-3 py-3 font-semibold">Time left</th><th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr></thead>
                <tbody className="stagger">
                  {pageItems.map((item) => {
                    const Icon = icons[item.kind] ?? Trash2;
                    const busy = (restore.isPending && restore.variables?.id === item.id) || (purge.isPending && purge.variables?.id === item.id);
                    return (
                      <tr key={item.id} className={`border-b border-[#eef2f0] transition-opacity last:border-0 ${busy ? "opacity-50" : ""}`}>
                        <td className="px-4 py-3.5"><div className="flex items-start gap-3"><span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-[#f1f5f3] text-copy"><Icon className="size-4" /></span>
                          <div className="min-w-0"><strong className="block truncate text-[14px] font-semibold text-ink">{item.label}</strong><small className="block truncate text-[12.5px] text-muted">{item.title} · {item.detail}{item.includes && ` · with ${item.includes}`}</small></div></div></td>
                        <td className="px-3 py-3.5 text-copy"><span className="block whitespace-nowrap">{when.format(new Date(item.deletedAt))}</span>{item.deletedBy && <small className="block text-[12px] text-muted">by {item.deletedBy}</small>}</td>
                        <td className="px-3 py-3.5"><TimeLeft item={item} days={days} /></td>
                        <td className="px-4 py-3.5"><div className="flex items-center justify-end gap-2">
                          <button className="secondary-button" disabled={busy} onClick={() => restore.mutate(item)}><RotateCcw className="size-4" />Put back</button>
                          <button className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border-0 bg-transparent px-2.5 text-[13px] font-semibold text-[#c44d63] transition-colors hover:bg-[#fdf3f5]" disabled={busy} onClick={() => { purge.reset(); setDeleting(item); }}><Trash2 className="size-4" />Delete for good</button>
                        </div></td>
                      </tr>
                    );
                  })}
                  {!visible.length && <tr><td colSpan={4} className="px-4 py-10 text-center text-muted">Nothing in Trash matches that. <button className="border-0 bg-transparent p-0 font-semibold text-ink" onClick={() => { setFind(""); setKind("all"); }}>Clear</button></td></tr>}
                </tbody>
              </table>
            </div>
            <Pagination {...pagination} label="items" />
          </div>
        )}

      {deleting && (
        <Modal title="Delete this for good?" icon={Trash2} tone="danger" busy={purge.isPending} onClose={() => setDeleting(null)}
          description={<>This cannot be undone.</>}
          footer={<><button type="button" className="secondary-button max-sm:min-h-11" disabled={purge.isPending} onClick={() => setDeleting(null)}>Keep in Trash</button><button type="button" className={dangerButton} disabled={purge.isPending} onClick={() => purge.mutate(deleting)}>{purge.isPending ? "Deleting…" : "Delete for good"}</button></>}>
          <p className="m-0 text-[13.5px] leading-6 text-copy"><strong className="font-semibold text-ink">{everything(deleting)}</strong> will be permanently removed from VivaWorkbench. Nobody will be able to put it back, including us.</p>
          <p className="m-0 rounded-lg bg-canvas p-3 text-[13px] leading-6 text-muted">If you leave it, it stays in Trash for another {daysLeft(deleting)} {daysLeft(deleting) === 1 ? "day" : "days"} and is then deleted automatically.</p>
          {purge.isError && <p role="alert" className="m-0 text-[13px] text-[#a83c52]">{problem(purge.error, "It could not be deleted. Try again.")}</p>}
        </Modal>
      )}
      {emptying && (
        <Modal title="Empty Trash?" icon={Trash2} tone="danger" busy={empty.isPending} onClose={() => setEmptying(false)}
          description={<>This cannot be undone.</>}
          footer={<><button type="button" className="secondary-button max-sm:min-h-11" disabled={empty.isPending} onClick={() => setEmptying(false)}>Cancel</button><button type="button" className={dangerButton} disabled={empty.isPending} onClick={() => empty.mutate()}>{empty.isPending ? "Emptying…" : `Delete ${items.length} ${items.length === 1 ? "item" : "items"} for good`}</button></>}>
          <p className="m-0 text-[13.5px] leading-6 text-copy">Everything in Trash will be permanently removed:</p>
          <ul className="m-0 grid max-h-52 list-none gap-1.5 overflow-y-auto rounded-lg bg-canvas p-3 text-[13px] text-copy">{items.slice(0, 30).map((item) => <li key={item.id} className="truncate"><span className="font-semibold text-ink">{item.label}</span> <span className="text-muted">· {item.title}{item.includes && `, with ${item.includes}`}</span></li>)}{items.length > 30 && <li className="text-muted">and {items.length - 30} more</li>}</ul>
          {empty.isError && <p role="alert" className="m-0 text-[13px] text-[#a83c52]">{problem(empty.error, "Trash could not be emptied. Try again.")}</p>}
        </Modal>
      )}
    </section>
  );
}
