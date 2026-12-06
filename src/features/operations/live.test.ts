import { describe, expect, it } from "vitest";
import { liveOperations } from "./live";
import { gross, net, total } from "./model";

describe("live finance mapping", () => {
  const state = liveOperations({
    invoices: [
      { id: "INV-1", participant: "A B", payer: "NDIA", period: "2026-08-01 – 2026-08-31", amount: 2145.6, status: "approved", items: 1 },
      { id: "INV-2", participant: "C D", payer: "Self managed", period: "2026-08-01 – 2026-08-31", amount: 864.2, status: "paid", items: 1 },
    ],
    payroll: [
      { id: "P1", employee: "E F", classification: "SCHADS 3.2", ordinaryHours: 70, overtimeHours: 2, penaltyHours: 4, allowances: 40, grossPay: 3200.5, tax: 600, superannuation: 368.06, deductions: 10, netPay: 2590.5, leaveHours: 12, status: "review" },
    ],
    payPeriod: { id: "pp", periodStart: "2026-09-01", periodEnd: "2026-09-14", paymentDate: "2026-09-17", status: "review" },
  });
  it("maps invoice totals in cents and statuses", () => {
    expect(state.invoices.map(total)).toEqual([214560, 86420]);
    expect(state.invoices.map((row) => row.status)).toEqual(["Approved", "Paid"]);
    expect(state.invoices[1].paid).toBe(86420);
    expect(state.invoices[0].date).toBe("2026-08-01");
  });
  it("uses stored payroll figures and leaves unsupported areas empty", () => {
    expect(gross(state.workers[0])).toBe(320050);
    expect(net(state.workers[0])).toBe(259050);
    expect(state.workers[0].reviewed).toBe(false);
    expect(state.bills).toEqual([]);
    expect(state.audit).toEqual([]);
    expect(state.payApproved).toBe(false);
  });
});
