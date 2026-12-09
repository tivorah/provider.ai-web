import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, FileText, Plus, Printer, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Pagination, usePagination } from "../../../components/Pagination";
import { TableSkeleton } from "../../../components/Skeleton";
import { financeApi, type InvoiceDetail, type InvoiceSummary } from "../../../liveApi";
import { Modal } from "../../access/live/shared";
import { aud, card, daysAgo, Empty, field, isoDay, payerName, problemText, shortDate, Status, td, th } from "./shared";

const filters = ["all", "draft", "approved", "sent", "overdue", "paid", "void"] as const;
const shown = (invoice: InvoiceSummary) => (invoice.overdue ? "overdue" : invoice.status);
const escape = (text: string) => text.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

/** A clean, printable invoice in its own window. Everything typed by a person is escaped before it is written out. */
function printInvoice(invoice: InvoiceDetail) {
  const rows = invoice.lines.map((line) => `<tr><td>${shortDate(line.serviceDate)}</td><td>${escape(line.description)}<br><small>${escape(line.code)}</small></td><td class="n">${line.quantity}</td><td class="n">${aud(line.unitAmount)}</td><td class="n">${aud(line.lineTotal)}</td></tr>`).join("");
  const page = `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><title>${escape(invoice.reference)}</title><style>
    body{font:14px/1.5 system-ui,sans-serif;color:#1f2532;margin:40px;max-width:820px}h1{font-size:28px;margin:0}table{width:100%;border-collapse:collapse;margin-top:24px}
    th{text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#6b7483;border-bottom:2px solid #1f2532;padding:8px 6px}td{padding:9px 6px;border-bottom:1px solid #e2e7e4;vertical-align:top}
    .n{text-align:right;white-space:nowrap}small{color:#6b7483}.top{display:flex;justify-content:space-between;gap:24px}.box{margin-top:22px}.tot{margin-top:14px;margin-left:auto;width:280px}.tot div{display:flex;justify-content:space-between;padding:4px 6px}.tot .t{font-weight:700;font-size:17px;border-top:2px solid #1f2532;margin-top:4px;padding-top:8px}
    pre{font:inherit;white-space:pre-wrap;margin:6px 0 0}@media print{body{margin:16mm}}</style></head><body>
    <div class="top"><div><h1>Tax invoice</h1><div>${escape(invoice.reference)}</div></div><div style="text-align:right"><strong>${escape(invoice.issuer.name)}</strong>${invoice.issuer.abn ? `<br>ABN ${escape(invoice.issuer.abn)}` : ""}</div></div>
    <div class="top box"><div><small>Bill to</small><br><strong>${escape(invoice.payerName)}</strong><br>${escape(payerName[invoice.payerType] ?? invoice.payerType)}${invoice.payerEmail ? `<br>${escape(invoice.payerEmail)}` : ""}<br><small>Participant</small> ${escape(invoice.participantName)}</div>
    <div style="text-align:right"><small>Service period</small><br>${shortDate(invoice.periodStart)} to ${shortDate(invoice.periodEnd)}<br><small>Issued</small> ${shortDate(invoice.createdAt)}${invoice.dueDate ? `<br><small>Due</small> ${shortDate(invoice.dueDate)}` : ""}</div></div>
    <table><thead><tr><th>Date</th><th>Support</th><th class="n">Qty</th><th class="n">Rate</th><th class="n">Amount</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="tot"><div><span>Subtotal</span><span>${aud(invoice.subtotal)}</span></div><div><span>GST</span><span>${aud(invoice.tax)}</span></div><div class="t"><span>Total</span><span>${aud(invoice.total)}</span></div></div>
    ${invoice.issuer.paymentDetails ? `<div class="box"><small>How to pay</small><pre>${escape(invoice.issuer.paymentDetails)}</pre></div>` : ""}
    <script>window.onload=function(){window.print()}<\/script></body></html>`;
  const view = window.open("", "_blank");
  if (view) { view.document.write(page); view.document.close(); }
}

/** Choose a period, see what can be invoiced for each participant and what is missing, then create the drafts. */
function CreateInvoices({ onClose, onSetup }: { onClose: () => void; onSetup: () => void }) {
  const queryClient = useQueryClient();
  const [from, setFrom] = useState(daysAgo(14));
  const [to, setTo] = useState(isoDay(new Date()));
  const [left, setLeft] = useState<string[]>([]);
  const preview = useQuery({ queryKey: ["finance", "unbilled", from, to], queryFn: () => financeApi.unbilled(from, to), enabled: from <= to });
  const groups = preview.data ?? [];
  const ready = groups.filter((group) => !group.problem && !left.includes(group.participantId));
  const blocked = groups.filter((group) => group.problem);
  const create = useMutation({
    mutationFn: () => financeApi.generateInvoices({ from, to, participantIds: ready.map((group) => group.participantId) }),
    onSuccess: (result) => { void queryClient.invalidateQueries({ queryKey: ["finance"] }); window.dispatchEvent(new CustomEvent("provider-notice", { detail: `${result.created.length} draft ${result.created.length === 1 ? "invoice" : "invoices"} created.` })); onClose(); },
  });
  const total = ready.reduce((sum, group) => sum + group.amount, 0);
  return (
    <Modal title="Create invoices" description="One draft invoice per participant, with a line for each completed shift in the period. Nothing is sent until you approve it." icon={FileText} busy={create.isPending} onClose={onClose} width="max-w-[760px]"
      footer={<><button className="secondary-button" onClick={onClose} disabled={create.isPending}>Cancel</button><button className="primary-button" disabled={!ready.length || create.isPending} onClick={() => create.mutate()}>{create.isPending ? "Creating…" : `Create ${ready.length || ""} draft ${ready.length === 1 ? "invoice" : "invoices"}`.replace("  ", " ")}</button></>}>
      <div className="grid gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">From<input type="date" className={field} value={from} max={to} onChange={(event) => setFrom(event.target.value)} /></label>
          <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">To<input type="date" className={field} value={to} min={from} onChange={(event) => setTo(event.target.value)} /></label>
          <div className="flex gap-1.5">{([["Last 7 days", 7], ["Last 14 days", 14], ["Last 30 days", 30]] as const).map(([text, days]) => <button key={text} type="button" className="secondary-button min-h-10!" onClick={() => { setFrom(daysAgo(days)); setTo(isoDay(new Date())); }}>{text}</button>)}</div>
        </div>
        {preview.isLoading ? <TableSkeleton rows={4} /> : groups.length === 0 ? <Empty title="Nothing to invoice in this period">There are no completed shifts, or approved travel and expenses, here that have not already been invoiced.</Empty> : (
          <div className={`${card} overflow-hidden`}>
            <table className="w-full border-collapse"><thead className="bg-canvas"><tr><th className={th} /><th className={th}>Participant</th><th className={th}>Bill to</th><th className={`${th} text-right`}>Shifts</th><th className={`${th} text-right`}>Hours</th><th className={`${th} text-right`}>Amount</th></tr></thead>
              <tbody>{groups.map((group) => { const on = !group.problem && !left.includes(group.participantId); return (
                <tr key={group.participantId} className="border-t border-line">
                  <td className={`${td} w-10`}><input type="checkbox" aria-label={`Include ${group.participantName}`} checked={on} disabled={Boolean(group.problem)} onChange={() => setLeft((current) => (on ? [...current, group.participantId] : current.filter((id) => id !== group.participantId)))} /></td>
                  <td className={td}><strong className="font-semibold">{group.participantName}</strong>{group.problem && <span className="mt-0.5 block text-[12.5px] font-medium text-danger">{group.problem}</span>}{group.claims > 0 && <span className="mt-0.5 block text-[12px] text-muted">Includes {group.claims} travel and expense {group.claims === 1 ? "line" : "lines"} · {aud(group.claimAmount)}</span>}{group.claimsHeld && <span className="mt-0.5 block text-[12px] font-medium text-[#8a5a00]">{group.claimsHeld}</span>}{group.budget && <a href="#/budgets" className={`mt-0.5 block text-[12px] font-medium no-underline hover:underline ${group.budget.status === "over" ? "text-[#b23a52]" : "text-[#b4480c]"}`}>Plan budget: {group.budget.label === "Whole plan" ? "the plan" : group.budget.label} {group.budget.status === "over" ? (group.budget.remaining < 0 ? `is ${aud(-group.budget.remaining)} over` : "is booked past what is left") : group.budget.runOutOn ? `runs out about ${new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${group.budget.runOutOn}T00:00:00Z`))}` : "is running out"}. Check before you invoice.</a>}</td>
                  <td className={td}>{group.payerName || "—"}<span className="block text-[12px] text-muted">{payerName[group.payerType]}</span></td>
                  <td className={`${td} text-right tabular-nums`}>{group.shifts}</td><td className={`${td} text-right tabular-nums`}>{group.hours}</td><td className={`${td} text-right font-semibold tabular-nums`}>{group.problem ? "—" : aud(group.amount)}</td>
                </tr>
              ); })}</tbody>
              {ready.length > 0 && <tfoot><tr className="border-t-2 border-line bg-canvas"><td className={td} colSpan={5}><strong>Total for {ready.length} {ready.length === 1 ? "invoice" : "invoices"}</strong></td><td className={`${td} text-right text-[15px] font-semibold tabular-nums`}>{aud(total)}</td></tr></tfoot>}
            </table>
          </div>
        )}
        {blocked.length > 0 && <p className="m-0 rounded-xl border border-warning/30 bg-warning/5 p-3 text-[13px] leading-6 text-copy">{blocked.length} {blocked.length === 1 ? "participant needs" : "participants need"} a rate or billing contact before they can be invoiced. <button type="button" className="border-0 bg-transparent p-0 font-semibold text-ink underline" onClick={() => { onClose(); onSetup(); }}>Fix in Set-up</button></p>}
        {create.isError && <p role="alert" className="m-0 text-[13px] font-medium text-danger">{problemText(create.error, "Could not create the invoices. Try again.")}</p>}
      </div>
    </Modal>
  );
}

function InvoiceDrawer({ invoiceId, canManage, onClose }: { invoiceId: string; canManage: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const detail = useQuery({ queryKey: ["finance", "invoice", invoiceId], queryFn: () => financeApi.invoice(invoiceId) });
  const [paidOn, setPaidOn] = useState(isoDay(new Date()));
  const [confirmVoid, setConfirmVoid] = useState(false);
  const act = useMutation({
    mutationFn: (action: "approve" | "send" | "pay" | "void") => financeApi.invoiceAction(invoiceId, action, action === "pay" ? paidOn : undefined),
    onSuccess: (invoice) => { queryClient.setQueryData(["finance", "invoice", invoiceId], invoice); void queryClient.invalidateQueries({ queryKey: ["finance"] }); void queryClient.invalidateQueries({ queryKey: ["dashboard"] }); setConfirmVoid(false); },
  });
  const invoice = detail.data;
  return (
    <div className="fixed inset-0 z-[110] flex justify-end app-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside role="dialog" aria-label="Invoice" className="flex h-full w-full max-w-[720px] flex-col bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-line p-6">
          <div className="min-w-0"><h2 className="m-0 text-[20px]! font-semibold!">{invoice?.reference ?? "Invoice"}</h2>{invoice && <p className="m-0 mt-1 flex flex-wrap items-center gap-x-3 text-[13px] text-muted"><Status value={shown(invoice)} /><span>{invoice.participantName}</span><span>{shortDate(invoice.periodStart)} to {shortDate(invoice.periodEnd)}</span></p>}</div>
          <button className="icon-button" aria-label="Close" onClick={onClose}><X className="size-4" /></button>
        </header>
        {!invoice ? <div className="p-6"><TableSkeleton rows={5} /></div> : (
          <>
            <div className="grid content-start gap-5 overflow-y-auto p-6">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-line p-4"><span className="text-[11.5px] font-semibold uppercase tracking-[.05em] text-muted">Bill to</span><strong className="mt-1 block text-[15px] font-semibold text-ink">{invoice.payerName}</strong><span className="block text-[13px] text-muted">{payerName[invoice.payerType] ?? invoice.payerType}{invoice.payerEmail && ` · ${invoice.payerEmail}`}</span></div>
                <div className="rounded-xl border border-line p-4"><span className="text-[11.5px] font-semibold uppercase tracking-[.05em] text-muted">Total</span><strong className="mt-1 block text-[24px] font-semibold leading-7 tabular-nums text-ink">{aud(invoice.total)}</strong><span className="block text-[13px] text-muted">{invoice.status === "paid" && invoice.paidAt ? `Paid ${shortDate(invoice.paidAt)}` : invoice.dueDate ? `Due ${shortDate(invoice.dueDate)}` : "Not sent yet"}</span></div>
              </div>
              <div className={`${card} overflow-x-auto`}>
                <table className="w-full min-w-[520px] border-collapse"><thead className="bg-canvas"><tr><th className={th}>Date</th><th className={th}>Support</th><th className={`${th} text-right`}>Qty</th><th className={`${th} text-right`}>Rate</th><th className={`${th} text-right`}>Amount</th></tr></thead>
                  <tbody>{invoice.lines.map((line) => <tr key={line.id} className="border-t border-line"><td className={`${td} whitespace-nowrap`}>{shortDate(line.serviceDate)}</td><td className={td}>{line.description}<span className="block text-[12px] text-muted">{line.code}</span></td><td className={`${td} text-right tabular-nums`}>{line.quantity}</td><td className={`${td} text-right tabular-nums`}>{aud(line.unitAmount)}</td><td className={`${td} text-right font-semibold tabular-nums`}>{aud(line.lineTotal)}</td></tr>)}</tbody>
                  <tfoot className="bg-canvas"><tr className="border-t border-line"><td className={td} colSpan={4}>Subtotal</td><td className={`${td} text-right tabular-nums`}>{aud(invoice.subtotal)}</td></tr><tr><td className={td} colSpan={4}>GST</td><td className={`${td} text-right tabular-nums`}>{aud(invoice.tax)}</td></tr><tr className="border-t-2 border-line"><td className={`${td} font-semibold`} colSpan={4}>Total</td><td className={`${td} text-right text-[15px] font-semibold tabular-nums`}>{aud(invoice.total)}</td></tr></tfoot>
                </table>
              </div>
              {act.isError && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] font-medium text-danger">{problemText(act.error, "That did not work. Try again.")}</p>}
            </div>
            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line p-4">
              <button className="secondary-button" onClick={() => printInvoice(invoice)}><Printer className="size-4" />Print or save as PDF</button>
              {canManage && <div className="flex flex-wrap items-center gap-2">
                {["draft", "approved", "sent"].includes(invoice.status) && (confirmVoid ? <><span className="text-[13px] text-copy">Void this invoice? Its shifts can then be invoiced again.</span><button className="secondary-button" onClick={() => setConfirmVoid(false)}>Keep</button><button className="primary-button bg-danger!" disabled={act.isPending} onClick={() => act.mutate("void")}>Void invoice</button></> : <button className="secondary-button text-danger" onClick={() => setConfirmVoid(true)}>Void</button>)}
                {!confirmVoid && invoice.status === "draft" && <button className="primary-button" disabled={act.isPending} onClick={() => act.mutate("approve")}><Check className="size-4" />Approve</button>}
                {!confirmVoid && invoice.status === "approved" && <button className="primary-button" disabled={act.isPending} onClick={() => act.mutate("send")}>Mark as sent</button>}
                {!confirmVoid && ["sent", "approved"].includes(invoice.status) && <><input type="date" aria-label="Date paid" className={`${field} w-auto`} value={paidOn} max={isoDay(new Date())} onChange={(event) => setPaidOn(event.target.value)} /><button className={invoice.status === "sent" ? "primary-button" : "secondary-button"} disabled={act.isPending} onClick={() => act.mutate("pay")}>Record payment</button></>}
              </div>}
            </footer>
          </>
        )}
      </aside>
    </div>
  );
}

export function InvoicesTab({ canManage, onSetup }: { canManage: boolean; onSetup: () => void }) {
  const invoices = useQuery({ queryKey: ["finance", "invoices"], queryFn: financeApi.invoices });
  const [filter, setFilter] = useState<(typeof filters)[number]>("all");
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const all = invoices.data ?? [];
  const visible = useMemo(() => all.filter((invoice) => filter === "all" || shown(invoice) === filter), [all, filter]);
  const { pageItems, pagination } = usePagination(visible);
  const count = (value: string) => (value === "all" ? all.length : all.filter((invoice) => shown(invoice) === value).length);
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Invoice status">{filters.filter((value) => value === "all" || count(value) > 0 || value === filter).map((value) => <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium capitalize transition-colors ${filter === value ? "border-pine-900 bg-pine-900 text-[#fff]" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>{value}<span className={`text-[11.5px] ${filter === value ? "text-[#fff]/70" : "text-muted"}`}>{count(value)}</span></button>)}</div>
        {canManage && <button className="primary-button" onClick={() => setCreating(true)}><Plus className="size-4" />Create invoices</button>}
      </div>
      <div className={`${card} overflow-hidden`}>
        {invoices.isLoading ? <div className="p-4"><TableSkeleton rows={6} /></div> : invoices.isError ? <Empty title="Invoices could not be loaded" action={<button className="secondary-button" onClick={() => invoices.refetch()}>Try again</button>} /> : visible.length === 0 ? (
          <Empty title={all.length ? "No invoices with this status" : "No invoices yet"} action={canManage && !all.length ? <button className="primary-button" onClick={() => setCreating(true)}><Plus className="size-4" />Create invoices</button> : undefined}>{all.length ? undefined : "Invoices are built from completed shifts. Choose a period and VivaWorkbench drafts one invoice per participant."}</Empty>
        ) : (
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] border-collapse"><thead className="bg-canvas"><tr><th className={th}>Invoice</th><th className={th}>Participant</th><th className={th}>Bill to</th><th className={th}>Service period</th><th className={`${th} text-right`}>Total</th><th className={th}>Status</th></tr></thead>
            <tbody>{pageItems.map((invoice) => (
              <tr key={invoice.id} tabIndex={0} role="button" onClick={() => setOpenId(invoice.id)} onKeyDown={(event) => { if (event.key === "Enter") setOpenId(invoice.id); }} className="cursor-pointer border-t border-line transition-colors hover:bg-[#faf9f8] focus-visible:bg-[#faf9f8] focus-visible:outline-0">
                <td className={`${td} font-semibold`}>{invoice.reference}<span className="block text-[12px] font-normal text-muted">{invoice.lineCount} {invoice.lineCount === 1 ? "line" : "lines"}</span></td><td className={td}>{invoice.participantName}</td>
                <td className={td}>{invoice.payerName}<span className="block text-[12px] text-muted">{payerName[invoice.payerType] ?? invoice.payerType}</span></td><td className={`${td} whitespace-nowrap`}>{shortDate(invoice.periodStart)} – {shortDate(invoice.periodEnd)}</td>
                <td className={`${td} text-right font-semibold tabular-nums`}>{aud(invoice.total)}</td><td className={td}><Status value={shown(invoice)} />{invoice.dueDate && invoice.status === "sent" && <span className="block text-[12px] text-muted">Due {shortDate(invoice.dueDate)}</span>}</td>
              </tr>
            ))}</tbody></table></div>
        )}
        <Pagination {...pagination} label="invoices" />
      </div>
      {creating && <CreateInvoices onClose={() => setCreating(false)} onSetup={onSetup} />}
      {openId && <InvoiceDrawer invoiceId={openId} canManage={canManage} onClose={() => setOpenId(null)} />}
    </div>
  );
}
