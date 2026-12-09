/** Dashboard: policies. Compliance sees reviews due and documents people are behind on; everyone else what they must read. */
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, FileCheck2 } from "lucide-react";
import { documentsApi } from "../../liveApi";
import { Empty, Rows, rowClass, WidgetCard } from "../dashboard/InsightWidgets";
import { readMeta, reviewMeta, showDate, showDay } from "./model";

const navigate = () => window.dispatchEvent(new CustomEvent("provider-navigate", { detail: "documents" }));
const Badge = () => <span className="grid size-9 place-items-center rounded-full bg-[#f4f6f5] text-ink"><FileCheck2 className="size-4" /></span>;

export function DocumentsWidget({ register }: { register: boolean }) {
  const list = useQuery({ queryKey: ["documents", "register"], queryFn: documentsApi.list, staleTime: 60_000, retry: false, enabled: register });
  const mine = useQuery({ queryKey: ["documents", "mine"], queryFn: documentsApi.mine, staleTime: 60_000, retry: false, enabled: !register });
  const action = <button onClick={navigate} className="secondary-button">Open<ArrowUpRight size={15} /></button>;
  if (register) {
    const today = list.data?.meta.today;
    const flagged = (list.data?.data ?? []).filter((document) => document.status === "active" && (document.reviewState === "overdue" || document.reviewState === "due_soon" || document.readers.overdue > 0))
      .sort((a, b) => Number(b.reviewState === "overdue") - Number(a.reviewState === "overdue") || b.readers.overdue - a.readers.overdue || (a.nextReviewOn ?? "").localeCompare(b.nextReviewOn ?? ""));
    const inUse = (list.data?.data ?? []).filter((document) => document.status === "active").length;
    return (
      <WidgetCard title="Policies" subtitle={inUse ? `${inUse} in use · reviews due and who is behind on reading` : "Policies and procedures, reviews and acknowledgements"} count={list.isLoading ? undefined : flagged.length} action={action}>
        {list.isLoading ? <div className="mx-6 mb-6 h-24 animate-pulse rounded-xl bg-[#f7f9f8]" />
          : list.isError ? <Empty icon={FileCheck2} title="Policies aren't available" copy="They may need a database update. Ask whoever runs your VivaWorkbench to apply it." />
          : !flagged.length ? <Empty icon={FileCheck2} good title={inUse ? "Every policy is up to date" : "No policies yet"} copy={inUse ? "Reviews coming up and people overdue to read appear here." : "Add your policies and procedures so staff can read and acknowledge them."} />
          : <Rows items={flagged} render={(document) => (
            <li key={document.id} className={rowClass}>
              <Badge />
              <span className="min-w-0"><strong className="block truncate text-sm font-medium text-ink">{document.reference} {document.title}</strong>
                <span className="block truncate text-xs leading-5 text-muted">{document.reviewState === "overdue" || document.reviewState === "due_soon" ? `${reviewMeta[document.reviewState].label}: ${showDay(document.nextReviewOn, today)}` : ""}{(document.reviewState === "overdue" || document.reviewState === "due_soon") && document.readers.overdue ? " · " : ""}{document.readers.overdue ? `${document.readers.overdue} overdue to read` : ""}</span></span>
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${document.reviewState === "overdue" || document.readers.overdue ? readMeta.overdue.pill : readMeta.to_read.pill}`}>{document.readers.percent}% read</span>
            </li>
          )} />}
      </WidgetCard>
    );
  }
  const today = mine.data?.meta.today;
  const waiting = (mine.data?.data ?? []).filter((item) => item.state === "to_read" || item.state === "overdue");
  return (
    <WidgetCard title="Policies to read" subtitle="Read each one, then confirm you have" count={mine.isLoading ? undefined : waiting.length} action={action}>
      {mine.isLoading ? <div className="mx-6 mb-6 h-24 animate-pulse rounded-xl bg-[#f7f9f8]" />
        : mine.isError ? <Empty icon={FileCheck2} title="Policies aren't available" copy="Try again in a moment." />
        : !waiting.length ? <Empty icon={FileCheck2} good title="You are up to date" copy="New policies you need to read will appear here." />
        : <Rows items={waiting} render={(item) => (
          <li key={item.id} className={rowClass}>
            <Badge />
            <span className="min-w-0"><strong className="block truncate text-sm font-medium text-ink">{item.title}</strong><span className="block truncate text-xs leading-5 text-muted">{item.reference} · {item.state === "overdue" ? "was due" : "read by"} {showDate(item.dueAt, today)}</span></span>
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${readMeta[item.state].pill}`}>{readMeta[item.state].label}</span>
          </li>
        )} />}
    </WidgetCard>
  );
}
