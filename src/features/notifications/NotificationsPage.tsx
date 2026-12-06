import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellOff, CheckCheck, ChevronRight, RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";
import { isMockMode } from "../../api";
import { PageHeader } from "../../components/PageHeader";
import { Skeleton } from "../../components/Skeleton";
import { canAccessPage } from "../../config/product";
import { liveApi } from "../../liveApi";
import type { AppNotification, NotificationFeed, Page, Principal } from "../../types";
import { demoFeed, kindIcon, kindLabel, QUERY_KEY, relativeTime, severityChip, withRead } from "./NotificationBell";
import { openAiCredits } from "../ai-usage/open";
import { poll } from "../../realtime/liveUpdates";

type Filter = "all" | "unread" | AppNotification["kind"];
const exact = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const severityName: Record<AppNotification["severity"], string> = { urgent: "Urgent", warning: "Needs attention", info: "For your information" };

/** Every notification on one screen: filter by what is unread or by area, open the screen it is about, mark as read. */
export function NotificationsPage({ principal }: { principal: Principal }) {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>("all");
  const destination = (page: AppNotification["page"]): Page | undefined => (canAccessPage(principal, page) ? page : page === "roster" && canAccessPage(principal, "shifts") ? "shifts" : undefined);
  const [demo, setDemo] = useState<AppNotification[]>(() => (isMockMode ? demoFeed().filter((item) => destination(item.page)) : []));
  const live = useQuery({ queryKey: QUERY_KEY, queryFn: liveApi.notifications, enabled: !isMockMode, refetchInterval: poll(60_000), staleTime: 15_000, retry: 1 });
  const feed: NotificationFeed | undefined = isMockMode ? { items: demo, unread: demo.filter((item) => !item.read).length } : live.data;
  const markRead = useMutation({
    mutationFn: (ids: string[]) => liveApi.markNotificationsRead(ids.slice(0, 50)),
    onMutate: async (ids) => { await queryClient.cancelQueries({ queryKey: QUERY_KEY }); const previous = queryClient.getQueryData<NotificationFeed>(QUERY_KEY); if (previous) queryClient.setQueryData<NotificationFeed>(QUERY_KEY, withRead(previous, ids)); return { previous }; },
    onError: (_error, _ids, context) => { if (context?.previous) queryClient.setQueryData(QUERY_KEY, context.previous); },
    onSettled: () => queryClient.invalidateQueries({ queryKey: QUERY_KEY }),
  });
  const read = (ids: string[]) => { if (!ids.length) return; if (isMockMode) setDemo((items) => items.map((item) => (ids.includes(item.id) ? { ...item, read: true } : item))); else markRead.mutate(ids); };
  const open = (item: AppNotification) => { if (!item.read) read([item.id]); const target = destination(item.page); if (target === "settings") openAiCredits(); else if (target) window.dispatchEvent(new CustomEvent("provider-navigate", { detail: target })); };

  const items = feed?.items ?? [];
  const kinds = useMemo(() => (Object.keys(kindLabel) as AppNotification["kind"][]).filter((kind) => items.some((item) => item.kind === kind)), [items]);
  const visible = items.filter((item) => filter === "all" || (filter === "unread" ? !item.read : item.kind === filter));
  const tabs: [Filter, string, number][] = [["all", "All", items.length], ["unread", "Unread", feed?.unread ?? 0], ...kinds.map((kind) => [kind, kindLabel[kind], items.filter((item) => item.kind === kind).length] as [Filter, string, number])];

  return (
    <section className="page w-full max-w-none px-[clamp(12px,1.5vw,24px)] pb-14 pt-8">
      <PageHeader category="Workspace" title="Notifications" description="What needs your attention across the workspace. Open one to go to the screen it is about.">
        {!isMockMode && <button className="secondary-button max-sm:min-h-11" onClick={() => live.refetch()} disabled={live.isFetching}><RefreshCw className={live.isFetching ? "animate-spin" : ""} />Refresh</button>}
        <button className="primary-button max-sm:min-h-11" disabled={!feed?.unread} onClick={() => read(items.filter((item) => !item.read).map((item) => item.id))}><CheckCheck />Mark all as read</button>
      </PageHeader>

      <nav className="workspace-tabs" aria-label="Filter notifications">{tabs.map(([value, text, count]) => <button key={value} className={filter === value ? "active" : ""} aria-pressed={filter === value} onClick={() => setFilter(value)}>{text}<span className="ml-1.5 rounded-full bg-[#eef2f0] px-1.5 text-[11px] font-semibold text-muted">{count}</span></button>)}</nav>

      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        {!feed && live.isError ? (
          <div role="alert" className="grid justify-items-center gap-3 px-6 py-14 text-center"><strong className="text-[15px] text-ink">Notifications couldn’t be loaded</strong><p className="m-0 text-[13.5px] text-muted">Check your connection and try again.</p><button className="secondary-button" onClick={() => live.refetch()}>Try again</button></div>
        ) : !feed ? (
          <div role="status" aria-label="Loading notifications" aria-busy="true">{[0, 1, 2, 3].map((row) => <div key={row} className="flex items-center gap-4 border-b border-line px-5 py-4 last:border-b-0"><Skeleton className="size-11 rounded-xl" /><div className="grid flex-1 gap-2"><Skeleton className="h-4 w-2/5" /><Skeleton className="h-3.5 w-3/5" /></div><Skeleton className="h-3.5 w-24" /></div>)}</div>
        ) : visible.length === 0 ? (
          <div className="grid justify-items-center gap-2.5 px-6 py-16 text-center"><span className="grid size-12 place-items-center rounded-full bg-[#f4f6f5] text-ink">{items.length ? <CheckCheck size={22} /> : <BellOff size={22} />}</span><strong className="text-[16px] font-semibold text-ink">{items.length ? "Nothing here" : "You’re all caught up"}</strong><p className="m-0 max-w-[44ch] text-[13.5px] text-muted">{items.length ? "No notifications match this filter." : "Open shifts, work waiting for review and other items that need you will appear here."}</p>{filter !== "all" && <button className="secondary-button mt-1" onClick={() => setFilter("all")}>Show all</button>}</div>
        ) : (
          <ul className="stagger m-0 list-none p-0">{visible.map((item) => { const Icon = kindIcon[item.kind]; const target = destination(item.page); return (
            <li key={item.id} className="border-b border-line last:border-b-0">
              <div className={`grid items-center gap-4 px-5 py-4 sm:grid-cols-[auto_1fr_auto] ${item.read ? "" : "bg-[#f4f6f5]/40"}`}>
                <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${severityChip[item.severity]}`}><Icon size={20} /></span>
                <div className="min-w-0">
                  <p className="m-0 flex flex-wrap items-center gap-2"><strong className={`text-[14.5px] text-ink ${item.read ? "font-medium" : "font-semibold"}`}>{item.title}</strong>{!item.read && <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[10.5px] font-semibold text-[#fff]">New</span>}</p>
                  <p className="m-0 mt-0.5 text-[13.5px] text-copy">{item.detail}</p>
                  <p className="m-0 mt-1 text-[12px] text-muted">{kindLabel[item.kind]} · {severityName[item.severity]} · <time dateTime={item.at} title={exact.format(new Date(item.at))}>{relativeTime(item.at)}</time></p>
                </div>
                <div className="flex gap-2 max-sm:[&>button]:flex-1">
                  {!item.read && <button className="secondary-button min-h-9!" onClick={() => read([item.id])}>Mark as read</button>}
                  {target && <button className="primary-button min-h-9!" onClick={() => open(item)}>Open<ChevronRight className="size-4" /></button>}
                </div>
              </div>
            </li>
          ); })}</ul>
        )}
      </div>
    </section>
  );
}
