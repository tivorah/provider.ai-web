import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Bot, CalendarDays, CheckCheck, CircleDollarSign, FileCheck2, House, Inbox, ListChecks, Siren, Users, WalletCards, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { isMockMode } from "../../api";
import { Skeleton } from "../../components/Skeleton";
import { canAccessPage } from "../../config/product";
import { liveApi } from "../../liveApi";
import type { AppNotification, NotificationFeed, Page, Principal } from "../../types";
import { openAiCredits } from "../ai-usage/open";
import { poll } from "../../realtime/liveUpdates";

export const QUERY_KEY = ["notifications"] as const;
const HOUR = 3_600_000;

export const kindIcon: Record<AppNotification["kind"], LucideIcon> = { roster: CalendarDays, finance: CircleDollarSign, workforce: Users, bots: Bot, incidents: Siren, homes: House, leads: Inbox, tasks: ListChecks, budgets: WalletCards, documents: FileCheck2 };
export const kindLabel: Record<AppNotification["kind"], string> = { roster: "Roster", finance: "Finance", workforce: "Workforce", bots: "Bots", incidents: "Incidents", homes: "Homes", leads: "Leads", tasks: "Tasks", budgets: "Plan budgets", documents: "Policies" };
export const severityChip: Record<AppNotification["severity"], string> = {
  urgent: "bg-danger/10 text-danger",
  warning: "bg-warning/10 text-warning",
  info: "bg-[#f4f6f5] text-ink",
};

const relative = new Intl.RelativeTimeFormat("en-AU", { numeric: "auto" });
const exact = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
/** "in 5 hours", "yesterday", "3 days ago" — relative to now, in the viewer's own clock. */
export function relativeTime(iso: string, now = Date.now()) {
  const diff = new Date(iso).getTime() - now;
  const minutes = Math.round(diff / 60_000);
  if (Math.abs(minutes) < 1) return "just now";
  if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
  const hours = Math.round(diff / HOUR);
  if (Math.abs(hours) < 24) return relative.format(hours, "hour");
  return relative.format(Math.round(diff / (24 * HOUR)), "day");
}

/** Demo workspace only: fictional items, read state kept in this browser tab. */
export function demoFeed(): AppNotification[] {
  const at = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();
  return [
    { id: "demo-open-urgent", kind: "roster", severity: "urgent", title: "A shift in the next 24 hours has no worker", detail: "Ethan Carter", page: "roster", at: at(6), read: false },
    { id: "demo-open-shifts", kind: "roster", severity: "warning", title: "4 shifts in the next 7 days need a worker", detail: "Ethan Carter, Jacob Walker and 2 more", page: "roster", at: at(30), read: false },
    { id: "demo-payroll", kind: "finance", severity: "warning", title: "7 payroll lines awaiting review", detail: "Pay date this Friday", page: "finance", at: at(-3), read: false },
    { id: "demo-invoices", kind: "finance", severity: "info", title: "3 draft invoices to review", detail: "$1,419 ready for approval", page: "finance", at: at(-20), read: true },
    { id: "demo-onboarding", kind: "workforce", severity: "info", title: "1 team member still onboarding", detail: "Oliver Moore", page: "people", at: at(-50), read: true },
  ];
}

export const withRead = (feed: NotificationFeed, ids: string[]): NotificationFeed => {
  const items = feed.items.map((item) => (ids.includes(item.id) ? { ...item, read: true } : item));
  return { items, unread: items.filter((item) => !item.read).length };
};

export function NotificationBell({ principal }: { principal: Principal }) {
  // Workers see their own shifts on My shifts, so roster notifications open that page for them.
  const destination = (page: AppNotification["page"]): Page | undefined => (canAccessPage(principal, page) ? page : page === "roster" && canAccessPage(principal, "shifts") ? "shifts" : undefined);
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const headingId = useId();
  const queryClient = useQueryClient();

  const [demo, setDemo] = useState<AppNotification[]>(() => (isMockMode ? demoFeed().filter((item) => destination(item.page)) : []));
  const live = useQuery({ queryKey: QUERY_KEY, queryFn: liveApi.notifications, enabled: !isMockMode, refetchInterval: poll(60_000), refetchOnWindowFocus: true, staleTime: 15_000, retry: 1 });
  const feed: NotificationFeed | undefined = isMockMode ? { items: demo, unread: demo.filter((item) => !item.read).length } : live.data;
  const unread = feed?.unread ?? 0;

  const markRead = useMutation({
    mutationFn: (ids: string[]) => liveApi.markNotificationsRead(ids.slice(0, 50)),
    // Optimistic: the dot and the badge clear at once; a failed save puts them back.
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEY });
      const previous = queryClient.getQueryData<NotificationFeed>(QUERY_KEY);
      if (previous) queryClient.setQueryData<NotificationFeed>(QUERY_KEY, withRead(previous, ids));
      return { previous };
    },
    onError: (_error, _ids, context) => { if (context?.previous) queryClient.setQueryData(QUERY_KEY, context.previous); },
    onSettled: () => queryClient.invalidateQueries({ queryKey: QUERY_KEY }),
  });
  const read = (ids: string[]) => {
    if (!ids.length) return;
    if (isMockMode) setDemo((items) => items.map((item) => (ids.includes(item.id) ? { ...item, read: true } : item)));
    else markRead.mutate(ids);
  };

  const close = (returnFocus = true) => { setOpen(false); if (returnFocus) trigger.current?.focus(); };

  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    if (!isMockMode) void live.refetch();
    const onPointerDown = (event: PointerEvent) => { if (!container.current?.contains(event.target as Node)) close(false); };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") { event.stopPropagation(); close(); } };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("pointerdown", onPointerDown); document.removeEventListener("keydown", onKeyDown); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const select = (item: AppNotification) => {
    if (!item.read) read([item.id]);
    const target = destination(item.page);
    // AI credit alerts open Settings at the AI credits section.
    if (target === "settings") openAiCredits(); else if (target) window.dispatchEvent(new CustomEvent("provider-navigate", { detail: target }));
    close(false);
  };

  const label = unread ? `Notifications, ${unread} unread` : "Notifications";
  return (
    <div ref={container} className="relative">
      <button ref={trigger} type="button" className="icon-button relative grid size-10 place-items-center rounded-lg border border-line bg-white" aria-label={label} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => (open ? close() : setOpen(true))}>
        <Bell size={20} />
        {unread > 0 && <span aria-hidden key={unread} className="badge-pop absolute -right-1 -top-1 grid h-[17px] min-w-[17px] place-items-center rounded-full border-2 border-white bg-danger px-[3px] text-[10px] font-bold leading-none text-white box-content">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div ref={panel} id={panelId} role="dialog" aria-labelledby={headingId} tabIndex={-1} className="absolute right-0 top-[calc(100%+10px)] z-50 flex max-h-[min(540px,calc(100dvh-90px))] w-[min(384px,calc(100vw-24px))] origin-top-right animate-[pop-in_.26s_var(--ease-out)_backwards] flex-col overflow-hidden rounded-xl border border-line bg-white text-left shadow-[0_24px_60px_-20px_rgba(40,42,38,.35)] outline-none motion-reduce:animate-none">
          <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <h2 id={headingId} className="m-0 text-[15px] font-bold tracking-[-.01em] text-ink">Notifications{unread > 0 && <span className="ml-2 rounded-full bg-[#f4f6f5] px-2 py-0.5 text-[11px] font-semibold text-ink">{unread} new</span>}</h2>
            <button type="button" className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12.5px] font-semibold text-ink hover:bg-[#f4f6f5] disabled:cursor-default disabled:text-muted disabled:hover:bg-transparent" disabled={!unread} onClick={() => read((feed?.items ?? []).filter((item) => !item.read).map((item) => item.id))}>
              <CheckCheck size={14} />Mark all as read
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {!feed && live.isError ? (
              <div className="grid justify-items-center gap-3 px-6 py-9 text-center" role="alert">
                <p className="m-0 text-[13.5px] font-semibold text-ink">Notifications couldn’t be loaded</p>
                <p className="m-0 text-[12.5px] text-muted">Check your connection and try again.</p>
                <button type="button" className="secondary-button" onClick={() => live.refetch()}>Try again</button>
              </div>
            ) : !feed ? (
              <div role="status" aria-label="Loading notifications" aria-busy="true" className="grid">
                <span className="sr-only">Loading notifications…</span>
                {[0, 1, 2].map((row) => <div key={row} className="flex items-start gap-3 border-b border-line/70 px-4 py-3.5 last:border-b-0"><Skeleton className="size-9 shrink-0 rounded-lg" /><div className="grid flex-1 gap-2 pt-0.5"><Skeleton className={`h-3.5 ${row === 1 ? "w-3/5" : "w-4/5"}`} /><Skeleton className="h-3 w-2/3" /><Skeleton className="h-2.5 w-16" /></div></div>)}
              </div>
            ) : feed.items.length === 0 ? (
              <div className="grid justify-items-center gap-2 px-6 py-10 text-center">
                <span className="grid size-11 place-items-center rounded-full bg-[#f4f6f5] text-ink"><CheckCheck size={20} /></span>
                <p className="m-0 text-[14px] font-semibold text-ink">You’re all caught up</p>
                <p className="m-0 text-[12.5px] text-muted">Open shifts, invoices to review and onboarding updates will appear here.</p>
              </div>
            ) : (
              <ul className="m-0 list-none p-0">
                {feed.items.map((item) => {
                  const Icon = kindIcon[item.kind];
                  return (
                    <li key={item.id} className="border-b border-line/70 last:border-b-0">
                      <button type="button" onClick={() => select(item)} className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500 ${item.read ? "" : "bg-[#f4f6f5]/40"}`}>
                        <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${severityChip[item.severity]}`}><Icon size={17} /></span>
                        <span className="grid min-w-0 flex-1 gap-0.5">
                          <span className={`text-[13.5px] leading-5 text-ink ${item.read ? "font-medium" : "font-semibold"}`}>{item.title}</span>
                          <span className="truncate text-[12.5px] leading-5 text-muted">{item.detail}</span>
                          <span className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-muted">
                            {item.severity === "urgent" && <span className="rounded-full bg-danger/10 px-1.5 py-px font-semibold text-danger">Urgent</span>}
                            <span>{kindLabel[item.kind]}</span><span aria-hidden>·</span>
                            <time dateTime={item.at} title={exact.format(new Date(item.at))}>{relativeTime(item.at)}</time>
                          </span>
                        </span>
                        {item.read ? <span className="sr-only">Read</span> : <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-500"><span className="sr-only">Unread</span></span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <footer className="border-t border-line p-2"><button type="button" onClick={() => { window.dispatchEvent(new CustomEvent("provider-navigate", { detail: "notifications" })); close(false); }} className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border-0 bg-transparent text-[13px] font-semibold text-ink transition-colors hover:bg-[#f4f6f5]">View all notifications</button></footer>
        </div>
      )}
    </div>
  );
}
