import type { FinanceSnapshot } from "../../types";
import type { Invoice, OperationsState, WorkerPay } from "./model";

export type LiveFinance = {
  snapshot: FinanceSnapshot;
};

const cents = (dollars: number) => Math.round((Number(dollars) || 0) * 100);
const label = (status: string) =>
  status
    .replace(/[_-]+/g, " ")
    .replace(/^\w/, (letter) => letter.toUpperCase());

/** Server invoice statuses are free text ("draft", "approved", "paid", …). */
function invoiceStatus(status: string): Invoice["status"] {
  const value = status.toLowerCase();
  if (value === "paid") return "Paid";
  if (["draft", "exception", "rejected", "needs_review", "review"].includes(value))
    return "Draft";
  return "Approved";
}

export function liveInvoice(
  row: FinanceSnapshot["invoices"][number],
): Invoice {
  const [start = "", end = ""] = row.period.split(/\s+[–-]\s+/);
  const amount = cents(row.amount);
  const status = invoiceStatus(row.status);
  return {
    id: row.id,
    participant: row.participant,
    payer: row.payer,
    service: `Service period ${row.period} · ${row.items} ${row.items === 1 ? "line" : "lines"}`,
    date: start,
    // The finance snapshot does not include a due date yet.
    due: "",
    quantity: 1,
    rate: amount,
    // Total is stored as recorded; the GST split is not part of the snapshot.
    gst: false,
    evidence: true,
    status,
    paid: status === "Paid" ? amount : 0,
    statusLabel: label(row.status),
    period: end ? `${start} – ${end}` : row.period,
  };
}

const reviewedStatuses = ["approved", "reviewed", "paid", "finalised", "finalized", "complete", "completed"];

export function liveWorker(
  row: FinanceSnapshot["payroll"][number],
): WorkerPay {
  const reviewed = reviewedStatuses.includes(row.status.toLowerCase());
  return {
    id: row.id,
    name: row.employee,
    role: row.classification,
    hours: row.ordinaryHours,
    rate: 0,
    allowances: cents(row.allowances),
    withholding: cents(row.tax),
    superAmount: cents(row.superannuation),
    leave: row.leaveHours,
    issue: "",
    reviewed,
    grossPay: cents(row.grossPay),
    netPay: cents(row.netPay),
    overtimeHours: row.overtimeHours,
    penaltyHours: row.penaltyHours,
    deductions: cents(row.deductions),
    statusLabel: label(row.status),
  };
}

/** Builds read-only workspace state from the finance API. Areas without a backend stay empty. */
export function liveOperations(snapshot: FinanceSnapshot): OperationsState {
  return {
    invoices: snapshot.invoices.map(liveInvoice),
    workers: snapshot.payroll.map(liveWorker),
    bills: [],
    tasks: [],
    matches: {},
    payApproved: ["approved", "paid", "finalised", "finalized"].includes(
      snapshot.payPeriod?.status.toLowerCase() ?? "",
    ),
    reviews: [],
    audit: [],
  };
}
