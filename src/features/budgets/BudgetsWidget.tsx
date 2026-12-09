/** Dashboard: plans booked past their budget, running out early, or hardly used. Same card as the other widgets. */
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, WalletCards } from "lucide-react";
import { budgetsApi, type PlanBudget } from "../../liveApi";
import { Avatar, Empty, Rows, rowClass, WidgetCard } from "../dashboard/InsightWidgets";
import { labelled, statusMeta, statusOrder, verdict } from "./model";

const navigate = () => window.dispatchEvent(new CustomEvent("provider-navigate", { detail: "budgets" }));
const worstOf = (budget: PlanBudget) => [...budget.lines, { ...budget.total, label: "Whole plan" }].sort((a, b) => statusOrder.indexOf(a.status) - statusOrder.indexOf(b.status))[0]!;

export function BudgetsWidget() {
  const query = useQuery({ queryKey: ["budgets", "all"], queryFn: budgetsApi.list, staleTime: 60_000, retry: false });
  const flagged = (query.data?.data ?? []).map((budget) => ({ budget, worst: worstOf(budget) }))
    .filter(({ worst }) => worst.status === "over" || worst.status === "at_risk" || worst.status === "underused")
    .sort((a, b) => statusOrder.indexOf(a.worst.status) - statusOrder.indexOf(b.worst.status) || (a.worst.runOutOn ?? "9999").localeCompare(b.worst.runOutOn ?? "9999"));
  const total = query.data?.data.length ?? 0;
  return (
    <WidgetCard title="Plan budgets" subtitle={total ? `${total} current ${total === 1 ? "plan" : "plans"} · who will run out or underspend` : "NDIS plan spending against each budget"} count={query.isLoading ? undefined : flagged.length}
      action={<button onClick={navigate} className="secondary-button">Open<ArrowUpRight size={15} /></button>}>
      {query.isLoading ? <div className="mx-6 mb-6 h-24 animate-pulse rounded-xl bg-[#f7f9f8]" />
        : query.isError || !query.data?.meta.ready ? <Empty icon={WalletCards} title="Plan budgets aren't available" copy="They need a database update. Ask whoever runs your VivaWorkbench to apply it." />
        : !flagged.length ? <Empty icon={WalletCards} good title={total ? "Every plan is in step" : "No current plans"} copy={total ? "Plans booked past their budget, running out early or hardly used appear here." : "Add each participant's NDIS plan to see its spending here."} />
        : <Rows items={flagged} render={({ budget, worst }) => (
          <li key={budget.planId} className={rowClass}>
            <Avatar name={budget.participantName} />
            <span className="min-w-0"><strong className="block truncate text-sm font-medium text-ink">{budget.participantName}</strong><span className="block truncate text-xs leading-5 text-muted">{labelled(worst.label, verdict(worst, budget.today))}</span></span>
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${statusMeta[worst.status].pill}`}>{statusMeta[worst.status].label}</span>
          </li>
        )} />}
    </WidgetCard>
  );
}
