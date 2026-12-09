/**
 * One plan's budget, by line: what is allowed, invoiced, delivered but not invoiced, and booked, how fast it is going
 * and when it runs out. Shown on the participant's Plan tab and on the Plan budgets page.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, PieChart, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Select } from "../../components/Select";
import { ApiError, budgetsApi, type BudgetKey, type BudgetLine, type PlanBudget } from "../../liveApi";
import { Modal } from "../access/live/shared";
import { BarKey, BudgetBar, categoryOptions, cents, money, showDay, StatusPill, timeShareOf, verdict } from "./model";

const notify = (message: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: message }));

function LineRow({ line, today, timeShare }: { line: Pick<BudgetLine, "label" | "note"> & BudgetLine; today: string; timeShare: number }) {
  return (
    <li className="grid gap-2 border-t border-[#ecf0ed] px-5 py-3.5 first:border-t-0 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,2fr)] sm:items-center sm:gap-6">
      <div className="min-w-0">
        <div className="flex items-center gap-2"><strong className="truncate text-[13.5px] font-semibold text-ink">{line.label}</strong><StatusPill status={line.status} /></div>
        <span className="mt-0.5 block truncate text-[12px] text-muted">{money.format(line.used)} of {money.format(line.allocated)} used{line.committed ? ` · ${money.format(line.committed)} booked` : ""}{line.note ? ` · ${line.note}` : ""}</span>
      </div>
      <div className="grid gap-1.5">
        <BudgetBar figures={line} timeShare={timeShare} />
        <span className="flex justify-between gap-3 text-[12px]"><span className={line.status === "over" ? "font-semibold text-[#b23a52]" : line.status === "at_risk" ? "font-semibold text-[#b4480c]" : "text-copy"}>{verdict(line, today)}</span><span className="text-muted tabular-nums">{line.usedPercent}%</span></span>
      </div>
    </li>
  );
}

/** The figures for one plan, with an edit button for people who can split it. */
export function PlanBudgetView({ budget, manage, onEdit }: { budget: PlanBudget; manage: boolean; onEdit?: () => void }) {
  const timeShare = timeShareOf(budget);
  const outside = budget.outside.spent + budget.outside.unbilled + budget.outside.committed;
  const tiles = [
    { label: "Invoiced", value: budget.total.spent },
    { label: "Delivered, not invoiced", value: budget.total.unbilled },
    { label: "Booked", value: budget.total.committed },
    { label: "Left after bookings", value: budget.total.available, tone: budget.total.available < 0 ? "text-[#b23a52]" : undefined },
  ];
  return (
    <div>
      <div className="grid gap-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="text-[12px] font-medium text-muted">Whole plan · {showDay(budget.startsOn, budget.today)} – {showDay(budget.endsOn, budget.today)}</span>
            <strong className="mt-1 block text-[24px] font-semibold leading-none tracking-[-.03em] text-ink tabular-nums">{money.format(budget.total.used)} <span className="text-[14px] font-medium tracking-normal text-muted">of {money.format(budget.totalBudget)} used</span></strong>
          </div>
          <div className="flex flex-col items-end gap-1"><StatusPill status={budget.total.status} /><span className="text-[12px] text-muted">{verdict(budget.total, budget.today)}</span></div>
        </div>
        <BudgetBar figures={budget.total} timeShare={timeShare} />
        <div className="flex flex-wrap items-center justify-between gap-2"><BarKey /><span className="text-[11.5px] text-muted">{Math.round(timeShare * 100)}% of the plan's time gone · heading for {money.format(budget.total.projected)}</span></div>
        <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {tiles.map((tile) => <div key={tile.label} className="rounded-xl bg-[#f7f9f8] px-3 py-2.5"><dt className="text-[11.5px] text-muted">{tile.label}</dt><dd className={`m-0 mt-1 text-[15px] font-semibold tabular-nums ${tile.tone ?? "text-ink"}`}>{money.format(tile.value)}</dd></div>)}
        </dl>
      </div>
      {budget.linesSet ? (
        <ul className="m-0 list-none border-t border-line p-0">
          {budget.lines.map((line) => <LineRow key={line.key} line={line} today={budget.today} timeShare={timeShare} />)}
        </ul>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-[#fbfcfb] px-5 py-4 text-[13px] text-copy">
          <span><strong className="font-semibold text-ink">Not split into categories yet.</strong> Enter the amounts from the NDIS plan to see Core, Capacity building and Capital on their own.</span>
          {manage && onEdit && <button type="button" className="secondary-button" onClick={onEdit}><PieChart className="size-4" />Split the budget</button>}
        </div>
      )}
      {(outside > 0 || budget.unpriced > 0 || (budget.linesSet && budget.unallocated > 0.5)) && (
        <div className="grid gap-1.5 border-t border-line px-5 py-3 text-[12.5px] text-muted">
          {outside > 0 && budget.linesSet && <span className="flex gap-2"><CircleAlert className="mt-0.5 size-3.5 shrink-0 text-[#b4480c]" />{money.format(outside)} matches no line ({budget.outside.categories.join(", ")}). It counts towards the whole plan only.</span>}
          {budget.unpriced > 0 && <span className="flex gap-2"><CircleAlert className="mt-0.5 size-3.5 shrink-0 text-[#b4480c]" />{budget.unpriced} {budget.unpriced === 1 ? "shift has" : "shifts have"} no support item or price, so {budget.unpriced === 1 ? "it is" : "they are"} not counted. Set the participant's usual support rate in Accounting.</span>}
          {budget.linesSet && budget.unallocated > 0.5 && <span>{cents.format(budget.unallocated)} of the plan's total is not in any line.</span>}
        </div>
      )}
    </div>
  );
}

/** The Plan tab's budget card: loads the plan's figures and lets a manager split it. */
export function PlanBudgetCard({ participantId, planId, Card }: { participantId: string; planId?: string; Card: (props: { title?: string; action?: React.ReactNode; children: React.ReactNode }) => React.ReactElement }) {
  const query = useQuery({ queryKey: ["budgets", "participant", participantId, planId ?? "current"], queryFn: () => budgetsApi.forParticipant(participantId, planId), staleTime: 30_000, retry: false });
  const [editing, setEditing] = useState(false);
  const budget = query.data?.data;
  const manage = Boolean(query.data?.meta.manage);
  if (query.isError) return <Card title="Budget by category"><p className="m-0 px-5 py-6 text-[13px] text-muted">The budget could not be loaded. {query.error instanceof ApiError ? query.error.message : "Check your connection."}</p></Card>;
  if (query.isLoading) return <Card title="Budget by category"><div className="h-40 animate-pulse bg-[#f7f9f8]" /></Card>;
  if (!query.data?.meta.ready) return <Card title="Budget by category"><p className="m-0 px-5 py-6 text-[13px] text-muted">Plan budgets need a database update. Ask whoever runs your VivaWorkbench to apply it.</p></Card>;
  if (!budget) return null;
  return (
    <Card title="Budget by category" action={manage && budget.linesSet ? <button type="button" className="secondary-button" onClick={() => setEditing(true)}><PieChart className="size-4" />Change amounts</button> : undefined}>
      <PlanBudgetView budget={budget} manage={manage} onEdit={() => setEditing(true)} />
      {editing && <BudgetLinesModal budget={budget} onClose={() => setEditing(false)} />}
    </Card>
  );
}

interface Draft { id: number; key: BudgetKey | ""; amount: string; note: string }
let nextDraft = 1;

/** Split a plan's total into purposes or categories, as the NDIS plan lists them. */
export function BudgetLinesModal({ budget, onClose }: { budget: PlanBudget; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<Draft[]>(() => budget.lines.length
    ? budget.lines.map((line) => ({ id: nextDraft++, key: line.key, amount: String(line.allocated), note: line.note ?? "" }))
    : [{ id: nextDraft++, key: "core", amount: "", note: "" }, { id: nextDraft++, key: "capacity", amount: "", note: "" }]);
  const [fault, setFault] = useState("");
  const save = useMutation({
    mutationFn: (lines: Array<{ key: BudgetKey; allocated: number; note?: string }>) => budgetsApi.saveLines(budget.participantId, budget.planId, lines),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["budgets"] }); notify("Budget saved."); onClose(); },
    onError: (cause) => setFault(cause instanceof ApiError ? cause.message : "The budget could not be saved. Try again."),
  });
  const sum = rows.reduce((total, row) => total + (Number(row.amount) || 0), 0);
  const left = Math.round((budget.totalBudget - sum) * 100) / 100;
  const used = new Set(rows.map((row) => row.key));
  const change = (id: number, patch: Partial<Draft>) => setRows((list) => list.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setFault("");
    const filled = rows.filter((row) => row.key || row.amount);
    if (filled.some((row) => !row.key)) { setFault("Choose a category for every line, or remove the empty ones."); return; }
    if (filled.some((row) => row.amount.trim() === "" || !Number.isFinite(Number(row.amount)) || Number(row.amount) < 0)) { setFault("Enter an amount of $0 or more for every line."); return; }
    if (left < -0.005) { setFault(`The lines add up to ${cents.format(sum)}, more than the plan's ${cents.format(budget.totalBudget)}.`); return; }
    save.mutate(filled.map((row) => ({ key: row.key as BudgetKey, allocated: Math.round(Number(row.amount) * 100) / 100, note: row.note.trim() || undefined })));
  };
  return (
    <Modal title={`Split ${budget.participantName}'s budget`} icon={PieChart} busy={save.isPending} onClose={onClose} onSubmit={submit} width="max-w-[680px]"
      description={<>Enter the amounts from the NDIS plan ({money.format(budget.totalBudget)} in all). Use a whole purpose, such as Core supports, or a single category when the plan names one.</>}
      footer={<><button type="button" className="secondary-button" onClick={onClose} disabled={save.isPending}>Cancel</button><button type="submit" className="primary-button" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save budget"}</button></>}>
      <div className="grid gap-2.5">
        {rows.map((row) => (
          <div key={row.id} className="grid grid-cols-[minmax(0,1fr)_130px_36px] items-start gap-2 max-sm:grid-cols-[minmax(0,1fr)_36px]">
            <div className="grid gap-1.5">
              <Select ariaLabel="Category" placeholder="Choose a category" searchable value={row.key} onChange={(value) => change(row.id, { key: value as BudgetKey })}
                options={[...categoryOptions.filter((option) => option.key === row.key || !used.has(option.key)).map((option) => ({ value: option.key, label: option.label }))]} />
              <input className="workspace-field" aria-label="Note" maxLength={200} placeholder="Note (optional), e.g. stated support" value={row.note} onChange={(event) => change(row.id, { note: event.target.value })} />
            </div>
            <label className="flex h-10 items-center gap-1 rounded-lg border border-[#d5dcd8] bg-white px-2.5 max-sm:col-start-1 max-sm:row-start-2"><span className="text-muted">$</span><input className="min-w-0 flex-1 border-0 bg-transparent text-right text-[13px] tabular-nums outline-0" inputMode="decimal" aria-label="Amount" placeholder="0" value={row.amount} onChange={(event) => change(row.id, { amount: event.target.value.replace(/[^0-9.]/g, "") })} /></label>
            <button type="button" className="icon-button" aria-label="Remove line" onClick={() => setRows((list) => list.filter((item) => item.id !== row.id))}><Trash2 className="size-4" /></button>
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button type="button" className="secondary-button" onClick={() => setRows((list) => [...list, { id: nextDraft++, key: "", amount: "", note: "" }])} disabled={rows.length >= categoryOptions.length}><Plus className="size-4" />Add a line</button>
          <span className={`text-[13px] tabular-nums ${left < -0.005 ? "font-semibold text-[#b23a52]" : "text-muted"}`}>{left < -0.005 ? `${cents.format(-left)} over the plan's total` : left > 0.005 ? `${cents.format(left)} not in any line` : "Adds up to the plan's total"}</span>
        </div>
        <p className="m-0 text-[12px] leading-5 text-muted">Spending is matched by the NDIS item number on each invoice line and support rate: a category's own line first, then its purpose. Rates with no item number count towards the whole plan only.</p>
        {fault && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] font-medium text-danger">{fault}</p>}
      </div>
    </Modal>
  );
}
