import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, Download, Play, ReceiptText } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { Tip } from "../../../components/Tip";
import { ClaimsEditor } from "../../claims/ClaimsEditor";
import { TableSkeleton } from "../../../components/Skeleton";
import { financeApi, type FinanceSettings, type TimesheetRow } from "../../../liveApi";
import { aud, card, daysAgo, Empty, field, isoDay, problemText, shortDate, Status, td, th } from "./shared";

const time = new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit" });
const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));

function Period({ from, to, onChange }: { from: string; to: string; onChange: (from: string, to: string) => void }) {
  return <div className="flex flex-wrap items-end gap-3">
    <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">From<input type="date" className={field} value={from} max={to} onChange={(event) => onChange(event.target.value, to)} /></label>
    <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">To<input type="date" className={field} value={to} min={from} onChange={(event) => onChange(from, event.target.value)} /></label>
    <div className="flex gap-1.5">{([["Last 7 days", 7], ["Last 14 days", 14]] as const).map(([text, days]) => <button key={text} type="button" className="secondary-button min-h-10!" onClick={() => onChange(daysAgo(days), isoDay(new Date()))}>{text}</button>)}</div>
  </div>;
}

/** Completed shifts as timesheets, grouped by worker. Approving them makes the hours available to pay. */
export function TimesheetsTab({ canManage }: { canManage: boolean }) {
  const queryClient = useQueryClient();
  const [from, setFrom] = useState(daysAgo(14));
  const [to, setTo] = useState(isoDay(new Date()));
  const [chosen, setChosen] = useState<string[]>([]);
  const [opened, setOpened] = useState<string[]>([]);
  const [onlyClaims, setOnlyClaims] = useState(false);
  const sheets = useQuery({ queryKey: ["finance", "timesheets", from, to], queryFn: () => financeApi.timesheets(from, to), enabled: from <= to });
  const all = sheets.data ?? [];
  const claimsWaiting = all.flatMap((row) => row.claims.filter((claim) => claim.status === "pending"));
  const rows = onlyClaims ? all.filter((row) => row.claims.some((claim) => claim.status === "pending")) : all;
  const people = useMemo(() => { const map = new Map<string, TimesheetRow[]>(); for (const row of rows) map.set(row.employeeId, [...(map.get(row.employeeId) ?? []), row]); return [...map.values()]; }, [rows]);
  const toggleOpen = (id: string) => setOpened((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  const pending = rows.filter((row) => row.status === "pending");
  const set = useMutation({
    mutationFn: ({ ids, approved }: { ids: string[]; approved: boolean }) => financeApi.setTimesheets(ids, approved),
    onSuccess: (result, input) => { setChosen([]); void queryClient.invalidateQueries({ queryKey: ["finance"] }); notify(`${result.changed} ${result.changed === 1 ? "timesheet" : "timesheets"} ${input.approved ? "approved, with their travel and expenses" : "returned to awaiting approval"}.`); },
  });
  const exportHours = useMutation({ mutationFn: () => financeApi.download(`/v1/finance/timesheets/export?from=${from}&to=${to}`, `approved-hours-${from}-to-${to}.csv`) });
  const toggle = (id: string) => setChosen((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Period from={from} to={to} onChange={(nextFrom, nextTo) => { setFrom(nextFrom); setTo(nextTo); setChosen([]); }} />
        <div className="flex flex-wrap gap-2">
          <button className="secondary-button" disabled={exportHours.isPending || !rows.some((row) => row.status === "approved")} onClick={() => exportHours.mutate()}><Download className="size-4" />Export approved hours</button>
          {canManage && chosen.length > 0 && <button className="primary-button" disabled={set.isPending} onClick={() => set.mutate({ ids: chosen, approved: true })}><Check className="size-4" />Approve {chosen.length} selected</button>}
          {canManage && chosen.length === 0 && <button className="primary-button" disabled={set.isPending || !pending.length} onClick={() => set.mutate({ ids: pending.map((row) => row.shiftId), approved: true })}><Check className="size-4" />Approve all {pending.length || ""} awaiting</button>}
        </div>
      </div>
      {claimsWaiting.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f1dcb4] bg-[#fdf6e9] px-4 py-2.5 text-[13px] text-[#7a4f00]">
          <span className="inline-flex items-center gap-2"><ReceiptText className="size-4" /><span><strong className="font-semibold">{claimsWaiting.length} travel and expense {claimsWaiting.length === 1 ? "claim is" : "claims are"} waiting</strong>{claimsWaiting.some((claim) => claim.needsReceipt) ? ` · ${claimsWaiting.filter((claim) => claim.needsReceipt).length} need a receipt` : ""}. Approving a timesheet approves its claims too, except any still waiting for a receipt.</span></span>
          <label className="inline-flex items-center gap-2 font-semibold"><input type="checkbox" className="size-4 accent-[var(--color-brand-600)]" checked={onlyClaims} onChange={(event) => setOnlyClaims(event.target.checked)} />Only shifts with claims waiting</label>
        </div>
      )}
      {set.isError && <p role="alert" className="m-0 text-[13px] font-medium text-danger">{problemText(set.error, "Could not update those timesheets.")}</p>}
      {sheets.isLoading ? <div className={`${card} p-4`}><TableSkeleton rows={6} /></div> : rows.length === 0 ? <div className={card}><Empty title="No completed shifts in this period">Timesheets appear here once a shift is completed. Hours come from clock-in and clock-out when both were recorded, otherwise from the roster.</Empty></div> : people.map((list) => {
        const hours = Math.round(list.reduce((sum, row) => sum + row.hours, 0) * 100) / 100;
        const waiting = list.filter((row) => row.status === "pending").length;
        return (
          <section key={list[0].employeeId} className={`${card} overflow-hidden`}>
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-canvas px-4 py-3"><strong className="text-[14.5px] font-semibold text-ink">{list[0].employeeName}</strong><span className="text-[13px] text-muted"><strong className="font-semibold text-ink">{hours} h</strong> across {list.length} {list.length === 1 ? "shift" : "shifts"}{waiting ? ` · ${waiting} awaiting approval` : " · all approved"}</span></header>
            <div className="overflow-x-auto"><table className="w-full min-w-[760px] border-collapse"><tbody>{list.map((row) => { const waitingClaims = row.claims.filter((claim) => claim.status === "pending").length; const open = opened.includes(row.shiftId); return (
              <Fragment key={row.shiftId}>
              <tr className="border-t border-line first:border-t-0">
                <td className={`${td} w-10`}>{canManage && row.status === "pending" && <input type="checkbox" aria-label={`Select ${row.participantName} on ${shortDate(row.date ?? row.startsAt)}`} checked={chosen.includes(row.shiftId)} onChange={() => toggle(row.shiftId)} />}</td>
                <td className={`${td} whitespace-nowrap`}>{shortDate(row.date ?? row.startsAt)}</td><td className={td}>{row.participantName}</td>
                <td className={`${td} whitespace-nowrap text-muted`}>{time.format(new Date(row.startsAt))} – {time.format(new Date(row.endsAt))}</td>
                <td className={`${td} text-right font-semibold tabular-nums`}>{row.hours} h<span className="block text-[11.5px] font-normal text-muted">{row.clocked ? "Clocked" : "From roster"}</span></td>
                <td className={`${td} w-44`}>{row.inPayRun ? <span className="text-[12.5px] font-semibold text-[#16815e]">In a pay run</span> : <Status value={row.status} />}{canManage && row.status === "approved" && !row.inPayRun && <button className="ml-2 border-0 bg-transparent p-0 text-[12px] font-medium text-muted underline" disabled={set.isPending} onClick={() => set.mutate({ ids: [row.shiftId], approved: false })}>Undo</button>}</td>
                <td className={`${td} w-48 text-right`}>
                  <Tip text={row.claims.length ? "See the kilometres, travel time and expenses on this shift" : "Add kilometres, travel time or an expense for this shift"}>
                    <button type="button" aria-expanded={open} onClick={() => toggleOpen(row.shiftId)} className={`inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-[12px] font-semibold transition-colors ${waitingClaims ? "border-[#f1dcb4] bg-[#fdf6e9] text-[#8a5a00]" : "border-line bg-white text-copy hover:border-[#dfe4e1]"}`}>
                      <ReceiptText className="size-3.5" />{row.claims.length ? `${row.claims.length} ${row.claims.length === 1 ? "claim" : "claims"}${waitingClaims ? ` · ${waitingClaims} waiting` : ""}` : "Travel & expenses"}<ChevronDown className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
                    </button>
                  </Tip>
                </td>
              </tr>
              {open && <tr className="bg-[#fcfbfa]"><td colSpan={7} className="px-4 pb-3 pt-1"><div className="sticky left-4 max-w-[calc(100vw-72px)] md:max-w-none"><ClaimsEditor shiftId={row.shiftId} claims={row.claims} canDecide={canManage} canEdit={canManage} refresh={[["finance"]]} empty={<p className="m-0 text-[12.5px] text-muted">Nothing claimed on this shift.</p>} /></div></td></tr>}
              </Fragment>
            ); })}</tbody></table></div>
          </section>
        );
      })}
    </div>
  );
}

/** Pay runs prepared here, or (when another payroll system is used) the hours to hand to it. */
export function PayRunsTab({ canManage, settings, onSetup }: { canManage: boolean; settings?: FinanceSettings; onSetup: () => void }) {
  const queryClient = useQueryClient();
  const external = settings?.payrollMode === "external";
  const runs = useQuery({ queryKey: ["finance", "pay-runs"], queryFn: financeApi.payRuns });
  const [openId, setOpenId] = useState<string | null>(null);
  const detail = useQuery({ queryKey: ["finance", "pay-run", openId], queryFn: () => financeApi.payRun(openId!), enabled: Boolean(openId) });
  const [periodStart, setPeriodStart] = useState(daysAgo(14));
  const [periodEnd, setPeriodEnd] = useState(isoDay(new Date()));
  const [paymentDate, setPaymentDate] = useState(isoDay(new Date()));
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["finance"] });
  const create = useMutation({ mutationFn: () => financeApi.createPayRun({ periodStart, periodEnd, paymentDate }), onSuccess: (run) => { refresh(); setOpenId(run.id); notify(`Pay run started for ${run.people} ${run.people === 1 ? "person" : "people"}.`); } });
  const approve = useMutation({ mutationFn: (id: string) => financeApi.approvePayRun(id), onSuccess: () => { refresh(); notify("Pay run approved."); } });
  const exportRun = useMutation({ mutationFn: (run: { id: string; periodStart: string; periodEnd: string }) => financeApi.download(`/v1/finance/pay-runs/${run.id}/export`, `pay-run-${run.periodStart}-to-${run.periodEnd}.csv`) });
  const exportHours = useMutation({ mutationFn: () => financeApi.download(`/v1/finance/timesheets/export?from=${periodStart}&to=${periodEnd}`, `approved-hours-${periodStart}-to-${periodEnd}.csv`) });
  const list = runs.data ?? [];
  return (
    <div className="grid gap-4">
      <section className={`${card} p-5`}>
        {external ? (
          <div className="grid gap-4">
            <div><h3 className="m-0 text-[16px] font-semibold text-ink">Payroll is run in {settings?.payrollProvider || "another system"}</h3><p className="m-0 mt-1 max-w-[70ch] text-[13.5px] leading-6 text-muted">Pay runs here are switched off so the two never disagree. Approve timesheets in VivaWorkbench, then export the approved hours and import them into {settings?.payrollProvider || "your payroll system"}. <button className="border-0 bg-transparent p-0 font-semibold text-ink underline" onClick={onSetup}>Change this in Set-up</button></p></div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">From<input type="date" className={field} value={periodStart} max={periodEnd} onChange={(event) => setPeriodStart(event.target.value)} /></label>
              <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">To<input type="date" className={field} value={periodEnd} min={periodStart} onChange={(event) => setPeriodEnd(event.target.value)} /></label>
              <button className="primary-button" disabled={exportHours.isPending} onClick={() => exportHours.mutate()}><Download className="size-4" />Export approved hours (CSV)</button>
            </div>
          </div>
        ) : (
          <div className="grid gap-4">
            <div><h3 className="m-0 text-[16px] font-semibold text-ink">Start a pay run</h3><p className="m-0 mt-1 max-w-[70ch] text-[13.5px] leading-6 text-muted">Gathers every approved timesheet in the period that has not been paid, and works out gross pay as hours × each person’s hourly rate. Approved travel time is paid as hours; approved kilometres and expenses are paid back on top, as reimbursements. It is gross pay before tax and super: it does not interpret awards, penalty rates, PAYG or leave.</p></div>
            {canManage && <div className="flex flex-wrap items-end gap-3">
              <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">Period start<input type="date" className={field} value={periodStart} max={periodEnd} onChange={(event) => setPeriodStart(event.target.value)} /></label>
              <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">Period end<input type="date" className={field} value={periodEnd} min={periodStart} onChange={(event) => setPeriodEnd(event.target.value)} /></label>
              <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">Payment date<input type="date" className={field} value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} /></label>
              <button className="primary-button" disabled={create.isPending} onClick={() => create.mutate()}><Play className="size-4" />{create.isPending ? "Starting…" : "Start pay run"}</button>
            </div>}
            {create.isError && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] font-medium text-danger">{problemText(create.error, "Could not start the pay run.")} {/rate/i.test(problemText(create.error, "")) && <button className="border-0 bg-transparent p-0 font-semibold underline" onClick={onSetup}>Set pay rates</button>}</p>}
          </div>
        )}
      </section>
      <div className={`${card} overflow-hidden`}>
        {runs.isLoading ? <div className="p-4"><TableSkeleton rows={3} /></div> : list.length === 0 ? <Empty title="No pay runs yet">{external ? "Pay runs made here before switching to another payroll system would be listed here." : "Approve timesheets, then start a pay run for the period."}</Empty> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[680px] border-collapse"><thead className="bg-canvas"><tr><th className={th}>Period</th><th className={th}>Payment date</th><th className={`${th} text-right`}>People</th><th className={`${th} text-right`}>Hours</th><th className={`${th} text-right`}>Gross</th><th className={`${th} text-right`}>Paid back</th><th className={th}>Status</th></tr></thead>
            <tbody>{list.map((run) => (
              <tr key={run.id} tabIndex={0} role="button" aria-expanded={openId === run.id} onClick={() => setOpenId(openId === run.id ? null : run.id)} onKeyDown={(event) => { if (event.key === "Enter") setOpenId(openId === run.id ? null : run.id); }} className={`cursor-pointer border-t border-line transition-colors hover:bg-[#faf9f8] ${openId === run.id ? "bg-[#f4f6f5]" : ""}`}>
                <td className={`${td} whitespace-nowrap font-semibold`}>{shortDate(run.periodStart)} – {shortDate(run.periodEnd)}</td><td className={`${td} whitespace-nowrap`}>{shortDate(run.paymentDate)}</td>
                <td className={`${td} text-right tabular-nums`}>{run.people}</td><td className={`${td} text-right tabular-nums`}>{run.hours}</td><td className={`${td} text-right font-semibold tabular-nums`}>{aud(run.gross)}</td><td className={`${td} text-right tabular-nums text-copy`}>{run.reimbursements ? aud(run.reimbursements) : "—"}</td><td className={td}><Status value={run.status} /></td>
              </tr>
            ))}</tbody></table></div>
        )}
      </div>
      {openId && detail.data && (
        <section className={`${card} pop-in overflow-hidden`}>
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4"><div><h3 className="m-0 text-[16px] font-semibold text-ink">Pay run · {shortDate(detail.data.periodStart)} – {shortDate(detail.data.periodEnd)}</h3><p className="m-0 mt-0.5 text-[13px] text-muted">{detail.data.people} {detail.data.people === 1 ? "person" : "people"} · {detail.data.hours} hours · {aud(detail.data.gross)} gross, before tax and super{detail.data.reimbursements ? ` · ${aud(detail.data.reimbursements)} paid back for travel and expenses (not wages)` : ""}</p></div>
            <div className="flex gap-2"><button className="secondary-button" disabled={exportRun.isPending} onClick={() => exportRun.mutate(detail.data!)}><Download className="size-4" />Export (CSV)</button>{canManage && detail.data.status === "review" && <button className="primary-button" disabled={approve.isPending} onClick={() => approve.mutate(detail.data!.id)}><Check className="size-4" />Approve pay run</button>}</div></header>
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] border-collapse"><thead className="bg-canvas"><tr><th className={th}>Team member</th><th className={th}>Classification</th><th className={`${th} text-right`}>Hours</th><th className={`${th} text-right`}>Gross pay</th><th className={`${th} text-right`}>Paid back</th><th className={th}>Status</th></tr></thead>
            <tbody>{detail.data.lines.map((line) => <tr key={line.employeeName} className="border-t border-line"><td className={`${td} font-semibold`}>{line.employeeName}</td><td className={td}>{line.classification}</td><td className={`${td} text-right tabular-nums`}>{line.hours}{line.travelMinutes > 0 && <span className="block text-[11.5px] font-normal text-muted">incl. {line.travelMinutes} min travel</span>}</td><td className={`${td} text-right font-semibold tabular-nums`}>{aud(line.gross)}</td>
              <td className={`${td} text-right tabular-nums`}>{line.reimbursements ? <Tip title="Paid back, not wages" text={[line.km ? `${line.km} km` : "", line.expenses ? `${aud(line.expenses)} of expenses` : ""].filter(Boolean).join(" and ") || "Travel and expenses"}><span className="font-semibold text-ink">{aud(line.reimbursements)}</span></Tip> : <span className="text-muted">—</span>}</td><td className={td}><Status value={line.status} /></td></tr>)}</tbody></table></div>
        </section>
      )}
    </div>
  );
}
