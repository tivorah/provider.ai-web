import type { ReactNode } from "react";

export const aud = (amount: number) => new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(amount);
const dayFormat = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric" });
/** "2026-11-21" as "21 Nov 2026", without shifting the day across time zones. */
export const shortDate = (iso: string) => dayFormat.format(new Date(`${iso.slice(0, 10)}T12:00:00`));
export const isoDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export const daysAgo = (days: number) => { const date = new Date(); date.setDate(date.getDate() - days); return isoDay(date); };
export const payerName = { plan_managed: "Plan managed", self_managed: "Self managed", ndia_managed: "NDIA managed" } as Record<string, string>;

const tone: Record<string, string> = {
  draft: "text-[#5f6672]", approved: "text-[#1a5f9c]", sent: "text-ink", paid: "text-[#16815e]", void: "text-[#8a8d84] line-through", overdue: "text-danger",
  pending: "text-[#8a5a00]", review: "text-[#8a5a00]",
};
const label: Record<string, string> = { draft: "Draft", approved: "Approved", sent: "Sent", paid: "Paid", void: "Void", overdue: "Overdue", pending: "Awaiting approval", review: "In review" };
/** A status shown as coloured text. */
export const Status = ({ value }: { value: string }) => <span className={`whitespace-nowrap text-[12.5px] font-semibold ${tone[value] ?? "text-muted"}`}>{label[value] ?? value}</span>;

export const card = "rounded-2xl border border-line bg-white";
export const th = "px-4 py-2.5 text-left text-[11.5px] font-semibold uppercase tracking-[.05em] text-muted";
export const td = "px-4 py-3 text-[13.5px] text-ink";
export const field = "workspace-field min-h-10";
export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="grid justify-items-center gap-2.5 px-6 py-14 text-center"><strong className="text-[16px] font-semibold text-ink">{title}</strong>{children && <p className="m-0 max-w-[52ch] text-[13.5px] leading-6 text-muted">{children}</p>}{action}</div>;
}
export const problemText = (cause: unknown, fallback: string) => (cause instanceof Error && "status" in cause ? cause.message : fallback);
