/**
 * Billing: the business's plan, what it costs for the team today, choosing or switching plans (monthly or yearly),
 * and Stripe's page for the card and invoices. Plus the banner the workspace shows when the trial is ending, has
 * ended, a payment failed, or something needs a bigger plan.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Check, CreditCard, Sparkles, TriangleAlert, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Skeleton } from "../../components/Skeleton";
import { ApiError, billingApi, type BillingOverview, type BillingPlanKey } from "../../liveApi";

export const BILLING_KEY = ["billing"] as const;
const money = (value: number) => value.toLocaleString("en-AU", { style: "currency", currency: "AUD", minimumFractionDigits: value % 1 ? 2 : 0, maximumFractionDigits: 2 });
const longDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric" });
const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
const problem = (cause: unknown) => (cause instanceof ApiError ? cause.message : "Billing is not available right now. Try again shortly.");

/** Opens Settings at the Billing section, from anywhere in the workspace. */
export function openBilling() {
  window.dispatchEvent(new CustomEvent("provider-navigate", { detail: "settings" }));
  let tries = 0;
  const find = () => { const node = document.getElementById("billing"); if (node) node.scrollIntoView({ behavior: "smooth", block: "start" }); else if (tries++ < 20) window.setTimeout(find, 100); };
  window.setTimeout(find, 50);
}

const planBlurb: Record<BillingPlanKey, string> = {
  starter: "Roster, notes, incidents and invoicing, with Rosie and Scribe.",
  growth: "Every ready-made bot plus 3 of your own, schedules, recruitment, email and Xero.",
  scale: "Custom roles, several businesses, analytics and priority help.",
};

function StatePill({ billing }: { billing: BillingOverview }) {
  const [look, words] = billing.state === "trial" ? ["bg-[#fdf1e7] text-brand-600", `Free trial · ${billing.trial.daysLeft} ${billing.trial.daysLeft === 1 ? "day" : "days"} left`]
    : billing.state === "active" ? ["bg-[#e3f5ec] text-[#16815e]", `${billing.plan!.name} · ${billing.plan!.interval === "year" ? "yearly" : "monthly"}`]
      : billing.state === "past_due" ? ["bg-danger/10 text-danger", "Payment failed"] : ["bg-[#ebf0ed] text-muted", "No plan"];
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${look}`}><i className="size-1.5 rounded-full bg-current" />{words}</span>;
}

function summary(billing: BillingOverview) {
  const trialEnd = longDate.format(new Date(billing.trial.endsAt));
  if (billing.state === "trial") return `Everything is switched on until ${trialEnd}. Choose a plan any time; your card isn't charged until the trial ends.`;
  if (billing.state === "lapsed") return "The free trial has ended. Every record is still here to read, but new work can't be added until you choose a plan.";
  const next = billing.renewsAt ? longDate.format(new Date(billing.renewsAt)) : undefined;
  const lead = `${billing.billedSeats} staff × ${money((billing.total ?? 0) / billing.billedSeats)} = ${money(billing.total ?? 0)} a ${billing.plan!.interval === "year" ? "year" : "month"}.`;
  if (billing.state === "past_due") return `${lead} The last payment didn't go through. Update the card so nothing is interrupted.`;
  if (billing.cancelAtPeriodEnd) return `${lead} The plan is cancelled and ends on ${next ?? "the end of the period"}.`;
  return `${lead}${next ? ` Next bill on ${next}.` : ""}`;
}

export function BillingSection() {
  const client = useQueryClient();
  const billing = useQuery({ queryKey: BILLING_KEY, queryFn: billingApi.overview, retry: false });
  const [yearly, setYearly] = useState<boolean | undefined>(undefined);
  const [confirming, setConfirming] = useState<BillingPlanKey | undefined>();
  const data = billing.data;
  const interval = (yearly ?? data?.plan?.interval === "year") ? "year" : "month";

  // Back from Stripe Checkout: the webhook may take a moment, so look again a few times.
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
    if (params.get("tab") === "billing") window.setTimeout(() => document.getElementById("billing")?.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
    if (params.get("billing") !== "done") return;
    notify("Thanks. Your plan is being set up.");
    window.history.replaceState(null, "", `${window.location.pathname}#/settings?tab=billing`);
    let tries = 0;
    const timer = window.setInterval(() => { if (tries++ > 8) window.clearInterval(timer); void client.invalidateQueries({ queryKey: BILLING_KEY }); }, 2000);
    return () => window.clearInterval(timer);
  }, [client]);

  const choose = useMutation({
    mutationFn: (plan: BillingPlanKey) => billingApi.choose(plan, interval),
    onSuccess: (result, plan) => {
      if (result.url) { window.location.assign(result.url); return; }
      setConfirming(undefined);
      notify(`You're now on ${data?.plans.find((item) => item.key === plan)?.name ?? "the new plan"}.`);
      void client.invalidateQueries({ queryKey: BILLING_KEY });
      void client.invalidateQueries({ queryKey: ["ai-usage"] });
    },
    onError: (cause) => { setConfirming(undefined); notify(problem(cause)); },
  });
  const portal = useMutation({ mutationFn: billingApi.portal, onSuccess: (result) => window.location.assign(result.url), onError: (cause) => notify(problem(cause)) });

  if (billing.isLoading) return <div className="grid gap-3"><Skeleton className="h-16 rounded-xl" /><Skeleton className="h-44 rounded-xl" /></div>;
  if (!data) return <p className="m-0 rounded-xl bg-[#f4f7f5] p-3 text-[12.5px] text-muted">{problem(billing.error)}</p>;
  const paying = data.state === "active" || data.state === "past_due";
  const current = paying ? data.plan : undefined;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl bg-[#f4f7f5] p-4">
        <div className="min-w-0 max-w-[640px]">
          <StatePill billing={data} />
          <p className="m-0 mt-2 text-[13.5px] leading-[21px] text-copy">{summary(data)}</p>
          <p className="m-0 mt-1.5 text-[12px] text-muted">{data.seats} {data.seats === 1 ? "person has" : "people have"} an active sign-in{data.seats < data.minimumStaff ? `; plans start at ${data.minimumStaff} staff` : ""}. Includes {data.aiCredits.toLocaleString("en-AU")} AI credits a month. Unlimited participants.</p>
        </div>
        {data.canManage && data.canManageCard ? (
          <button className="secondary-button shrink-0" onClick={() => portal.mutate()} disabled={portal.isPending}><CreditCard size={15} />{portal.isPending ? "Opening…" : "Card, invoices & cancelling"}</button>
        ) : null}
      </div>

      {data.canManage ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="m-0 text-[14px] font-semibold text-ink">{current ? "Switch plan" : "Choose a plan"}</h3>
            <div role="radiogroup" aria-label="How often to pay" className="relative inline-grid grid-cols-2 rounded-full border border-line bg-white p-1 text-[12.5px] font-semibold">
              <span aria-hidden className="absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-pine-900 transition-transform duration-300 ease-out" style={{ transform: interval === "year" ? "translateX(100%)" : "none" }} />
              {([["month", "Monthly"], ["year", "Yearly · 2 months free"]] as const).map(([value, label]) => (
                <button key={value} type="button" role="radio" aria-checked={interval === value} onClick={() => { setYearly(value === "year"); setConfirming(undefined); }} className={`relative z-[1] min-h-9 whitespace-nowrap rounded-full border-0 bg-transparent px-3.5 transition-colors duration-300 ${interval === value ? "text-[#fff]" : "text-copy"}`}>{label}</button>
              ))}
            </div>
          </div>
          <div className="grid gap-3 lg:grid-cols-3">
            {data.plans.map((plan) => {
              const unit = interval === "year" ? plan.yearly : plan.monthly;
              const isCurrent = current?.key === plan.key && current.interval === interval && !data.cancelAtPeriodEnd;
              const busy = choose.isPending && choose.variables === plan.key;
              const asking = confirming === plan.key;
              return (
                <article key={plan.key} className={`relative flex flex-col rounded-2xl border p-4 transition-[border-color,box-shadow] ${isCurrent ? "border-brand-500 shadow-[0_18px_40px_-28px_rgba(45,52,65,.55)]" : "border-line"}`}>
                  {plan.key === "growth" && !isCurrent ? <span className="absolute -top-2.5 left-4 inline-flex items-center gap-1 rounded-full bg-brand-600 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#fff]"><Sparkles size={10} />Most popular</span> : null}
                  <div className="flex items-baseline justify-between gap-2"><h4 className="m-0 text-[15px] font-semibold text-ink">{plan.name}</h4>{isCurrent ? <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#16815e]"><Check size={13} />Current</span> : null}</div>
                  <p className="m-0 mt-1 min-h-[40px] text-[12.5px] leading-5 text-muted">{planBlurb[plan.key]}</p>
                  <p className="m-0 mt-3 flex items-baseline gap-1"><span className="text-[26px] font-semibold tracking-[-.03em] text-ink">{money(interval === "year" ? plan.yearly / 12 : plan.monthly)}</span><span className="text-[12px] text-muted">per staff member a month</span></p>
                  <p className="m-0 mt-1 text-[12px] text-muted">{money(unit * data.billedSeats)} a {interval === "year" ? "year" : "month"} for {data.billedSeats} staff · {(plan.creditsPerStaff * data.billedSeats).toLocaleString("en-AU")} AI credits a month</p>
                  <div className="mt-4 flex-1" />
                  {isCurrent ? null : asking ? (
                    <div className="grid gap-2">
                      <p className="m-0 text-[12px] leading-[18px] text-copy">Switch now? The difference for the rest of this {current?.interval === "year" ? "year" : "month"} is charged or credited on your next bill.</p>
                      <div className="flex gap-2"><button className="primary-button flex-1 justify-center" disabled={busy} onClick={() => choose.mutate(plan.key)}>{busy ? "Switching…" : `Switch to ${plan.name}`}</button><button className="secondary-button" onClick={() => setConfirming(undefined)} aria-label="Keep the current plan"><X size={15} /></button></div>
                    </div>
                  ) : (
                    <button className={`${plan.key === "growth" ? "primary-button" : "secondary-button"} w-full justify-center`} disabled={choose.isPending || data.mode === "off"} onClick={() => (current ? setConfirming(plan.key) : choose.mutate(plan.key))}>
                      {busy ? "Opening…" : current ? `Switch to ${plan.name}` : `Choose ${plan.name}`}{!current && !busy ? <ArrowUpRight size={15} /> : null}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
          <p className="m-0 text-[12px] leading-5 text-muted">
            Prices include GST. You pay for everyone with an active sign-in (at least {data.minimumStaff}); when people join or leave, the next bill is adjusted for the days left. Switching off someone's access in Team &amp; access stops paying for them.
            {data.mode === "test" ? " Payments aren't connected on this server, so choosing a plan takes effect straight away." : data.mode === "off" ? " Payments aren't switched on yet." : ""}
          </p>
        </>
      ) : <p className="m-0 text-[12.5px] text-muted">Only owners and administrators can change the plan.</p>}
    </div>
  );
}

/** The line under the top bar: trial ending or ended, payment failed, or something that needs a bigger plan. */
export function BillingBanner() {
  const billing = useQuery({ queryKey: BILLING_KEY, queryFn: billingApi.overview, retry: false, staleTime: 5 * 60_000 });
  const [needed, setNeeded] = useState<{ message: string } | undefined>();
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const show = (event: Event) => { const detail = (event as CustomEvent<{ message?: string }>).detail; if (detail?.message) setNeeded({ message: detail.message }); };
    window.addEventListener("provider-plan-needed", show);
    return () => window.removeEventListener("provider-plan-needed", show);
  }, []);
  const data = billing.data;
  const manage = data?.canManage ?? false;

  let tone: "warn" | "info" = "info", text: string | undefined, action: string | undefined;
  if (needed) { tone = "warn"; text = needed.message; action = manage ? "See plans" : undefined; }
  else if (!data || hidden) text = undefined;
  else if (data.state === "lapsed") { tone = "warn"; text = manage ? "Your free trial has ended. Records are all still here; choose a plan to add new work again." : "This business's free trial has ended, so new work is paused. Booked shifts can still be clocked and noted."; action = manage ? "Choose a plan" : undefined; }
  else if (data.state === "past_due" && manage) { tone = "warn"; text = "The last payment didn't go through. Update the card so nothing is interrupted."; action = "Update card"; }
  else if (data.state === "trial" && manage && data.trial.daysLeft <= 7) { text = `Your free trial ends in ${data.trial.daysLeft} ${data.trial.daysLeft === 1 ? "day" : "days"}. Choose a plan to keep everything working.`; action = "Choose a plan"; }
  if (!text) return null;

  const go = () => { setNeeded(undefined); if (data?.state === "past_due" && !needed) void billingApi.portal().then((result) => window.location.assign(result.url)).catch((cause) => notify(problem(cause))); else openBilling(); };
  const dismiss = () => { if (needed) setNeeded(undefined); else setHidden(true); };
  return (
    <div role="status" className={`select-pop flex items-center gap-3 border-b px-5 py-2 text-[12.5px] leading-5 lg:px-8 ${tone === "warn" ? "border-[#f3d9c3] bg-[#fdf1e7] text-[#7a3a12]" : "border-line bg-[#fafaf8] text-copy"}`}>
      {tone === "warn" ? <TriangleAlert size={15} className="shrink-0" /> : <Sparkles size={15} className="shrink-0 text-brand-600" />}
      <span className="min-w-0 flex-1">{text}</span>
      {action ? <button type="button" onClick={go} className="shrink-0 rounded-full border-0 bg-pine-900 px-3 py-1 text-[12px] font-semibold text-[#fff]">{action}</button> : null}
      {(needed || data?.state !== "lapsed") ? <button type="button" onClick={dismiss} aria-label="Hide" className="grid size-6 shrink-0 place-items-center rounded-full border-0 bg-transparent text-current opacity-60 hover:opacity-100"><X size={14} /></button> : null}
    </div>
  );
}
