import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Tip } from "../../components/Tip";
import { ArrowLeft, CalendarRange, ChevronDown, ChevronRight, CircleDollarSign, Clock3, FileText, Printer, ReceiptText, Wallet } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { ClaimsEditor, lookFor } from "../claims/ClaimsEditor";
import { CountUp } from "../../components/CountUp";
import { Pagination, usePagination } from "../../components/Pagination";
import { Select } from "../../components/Select";
import { Skeleton, TableSkeleton } from "../../components/Skeleton";
import { ApiError, myWorkApi, type Claim, type MyClaim, type MyPayslip, type MyTimesheetRow, type TimesheetState } from "../../liveApi";

const money = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" });
const hours = (value: number) => `${value.toFixed(2).replace(/\.?0+$/, "")}h`;
const longDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const shortDate = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const time = new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit" });
const asDate = (day: string) => new Date(`${day}T00:00:00Z`);
const problem = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);

/** Where a timesheet line is up to, as coloured text. */
export const timesheetLook: Record<TimesheetState, { label: string; colour: string; means: string }> = {
  waiting: { label: "Waiting for approval", colour: "#b86e00", means: "Your shift is done. Your manager still needs to check the hours before they can be paid." },
  approved: { label: "Approved", colour: "#1a6fb0", means: "Your hours are approved and will go into the next pay run." },
  in_pay_run: { label: "In a pay run", colour: "var(--color-ink)", means: "Your hours are in a pay run that is being finalised. You are paid on its pay day." },
  paid: { label: "Paid", colour: "#16815e", means: "These hours were paid. They are on the payslip for that pay day." },
};

const today = () => new Date().toISOString().slice(0, 10);
const daysBefore = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
const periods = [
  { value: "14", label: "Last 2 weeks" }, { value: "28", label: "Last 4 weeks" }, { value: "56", label: "Last 8 weeks" }, { value: "91", label: "Last 3 months" }, { value: "182", label: "Last 6 months" },
];

function NotLinked() {
  return <div className="grid place-items-center gap-2 rounded-2xl border border-line bg-white px-6 py-14 text-center"><span className="grid size-12 place-items-center rounded-full bg-[#f4f6f5] text-ink"><Wallet className="size-5" /></span><strong className="text-sm font-semibold text-ink">Your pay isn't linked yet</strong><p className="m-0 max-w-[44ch] text-[13px] leading-5 text-muted">This business has no team record with your sign-in email. Ask them to check the email they have for you on Workforce.</p></div>;
}

/** The worker's pay: what is not paid yet, timesheets, and payslips. */
export function MyPay() {
  const [section, setSection] = useState<"timesheets" | "payslips">("timesheets");
  const [openSlip, setOpenSlip] = useState<string | null>(null);
  const summary = useQuery({ queryKey: ["my-pay", "summary"], queryFn: myWorkApi.summary, retry: false });
  const data = summary.data;

  if (openSlip) return <PayslipView id={openSlip} onBack={() => setOpenSlip(null)} />;
  if (summary.isLoading) return <div className="grid gap-4"><div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-[108px] rounded-2xl" />)}</div><TableSkeleton rows={5} columns={5} label="Loading your pay" /></div>;
  if (summary.isError) return <div role="alert" className="rounded-2xl border border-danger/20 bg-danger/5 p-6 text-sm text-danger">{problem(summary.error, "Your pay couldn't be loaded.")} <button className="font-semibold underline" onClick={() => summary.refetch()}>Try again</button></div>;
  if (!data?.linked) return <NotLinked />;

  const cards = [
    { icon: Clock3, tone: "bg-[#fbf3d9] text-[#8a6a12]", title: "Not paid yet", value: hours(data.notYetPaid?.hours ?? 0), detail: `${hours(data.notYetPaid?.approvedHours ?? 0)} approved · ${hours(data.notYetPaid?.waitingHours ?? 0)} waiting` },
    { icon: CircleDollarSign, tone: "bg-[#f4f6f5] text-ink", title: "Next payment", value: data.nextPayment ? money.format(data.nextPayment.gross) : "—", detail: data.nextPayment ? `On ${shortDate.format(asDate(data.nextPayment.date))}, before tax` : "No pay run scheduled yet" },
    { icon: ReceiptText, tone: "bg-[#e3f5ec] text-[#16815e]", title: "Last payslip", value: data.lastPayslip ? money.format(data.lastPayslip.gross) : "—", detail: data.lastPayslip ? `${shortDate.format(asDate(data.lastPayslip.date))} · ${hours(data.lastPayslip.hours)}` : "None yet", onClick: data.lastPayslip ? () => setOpenSlip(data.lastPayslip!.id) : undefined },
    { icon: Wallet, tone: "bg-[#f1eafa] text-[#7a4bb5]", title: "Your rate", value: data.hourlyRate ? `${money.format(data.hourlyRate)}/h` : "Not set", detail: data.classification ?? "Ask your employer" },
  ];
  return (
    <div className="grid gap-5">
      <div className="stagger grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        {cards.map((card) => {
          const body = <>
            <span className="flex items-center gap-2.5"><span className={`grid size-8 place-items-center rounded-lg ${card.tone}`}><card.icon size={16} /></span><span className="min-w-0 truncate text-[13px] font-medium text-muted">{card.title}</span></span>
            <strong className="mt-3 block truncate text-[24px] font-semibold leading-none tracking-[-.03em] text-ink tabular-nums"><CountUp value={card.value} /></strong>
            <span className="mt-1.5 block truncate text-xs text-muted">{card.detail}</span>
          </>;
          return card.onClick ? <button key={card.title} type="button" onClick={card.onClick} className="min-w-0 rounded-2xl border border-line bg-white p-4 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-[#dfe4e1] sm:p-5">{body}</button>
            : <div key={card.title} className="min-w-0 rounded-2xl border border-line bg-white p-4 sm:p-5">{body}</div>;
        })}
      </div>
      {data.claims && (data.claims.waiting > 0 || data.claims.approved > 0) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-white px-4 py-3 text-[12.5px] text-muted ring-1 ring-line">
          <span className="inline-flex items-center gap-2 font-semibold text-ink"><ReceiptText className="size-4 text-ink" />Travel and expenses</span>
          {data.claims.waiting > 0 && <span><strong className="font-semibold text-[#b86e00]">{data.claims.waiting} waiting</strong> for approval</span>}
          {data.claims.approved > 0 && <span><strong className="font-semibold text-[#1a6fb0]">{data.claims.approved} approved</strong>, to be paid back</span>}
          {data.claims.km > 0 && <span>{data.claims.km} km</span>}
          {data.claims.expenses > 0 && <span>{money.format(data.claims.expenses)} of expenses</span>}
        </div>
      )}
      <div role="tablist" aria-label="Pay sections" className="flex flex-wrap gap-1.5">
        {([["timesheets", "Timesheets", CalendarRange], ["payslips", "Payslips", FileText]] as const).map(([id, name, Icon]) => <button key={id} role="tab" aria-selected={section === id} onClick={() => setSection(id)} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-[12.5px] font-semibold transition-all max-sm:min-h-11 ${section === id ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-copy hover:border-[#cfd6d2]"}`}><Icon className="size-3.5" />{name}</button>)}
      </div>
      <div key={section} className="animate-[rise-in_.35s_var(--ease-out)_backwards] motion-reduce:animate-none">{section === "timesheets" ? <Timesheets /> : <Payslips onOpen={setOpenSlip} />}</div>
    </div>
  );
}

function Timesheets() {
  const [range, setRange] = useState("28");
  const [filter, setFilter] = useState<TimesheetState | "all">("all");
  const sheets = useQuery({ queryKey: ["my-pay", "timesheets", range], queryFn: () => myWorkApi.timesheets(daysBefore(Number(range) - 1), today()), placeholderData: keepPreviousData });
  const items = useMemo(() => (sheets.data?.items ?? []).filter((item) => filter === "all" || item.state === filter), [sheets.data, filter]);
  const { pageItems, pagination } = usePagination(items, 10);
  const totals = sheets.data?.totals;
  const [opened, setOpened] = useState<string | null>(null);
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Select size="sm" className="w-[170px]" ariaLabel="Period" value={range} onChange={setRange} options={periods} />
        <div className="flex flex-wrap gap-1.5">
          {(["all", "waiting", "approved", "in_pay_run", "paid"] as const).map((state) => <button key={state} type="button" aria-pressed={filter === state} onClick={() => setFilter(state)} className={`rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors ${filter === state ? "border-ink bg-ink text-[#fff]" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>{state === "all" ? "All" : timesheetLook[state].label}</button>)}
        </div>
      </div>
      {totals && <div className="flex flex-wrap gap-x-5 gap-y-1 rounded-xl bg-white px-4 py-3 text-[12.5px] text-muted ring-1 ring-line"><span><strong className="text-[14px] font-semibold text-ink tabular-nums">{hours(totals.hours)}</strong> worked</span>{(["waiting", "approved", "in_pay_run", "paid"] as const).map((state) => <Tip key={state} title={timesheetLook[state].label} text={timesheetLook[state].means} focusable><span><strong className="font-semibold tabular-nums" style={{ color: timesheetLook[state].colour }}>{hours(totals[state === "in_pay_run" ? "inPayRun" : state])}</strong> {timesheetLook[state].label.toLowerCase()}</span></Tip>)}</div>}
      {sheets.isLoading ? <TableSkeleton rows={5} columns={5} label="Loading timesheets" />
        : sheets.isError ? <div role="alert" className="rounded-2xl border border-danger/20 bg-danger/5 p-6 text-sm text-danger">{problem(sheets.error, "Timesheets couldn't be loaded.")} <button className="font-semibold underline" onClick={() => sheets.refetch()}>Try again</button></div>
        : !sheets.data?.linked ? <NotLinked />
        : !items.length ? <p className="m-0 rounded-2xl border border-dashed border-line bg-white px-5 py-8 text-center text-[13px] text-muted">{filter === "all" ? "No completed shifts in this period." : "Nothing in this period is at that stage."}</p>
        : <div className={`overflow-hidden rounded-2xl border border-line bg-white transition-opacity ${sheets.isPlaceholderData ? "opacity-60" : ""}`}>
            <div className="overflow-x-auto"><table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
              <thead><tr className="border-b border-line bg-[#fbfcfb] text-[11.5px] uppercase tracking-[.04em] text-muted"><th className="px-4 py-3 font-semibold">Date</th><th className="px-3 py-3 font-semibold">Participant</th><th className="px-3 py-3 font-semibold">Times</th><th className="px-3 py-3 text-right font-semibold">Hours</th><th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3 text-right font-semibold">Travel & expenses</th></tr></thead>
              <tbody className="stagger">{pageItems.map((item) => (
                <Fragment key={item.shiftId}>
                <tr className="border-b border-[#eef2f0] last:border-0">
                  <td className="whitespace-nowrap px-4 py-3 font-medium text-ink">{shortDate.format(asDate(item.date))}</td>
                  <td className="px-3 py-3 text-copy">{item.participant}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-copy">{item.clockedIn && item.clockedOut ? <>{time.format(new Date(item.clockedIn))} to {time.format(new Date(item.clockedOut))}<small className="block text-[11.5px] text-muted">Clocked</small></> : <>{time.format(new Date(item.rosteredStart))} to {time.format(new Date(item.rosteredEnd))}<small className="block text-[11.5px] text-muted">Rostered</small></>}</td>
                  <td className="px-3 py-3 text-right font-semibold tabular-nums text-ink">{hours(item.hours)}</td>
                  <td className="px-4 py-3"><Tip title={timesheetLook[item.state].label} text={timesheetLook[item.state].means} focusable><span className="text-[12.5px] font-semibold" style={{ color: timesheetLook[item.state].colour }}>{timesheetLook[item.state].label}</span></Tip>{item.paymentDate && <small className="block text-[11.5px] text-muted">{item.state === "paid" ? "Paid" : "Pay day"} {shortDate.format(asDate(item.paymentDate))}</small>}</td>
                  <td className="px-4 py-3 text-right"><ClaimsToggle item={item} open={opened === item.shiftId} onToggle={() => setOpened(opened === item.shiftId ? null : item.shiftId)} /></td>
                </tr>
                {opened === item.shiftId && <tr className="bg-[#fcfbfa]"><td colSpan={6} className="px-4 pb-3 pt-1"><div className="sticky left-4 max-w-[calc(100vw-72px)] md:max-w-none"><ClaimsEditor shiftId={item.shiftId} claims={item.claims.map((claim) => asClaim(claim, item))} refresh={[["my-pay"]]} empty={<p className="m-0 text-[12.5px] text-muted">Nothing claimed for this shift. Add kilometres you drove with the person, or an expense you paid.</p>} /></div></td></tr>}
                </Fragment>
              ))}</tbody>
            </table></div>
            <Pagination {...pagination} label="shifts" />
          </div>}
    </div>
  );
}

/** A worker's own claim in the shape the claims editor shows. */
const asClaim = (claim: MyClaim, item: MyTimesheetRow): Claim => ({ ...claim, shiftId: item.shiftId, billable: true, invoiced: false, createdAt: "", date: item.date, receiptName: undefined, decidedAt: undefined });

function ClaimsToggle({ item, open, onToggle }: { item: MyTimesheetRow; open: boolean; onToggle: () => void }) {
  const count = item.claims.length;
  const worst = item.claims.find((claim) => claim.status === "rejected") ?? item.claims.find((claim) => claim.needsReceipt) ?? item.claims.find((claim) => claim.status === "pending") ?? item.claims[0];
  const look = worst ? lookFor(worst) : undefined;
  return <button type="button" aria-expanded={open} onClick={onToggle} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 text-[12px] font-semibold text-copy transition-colors hover:border-[#dfe4e1]">
    {count ? <><span className="tabular-nums">{count}</span><span style={{ color: look?.colour }}>{look?.label}</span></> : "Add"}<ChevronDown className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
  </button>;
}

function Payslips({ onOpen }: { onOpen: (id: string) => void }) {
  const slips = useQuery({ queryKey: ["my-pay", "payslips"], queryFn: myWorkApi.payslips });
  const { pageItems, pagination } = usePagination(slips.data?.items ?? [], 10);
  if (slips.isLoading) return <TableSkeleton rows={4} columns={4} label="Loading payslips" />;
  if (slips.isError) return <div role="alert" className="rounded-2xl border border-danger/20 bg-danger/5 p-6 text-sm text-danger">{problem(slips.error, "Payslips couldn't be loaded.")} <button className="font-semibold underline" onClick={() => slips.refetch()}>Try again</button></div>;
  if (!slips.data?.linked) return <NotLinked />;
  if (!slips.data.items.length) return <p className="m-0 rounded-2xl border border-dashed border-line bg-white px-5 py-8 text-center text-[13px] text-muted">No payslips yet. They appear here once a pay run with your hours is approved.</p>;
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white">
      <ul className="stagger m-0 list-none p-0">{pageItems.map((slip) => (
        <li key={slip.id} className="border-t border-[#ecf0ed] first:border-t-0">
          <button type="button" onClick={() => onOpen(slip.id)} className="grid w-full grid-cols-[40px_minmax(0,1fr)_auto_18px] items-center gap-3 border-0 bg-white px-4 py-3.5 text-left transition-colors hover:bg-[#fffaf5]">
            <span className="grid size-10 place-items-center rounded-xl bg-[#e3f5ec] text-[#16815e]"><ReceiptText className="size-4" /></span>
            <span className="min-w-0"><strong className="block truncate text-[14px] font-semibold text-ink">Paid {longDate.format(asDate(slip.paymentDate))}</strong><span className="block truncate text-[12.5px] text-muted">{shortDate.format(asDate(slip.periodStart))} to {shortDate.format(asDate(slip.periodEnd))} · {hours(slip.hours)}{slip.reimbursements ? ` · ${money.format(slip.reimbursements)} paid back` : ""}</span></span>
            <strong className="text-[15px] font-semibold tabular-nums text-ink">{money.format(slip.gross)}</strong>
            <ChevronRight className="size-4 text-[#b4bdb8]" />
          </button>
        </li>
      ))}</ul>
      <Pagination {...pagination} label="payslips" />
    </div>
  );
}

/** One payslip, laid out like a paper one, with a Print button. */
export function PayslipView({ id, onBack }: { id: string; onBack: () => void }) {
  const slip = useQuery({ queryKey: ["my-pay", "payslip", id], queryFn: () => myWorkApi.payslip(id) });
  return (
    <div className="grid min-w-0 gap-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <button type="button" className="secondary-button" onClick={onBack}><ArrowLeft className="size-4" />Back to pay</button>
        {slip.data && <button type="button" className="primary-button" onClick={() => window.print()}><Printer className="size-4" />Print or save as PDF</button>}
      </div>
      {slip.isLoading ? <Skeleton className="h-[520px] rounded-2xl" />
        : slip.isError || !slip.data ? <div role="alert" className="rounded-2xl border border-danger/20 bg-danger/5 p-6 text-sm text-danger">{problem(slip.error, "This payslip couldn't be opened.")}</div>
        : <PayslipPaper slip={slip.data} />}
    </div>
  );
}

function PayslipPaper({ slip }: { slip: MyPayslip }) {
  const row = "flex items-baseline justify-between gap-4 border-b border-[#eef2f0] py-2 text-[13.5px] last:border-0";
  return (
    <article className="payslip-paper pop-in mx-auto w-full min-w-0 max-w-[760px] rounded-2xl border border-line bg-white p-5 shadow-[0_18px_40px_-28px_rgba(20,22,26,.4)] sm:p-8" aria-label="Payslip">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-ink pb-4">
        <div><p className="m-0 text-[11px] font-semibold uppercase tracking-[.1em] text-muted">Payslip</p><h2 className="m-0 mt-1 text-[22px]! font-semibold!">{slip.employer.name}</h2>{slip.employer.abn && <p className="m-0 mt-0.5 text-[12.5px] text-muted">ABN {slip.employer.abn}</p>}</div>
        <div className="text-right"><p className="m-0 text-[12px] text-muted">Paid on</p><strong className="text-[16px] font-semibold text-ink">{longDate.format(asDate(slip.paymentDate))}</strong><p className="m-0 mt-0.5 text-[12.5px] text-muted">Pay period {shortDate.format(asDate(slip.periodStart))} to {shortDate.format(asDate(slip.periodEnd))}</p></div>
      </header>
      <section className="grid gap-4 py-4 sm:grid-cols-2">
        <div><p className="m-0 text-[11.5px] font-semibold uppercase tracking-[.06em] text-muted">Employee</p><p className="m-0 mt-1 text-[14px] font-semibold text-ink">{slip.employee.name}</p><p className="m-0 text-[12.5px] text-copy">{slip.employee.classification}</p></div>
        <div className="sm:text-right"><p className="m-0 text-[11.5px] font-semibold uppercase tracking-[.06em] text-muted">Ordinary hourly rate</p><p className="m-0 mt-1 text-[14px] font-semibold text-ink">{money.format(slip.hourlyRate)} an hour</p></div>
      </section>
      <section className="rounded-xl bg-canvas p-4">
        <div className={row}><span className="text-copy">Ordinary hours{slip.travelTime ? ", including travel time" : ""}</span><span className="tabular-nums text-ink">{hours(slip.hours)} × {money.format(slip.hourlyRate)}</span></div>
        {slip.travelTime && <div className={row}><span className="pl-3 text-[12.5px] text-muted">of which travel between shifts</span><span className="text-[12.5px] tabular-nums text-muted">{slip.travelTime.minutes} min · {money.format(slip.travelTime.amount)}</span></div>}
        <div className={`${row} text-[15px]`}><strong className="font-semibold text-ink">Gross pay</strong><strong className="text-[18px] font-semibold tabular-nums text-ink">{money.format(slip.gross)}</strong></div>
        <div className={row}><span className="text-copy">Year to date (from {shortDate.format(asDate(slip.yearToDate.from))})</span><span className="tabular-nums text-ink">{money.format(slip.yearToDate.gross)} · {hours(slip.yearToDate.hours)}</span></div>
      </section>
      {slip.reimbursements && slip.reimbursements.total > 0 && (
        <section className="mt-3 rounded-xl border border-[#cfe3f3] bg-[#f4f9fd] p-4">
          <div className="flex items-baseline justify-between gap-4"><strong className="text-[14px] font-semibold text-ink">Paid back to you</strong><strong className="text-[16px] font-semibold tabular-nums text-ink">{money.format(slip.reimbursements.total)}</strong></div>
          <p className="m-0 mt-0.5 text-[12px] text-muted">Money you spent or kilometres you drove for work. These are reimbursements, not wages.</p>
          <div className="mt-2 grid">
            {slip.reimbursements.km && <div className={row}><span className="text-copy">Kilometres</span><span className="tabular-nums text-ink">{slip.reimbursements.km.km} km × {money.format(slip.reimbursements.km.rate)} = {money.format(slip.reimbursements.km.amount)}</span></div>}
            {slip.reimbursements.expenses.map((expense) => <div key={expense.id} className={row}><span className="text-copy">{shortDate.format(asDate(expense.date))} · {expense.label}{expense.note ? ` · ${expense.note}` : ""}</span><span className="tabular-nums text-ink">{money.format(expense.amount)}</span></div>)}
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-[#cfe3f3] pt-2 text-[13.5px]"><span className="font-semibold text-ink">Gross pay and reimbursements</span><span className="font-semibold tabular-nums text-ink">{money.format(Math.round((slip.gross + slip.reimbursements.total) * 100) / 100)}</span></div>
        </section>
      )}
      <p className="m-0 mt-3 rounded-lg border border-[#ecdcae] bg-[#fdf8e7] px-3 py-2 text-[12.5px] leading-5 text-[#6f5510]">{slip.taxAndSuper}</p>
      {slip.shifts.length > 0 && (
        <section className="mt-5">
          <h3 className="m-0 mb-2 text-[12px]! font-semibold! uppercase tracking-[.06em] text-muted">Shifts in this pay</h3>
          <div className="overflow-x-auto"><table className="w-full min-w-[480px] border-collapse text-left text-[13px]">
            <thead><tr className="border-b border-line text-[11.5px] uppercase tracking-[.04em] text-muted"><th className="py-2 pr-3 font-semibold">Date</th><th className="py-2 pr-3 font-semibold">Participant</th><th className="py-2 pr-3 text-right font-semibold">Hours</th><th className="py-2 text-right font-semibold">Amount</th></tr></thead>
            <tbody>{slip.shifts.map((shift) => <tr key={shift.shiftId} className="border-b border-[#eef2f0] last:border-0"><td className="whitespace-nowrap py-2 pr-3 text-ink">{shortDate.format(asDate(shift.date))}</td><td className="py-2 pr-3 text-copy">{shift.participant}</td><td className="py-2 pr-3 text-right tabular-nums">{hours(shift.hours)}</td><td className="py-2 text-right tabular-nums">{money.format(shift.amount)}</td></tr>)}</tbody>
          </table></div>
        </section>
      )}
    </article>
  );
}
