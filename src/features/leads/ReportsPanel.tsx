/** How leads turn into participants: the funnel, which sources pay off, how fast you answer, and why leads are lost. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DollarSign, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Select } from "../../components/Select";
import { Skeleton } from "../../components/Skeleton";
import { ApiError, leadsApi, type LeadReport, type LeadStage, type SpendPlatform } from "../../liveApi";
import { fieldLabel } from "../access/live/shared";
import { ModalForm, problemFrom } from "../participants/live/shared";
import { channelLabel, duration, notify, stageLabel } from "./model";

const funnel: LeadStage[] = ["new", "contacted", "qualified", "intake", "won"];
const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "–");
const dollars = (cents: number) => new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 }).format(cents / 100);
const per = (cents: number, count: number) => (cents && count ? dollars(cents / count) : "–");
const platformLabel: Record<SpendPlatform, string> = { meta: "Facebook / Instagram", google_ads: "Google Ads", other: "Other ads" };

/** Spend typed in a month at a time: Google Ads, or anything not synced. Typing the same month again replaces it. */
function SpendModal({ onClose }: { onClose: () => void }) {
  const client = useQueryClient();
  const list = useQuery({ queryKey: ["leads", "spend"], queryFn: leadsApi.spend });
  const [platform, setPlatform] = useState<SpendPlatform>("google_ads");
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [campaign, setCampaign] = useState("");
  const [amount, setAmount] = useState("");
  const changed = () => { void client.invalidateQueries({ queryKey: ["leads", "spend"] }); void client.invalidateQueries({ queryKey: ["leads", "report"] }); };
  const add = useMutation({ mutationFn: () => leadsApi.addSpend({ platform, month, campaign: campaign.trim() || undefined, amount: Number(amount) }), onSuccess: () => { changed(); setAmount(""); setCampaign(""); notify("Spend saved. Reports now include it."); } });
  const remove = useMutation({ mutationFn: (id: string) => leadsApi.removeSpend(id), onSuccess: changed });
  const valid = /^\d{4}-\d{2}$/.test(month) && Number(amount) >= 0 && amount.trim() !== "";
  return (
    <ModalForm title="Add ad spend" description="For Google Ads, or any ads VivaWorkbench doesn't read for you. Enter a month's total; reports then show cost per lead and per new participant." icon={DollarSign} submitLabel="Save spend" busy={add.isPending} error={add.isError ? problemFrom(add.error).message : undefined} onClose={onClose} width="max-w-[600px]!" onSubmit={() => { if (valid) add.mutate(); }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={fieldLabel}>Where<Select value={platform} onChange={(value) => setPlatform(value as SpendPlatform)} options={(["google_ads", "meta", "other"] as const).map((value) => ({ value, label: platformLabel[value] }))} ariaLabel="Where" /></label>
        <label className={fieldLabel}>Month<input type="month" value={month} onChange={(event) => setMonth(event.target.value)} max={new Date().toISOString().slice(0, 7)} required className="workspace-field" /></label>
        <label className={fieldLabel}>Amount spent (AUD)<input value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" required placeholder="850" className="workspace-field" /></label>
        <label className={fieldLabel}><span>Campaign <span className="font-normal text-muted">(optional)</span></span><input value={campaign} onChange={(event) => setCampaign(event.target.value)} maxLength={200} placeholder="Match the campaign name on your leads" className="workspace-field" /></label>
      </div>
      {(list.data?.length ?? 0) > 0 && <div className="grid gap-1.5">
        <span className="text-[12.5px] font-semibold text-ink">Entered so far</span>
        <ul className="m-0 grid max-h-48 list-none gap-1 overflow-y-auto p-0">{list.data!.map((item) => (
          <li key={item.id} className="flex items-center gap-3 rounded-lg bg-[#fbfcfb] px-3 py-2 text-[12.5px]">
            <span className="w-[72px] tabular-nums text-muted">{item.month}</span><span className="min-w-0 flex-1 truncate text-ink">{platformLabel[item.platform]}{item.campaign ? ` · ${item.campaign}` : ""}</span><strong className="tabular-nums font-semibold text-ink">{dollars(item.cents)}</strong>
            <button type="button" aria-label="Remove" disabled={remove.isPending} onClick={() => remove.mutate(item.id)} className="grid size-6 place-items-center rounded border-0 bg-transparent p-0 text-muted hover:text-[#c44d63]"><Trash2 className="size-3.5" /></button>
          </li>
        ))}</ul>
      </div>}
    </ModalForm>
  );
}

/** What the ads cost against what they brought in. */
function SpendSection({ spend, card }: { spend: NonNullable<LeadReport["spend"]>; card: string }) {
  const [adding, setAdding] = useState(false);
  const access = useQuery({ queryKey: ["leads", "access"], queryFn: leadsApi.access, staleTime: 60_000 });
  const total = spend.platforms.reduce((sum, item) => sum + item.cents, 0);
  const leads = spend.platforms.reduce((sum, item) => sum + item.leads, 0);
  const won = spend.platforms.reduce((sum, item) => sum + item.won, 0);
  return (
    <section className={`${card} xl:col-span-2`}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1"><h2 className="m-0 text-[14px]! font-semibold! text-ink">Ad spend and what it brought in</h2><p className="m-0 mt-0.5 text-[12.5px] text-muted">Facebook spend comes in by itself once Facebook is connected. Add Google Ads and other spend by hand.</p></div>
        {access.data?.manage && <button type="button" className="secondary-button" onClick={() => setAdding(true)}><Plus className="size-3.5" />Add spend</button>}
      </div>
      {!total ? <p className="m-0 rounded-xl bg-[#fbfcfb] p-4 text-[13px] text-muted">No ad spend in this period yet. Connect Facebook in Sources, or add what you spent on Google Ads, to see what each lead and each new participant costs.</p> : <>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[["Spent on ads", dollars(total)], ["Leads from ads", String(leads)], ["Cost per lead", per(total, leads)], ["Cost per new participant", per(total, won)]].map(([label, value]) => (
            <div key={label}><strong className="block text-[22px] font-semibold tracking-[-.02em] tabular-nums text-ink">{value}</strong><span className="text-[12px] text-muted">{label}</span></div>
          ))}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead><tr className="border-b border-line text-[11.5px] uppercase tracking-[.04em] text-muted"><th className="py-2 pr-3 font-semibold">Ads</th><th className="px-3 py-2 text-right font-semibold">Spent</th><th className="px-3 py-2 text-right font-semibold">Leads</th><th className="px-3 py-2 text-right font-semibold">Became participants</th><th className="px-3 py-2 text-right font-semibold">Cost per lead</th><th className="py-2 pl-3 text-right font-semibold">Cost per participant</th></tr></thead>
            <tbody>
              {spend.platforms.map((item) => (
                <tr key={item.platform} className="border-b border-[#eef2f0] bg-[#fbfcfb]">
                  <td className="py-2.5 pl-2 pr-3 font-semibold text-ink">{platformLabel[item.platform]}</td><td className="px-3 py-2.5 text-right tabular-nums">{item.cents ? dollars(item.cents) : <span className="text-muted">Not entered</span>}</td><td className="px-3 py-2.5 text-right tabular-nums">{item.leads}</td><td className="px-3 py-2.5 text-right tabular-nums">{item.won}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-ink">{per(item.cents, item.leads)}</td><td className="py-2.5 pl-3 pr-2 text-right font-semibold tabular-nums text-ink">{per(item.cents, item.won)}</td>
                </tr>
              ))}
              {spend.campaigns.map((item) => (
                <tr key={`${item.platform}:${item.campaign}`} className="border-b border-[#eef2f0] last:border-0">
                  <td className="py-2 pl-5 pr-3 text-copy">{item.campaign}<span className="ml-2 text-[11.5px] text-muted">{platformLabel[item.platform]}</span></td><td className="px-3 py-2 text-right tabular-nums text-copy">{item.cents ? dollars(item.cents) : "–"}</td><td className="px-3 py-2 text-right tabular-nums text-copy">{item.leads}</td><td className="px-3 py-2 text-right tabular-nums text-copy">{item.won}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-copy">{per(item.cents, item.leads)}</td><td className="py-2 pl-3 pr-2 text-right tabular-nums text-copy">{per(item.cents, item.won)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="m-0 text-[12px] text-muted">Leads are matched to spend by where they came from and their campaign name. Spend entered for a whole month counts in full when any of that month falls in the period.</p>
      </>}
      {adding && <SpendModal onClose={() => setAdding(false)} />}
    </section>
  );
}

export function ReportsPanel() {
  const [days, setDays] = useState(90);
  const query = useQuery({ queryKey: ["leads", "report", days], queryFn: () => leadsApi.report(days) });
  const report = query.data;
  if (query.isLoading) return <div className="grid gap-4 md:grid-cols-2">{[0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-56 w-full rounded-2xl" />)}</div>;
  if (query.isError || !report) return <p role="alert" className="m-0 rounded-xl border border-warning/30 bg-warning/5 p-4 text-[13.5px] text-copy">{query.error instanceof ApiError ? query.error.message : "The report could not be loaded."}</p>;
  const total = report.speed.total;
  const won = report.stages.won ?? 0;
  const widest = Math.max(1, ...funnel.map((stage) => report.reached[stage] ?? 0));
  const weekMax = Math.max(1, ...report.weekly.map((week) => week.leads));
  const lostMax = Math.max(1, ...report.lostReasons.map((item) => item.count));
  const card = "grid content-start gap-4 rounded-2xl border border-line bg-white p-5";
  const heading = "m-0 text-[14px]! font-semibold! text-ink";
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-1">
        {[30, 90, 365].map((value) => <button key={value} type="button" aria-pressed={days === value} onClick={() => setDays(value)}
          className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${days === value ? "border-ink bg-ink text-[#fff]" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>{value === 365 ? "Last year" : `Last ${value} days`}</button>)}
      </div>
      {!total ? <p className="m-0 rounded-2xl border border-dashed border-[#cfd6d2] bg-[#fbfcfb] p-8 text-center text-[13.5px] text-muted">No leads in this period yet. Reports fill in as enquiries arrive.</p> : (
        <div className="grid gap-4 xl:grid-cols-2">
          <section className={card}>
            <div><h2 className={heading}>Funnel</h2><p className="m-0 mt-0.5 text-[12.5px] text-muted">How many leads reached each step. {percent(won, total)} became participants.</p></div>
            <ol className="m-0 grid list-none gap-2 p-0">
              {funnel.map((stage, index) => {
                const count = report.reached[stage] ?? 0;
                const before = index ? report.reached[funnel[index - 1]!] ?? 0 : count;
                return (
                  <li key={stage} className="grid grid-cols-[88px_minmax(0,1fr)_92px] items-center gap-3 text-[12.5px]">
                    <span className="font-semibold text-ink">{stageLabel[stage]}</span>
                    <span className="h-6 overflow-hidden rounded-md bg-[#f1f3f2]"><span className="block h-full rounded-md" style={{ width: `${(count / widest) * 100}%`, background: stage === "won" ? "#16815e" : "#343b30" }} /></span>
                    <span className="text-right tabular-nums text-copy">{count}{index > 0 && <span className="ml-1.5 text-muted">{percent(count, before)}</span>}</span>
                  </li>
                );
              })}
            </ol>
          </section>

          <section className={card}>
            <div><h2 className={heading}>Speed to lead</h2><p className="m-0 mt-0.5 text-[12.5px] text-muted">Counted from the moment the enquiry arrived to the first reply or call, not from when someone opened it.</p></div>
            <div className="grid grid-cols-3 gap-3">
              <div><strong className="block text-[24px] font-semibold tracking-[-.02em] text-ink">{duration(report.speed.medianMinutes)}</strong><span className="text-[12px] text-muted">typical first answer</span></div>
              <div><strong className="block text-[24px] font-semibold tracking-[-.02em] text-ink">{percent(report.speed.withinHour, total)}</strong><span className="text-[12px] text-muted">answered within an hour</span></div>
              <div><strong className="block text-[24px] font-semibold tracking-[-.02em] text-ink">{total - report.speed.answered}</strong><span className="text-[12px] text-muted">never answered</span></div>
            </div>
            {report.weekly.length > 1 && (
              <div className="grid gap-1.5">
                <span className="text-[12px] font-semibold text-muted">Leads each week</span>
                <div className="flex h-24 items-end gap-1" role="img" aria-label={`Leads each week: ${report.weekly.map((week) => week.leads).join(", ")}`}>
                  {report.weekly.map((week) => (
                    // Won at the base, the rest stacked above it, with a 2px gap between the two.
                    <span key={week.week} className="flex h-full flex-1 flex-col justify-end gap-[2px]" title={`Week of ${week.week}: ${week.leads} leads, ${week.won} won`}>
                      {week.leads - week.won > 0 && <span className="block rounded-t-[4px] bg-[#c9d0cc]" style={{ height: `${((week.leads - week.won) / weekMax) * 100}%` }} />}
                      {week.won > 0 && <span className={`block bg-[#16815e] ${week.leads === week.won ? "rounded-t-[4px]" : ""}`} style={{ height: `${(week.won / weekMax) * 100}%` }} />}
                    </span>
                  ))}
                </div>
                <span className="flex gap-3 text-[11.5px] text-muted"><span className="inline-flex items-center gap-1"><i className="size-2 rounded-sm bg-[#c9d0cc]" />Other leads</span><span className="inline-flex items-center gap-1"><i className="size-2 rounded-sm bg-[#16815e]" />Won</span></span>
              </div>
            )}
          </section>

          <section className={`${card} xl:col-span-2`}>
            <div><h2 className={heading}>Sources</h2><p className="m-0 mt-0.5 text-[12.5px] text-muted">Where leads come from, and which ones become participants.</p></div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead><tr className="border-b border-line text-[11.5px] uppercase tracking-[.04em] text-muted"><th className="py-2 pr-3 font-semibold">Source</th><th className="px-3 py-2 text-right font-semibold">Leads</th><th className="px-3 py-2 text-right font-semibold">Won</th><th className="px-3 py-2 text-right font-semibold">Conversion</th><th className="px-3 py-2 text-right font-semibold">Average fit</th><th className="py-2 pl-3 text-right font-semibold">Typical first answer</th></tr></thead>
                <tbody>{report.sources.map((source) => (
                  <tr key={`${source.name}:${source.channel}`} className="border-b border-[#eef2f0] last:border-0">
                    <td className="py-2.5 pr-3"><strong className="font-semibold text-ink">{source.name}</strong><span className="ml-2 text-[12px] text-muted">{channelLabel[source.channel]}</span></td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{source.leads}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{source.won}</td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-ink">{percent(source.won, source.leads)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{source.averageScore}</td>
                    <td className="py-2.5 pl-3 text-right tabular-nums">{duration(source.medianMinutes)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </section>

          {report.spend && <SpendSection spend={report.spend} card={card} />}

          <section className={card}>
            <div><h2 className={heading}>Why leads were lost</h2></div>
            {report.lostReasons.length ? <ul className="m-0 grid list-none gap-2 p-0">{report.lostReasons.map((item) => (
              <li key={item.reason} className="grid grid-cols-[minmax(0,180px)_minmax(0,1fr)_32px] items-center gap-3 text-[12.5px]"><span className="truncate text-copy">{item.reason}</span><span className="h-2 overflow-hidden rounded-full bg-[#f1f3f2]"><span className="block h-full rounded-full bg-[#c44d63]/70" style={{ width: `${(item.count / lostMax) * 100}%` }} /></span><span className="text-right tabular-nums text-muted">{item.count}</span></li>
            ))}</ul> : <p className="m-0 text-[13px] text-muted">No lost leads in this period.</p>}
          </section>

          <section className={card}>
            <div><h2 className={heading}>Where leads are now</h2></div>
            <ul className="m-0 grid list-none grid-cols-2 gap-x-4 gap-y-2 p-0 sm:grid-cols-4">{(["new", "contacted", "qualified", "intake", "waitlist", "won", "lost"] as LeadStage[]).map((stage) => (
              <li key={stage}><strong className="block text-[20px] font-semibold tabular-nums text-ink">{report.stages[stage] ?? 0}</strong><span className="text-[12px] text-muted">{stageLabel[stage]}</span></li>
            ))}</ul>
          </section>
        </div>
      )}
    </div>
  );
}
