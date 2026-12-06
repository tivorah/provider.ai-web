import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Tip } from "../../components/Tip";
import { Plus, Search, ShieldAlert, Siren, TriangleAlert, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { CountUp } from "../../components/CountUp";
import { PageHeader } from "../../components/PageHeader";
import { Pagination } from "../../components/Pagination";
import { TableSkeleton } from "../../components/Skeleton";
import { ApiError, incidentsApi, type IncidentView } from "../../liveApi";
import { IncidentDrawer } from "./IncidentDrawer";
import { categoryLabel, commissionColour, commissionState, reportableLabel, severityOf, shortDate, statuses, timeOnly } from "./model";
import { ReportIncidentModal } from "./ReportIncident";
import { poll } from "../../realtime/liveUpdates";

const statusMeaning = { submitted: "Reported, and not picked up by a reviewer yet.", reviewing: "A reviewer is looking into what happened.", actions: "The review is done and changes are being made so it does not happen again.", closed: "Finished, with an outcome recorded. Kept on record." } as const;
const problem = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);
/** `#/incidents?id=…` (from an email or a notification) opens that report. */
const linkedId = () => new URLSearchParams(window.location.hash.split("?")[1] ?? "").get("id") ?? undefined;

function useDebounced(value: string, ms = 250) {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const timer = window.setTimeout(() => setSettled(value), ms); return () => window.clearTimeout(timer); }, [value, ms]);
  return settled;
}

export function IncidentsPage() {
  const access = useQuery({ queryKey: ["incidents", "access"], queryFn: incidentsApi.access, staleTime: 60_000 });
  const [view, setView] = useState<IncidentView>("open");
  const [find, setFind] = useState("");
  const query = useDebounced(find);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [openId, setOpenId] = useState<string | undefined>(linkedId);
  const [reporting, setReporting] = useState(false);
  useEffect(() => setPage(1), [view, query, size]);
  useEffect(() => {
    const follow = () => { const id = linkedId(); if (id) setOpenId(id); };
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);
  const close = () => { setOpenId(undefined); if (linkedId()) history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/incidents`); };

  const list = useQuery({ queryKey: ["incidents", "list", view, query, page, size], queryFn: () => incidentsApi.list({ view, q: query, limit: size, offset: (page - 1) * size }), placeholderData: keepPreviousData, enabled: access.data?.ready !== false, refetchInterval: poll(60_000) });
  const data = list.data;
  const counts = data?.counts;
  const mine = data?.scope === "mine" || (access.data && !access.data.readAll);
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / size));
  const tabs = useMemo(() => [
    { id: "open" as const, label: "Open", count: counts?.open },
    { id: "reportable" as const, label: "Possibly reportable", count: counts?.reportable },
    { id: "closed" as const, label: "Closed", count: counts?.closed },
    { id: "all" as const, label: "All", count: counts?.all },
  ], [counts]);
  const tiles = mine
    ? [
        { label: "Open", value: counts?.open, note: "Being dealt with" },
        { label: "Closed", value: counts?.closed, note: "Finished, kept on record" },
        { label: "Reported by you", value: counts?.all, note: "Since you started" },
      ]
    : [
        { label: "Open", value: counts?.open, note: "Not closed yet" },
        { label: "New", value: counts?.new, note: "Not picked up yet", colour: counts?.new ? statuses.submitted.colour : undefined },
        { label: "NDIS Commission to tell", value: counts?.toNotify, note: "Possibly reportable, not yet told", colour: counts?.toNotify ? commissionColour.urgent : undefined },
        { label: "Closed this month", value: counts?.closedThisMonth, note: "With an outcome recorded", colour: counts?.closedThisMonth ? commissionColour.done : undefined },
      ];

  return (
    <section className="page w-full max-w-none px-[clamp(12px,1.5vw,24px)] pb-14 pt-8 text-[13px]">
      <PageHeader category="Service delivery" title="Incidents"
        description={mine ? "Incidents you have reported, and where each one is up to. Report one as soon as you can after it happens." : "Every incident reported in your organisation, from the first report to closed. Possibly reportable ones show how long is left to tell the NDIS Commission."}>
        {access.data?.report && <button className="primary-button" onClick={() => setReporting(true)} disabled={!access.data.ready}><Plus className="size-4" />Report an incident</button>}
      </PageHeader>

      {access.data && !access.data.ready && (
        <div role="alert" className="mb-5 flex gap-3 rounded-xl border border-[#ecdcae] bg-[#fdf8e7] p-4 text-[13px] leading-6 text-[#6f5510]"><TriangleAlert className="mt-0.5 size-4 shrink-0" /><span><strong className="font-semibold">Incident reports need a database update.</strong> Ask whoever runs your VivaWorkbench to apply it. Until then, report incidents to your supervisor the usual way.</span></div>
      )}

      <div className="summary-grid">
        {tiles.map((tile) => (
          <div key={tile.label} className="summary-card">
            <p className="text-[13px] font-medium text-muted">{tile.label}</p>
            <strong className="mb-1.5 mt-3 block text-[26px] font-semibold leading-none tracking-[-.03em] text-ink" style={tile.colour ? { color: tile.colour } : undefined}>{tile.value === undefined ? "…" : <CountUp value={String(tile.value)} />}</strong>
            <p className="text-xs leading-5 text-muted">{tile.note}</p>
          </div>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-x-1 gap-y-2">
        {tabs.map((tab) => (
          <button key={tab.id} type="button" aria-pressed={view === tab.id} onClick={() => setView(tab.id)}
            className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${view === tab.id ? "border-ink bg-ink text-[#fff]" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>
            {tab.label} <span className={view === tab.id ? "opacity-70" : "text-muted"}>{tab.count ?? ""}</span>
          </button>
        ))}
        <label className="ml-auto flex h-9 min-w-0 items-center gap-2 rounded-lg border border-[#d5dcd8] bg-white px-2.5 max-sm:w-full sm:w-[280px]">
          <Search className="size-4 text-[#9a9d94]" /><input className="min-w-0 flex-1 border-0 bg-transparent text-[13px] outline-0" value={find} onChange={(event) => setFind(event.target.value)} placeholder="Number, title or participant…" aria-label="Search incidents" />
          {find && <button type="button" aria-label="Clear search" className="grid size-6 place-items-center rounded border-0 bg-transparent text-muted" onClick={() => setFind("")}><X className="size-3.5" /></button>}
        </label>
      </div>

      {access.isLoading || (list.isLoading && !data) ? <TableSkeleton rows={6} columns={6} label="Loading incidents" />
        : access.isError || list.isError ? <div role="alert" className="rounded-2xl border border-warning/30 bg-warning/5 p-6 text-[14px] leading-6 text-copy"><strong className="font-semibold text-ink">Incidents could not be loaded.</strong> {problem(access.error ?? list.error, "Check your connection.")} <button className="border-0 bg-transparent p-0 font-semibold text-ink underline" onClick={() => { void access.refetch(); void list.refetch(); }}>Try again</button></div>
        : !data?.items.length ? (
          <div className="grid min-h-72 place-content-center justify-items-center gap-3 rounded-2xl border border-dashed border-[#cfd6d2] bg-[#fbfcfb] p-8 text-center">
            <span className="grid size-16 place-items-center rounded-full bg-white text-ink shadow-sm" aria-hidden><Siren className="size-7" /></span>
            <strong className="text-[16px] font-semibold text-ink">{query ? "Nothing matches that" : view === "closed" ? "No closed incidents yet" : view === "reportable" ? "Nothing possibly reportable" : mine ? "You have not reported any incidents" : "No open incidents"}</strong>
            <p className="m-0 max-w-[46ch] text-[13.5px] leading-6 text-muted">{query ? "Try the incident number, a word from the title, or the participant's name." : "When something happens on a shift, report it here. It gets a number you can write on the shift note."}</p>
            {query ? <button className="secondary-button" onClick={() => setFind("")}>Clear search</button> : access.data?.report && <button className="primary-button" onClick={() => setReporting(true)}><Plus className="size-4" />Report an incident</button>}
          </div>
        ) : (
          <div className={`overflow-hidden rounded-xl border border-line bg-white transition-opacity ${list.isFetching && list.isPlaceholderData ? "opacity-60" : ""}`}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] border-collapse text-left text-[13px]">
                <thead><tr className="border-b border-line bg-[#fbfcfb] text-[11.5px] uppercase tracking-[.04em] text-muted">
                  <th className="px-4 py-3 font-semibold">Number</th><th className="px-3 py-3 font-semibold">What happened</th><th className="px-3 py-3 font-semibold">Participant</th><th className="px-3 py-3 font-semibold">When</th><th className="px-3 py-3 font-semibold">Severity</th><th className="px-3 py-3 font-semibold">Status</th>
                </tr></thead>
                <tbody className="stagger">
                  {data.items.map((incident) => {
                    const status = statuses[incident.status];
                    const severity = severityOf(incident.severity);
                    const commission = incident.status !== "closed" ? commissionState(incident) : undefined;
                    return (
                      <tr key={incident.id} tabIndex={0} onClick={() => setOpenId(incident.id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setOpenId(incident.id); } }}
                        className="data-row cursor-pointer border-b border-[#eef2f0] transition-colors last:border-0 hover:bg-[#fbfcfb] focus-visible:bg-[#fafbfa] focus-visible:outline-none">
                        <td className="px-4 py-3.5 align-top"><span className="whitespace-nowrap font-mono text-[12.5px] font-semibold text-ink">{incident.number}</span></td>
                        <td className="max-w-[340px] px-3 py-3.5 align-top"><strong className="block truncate text-[13.5px] font-semibold text-ink">{incident.summary}</strong>
                          <small className="block truncate text-[12px] text-muted">{categoryLabel[incident.category]}{incident.reportableKind ? ` · possibly ${reportableLabel[incident.reportableKind].toLowerCase()}` : ""} · by {incident.reporterName}</small></td>
                        <td className="px-3 py-3.5 align-top text-copy">{incident.participantName ?? <span className="text-muted">Not linked</span>}</td>
                        <td className="whitespace-nowrap px-3 py-3.5 align-top text-copy">{shortDate.format(new Date(incident.occurredAt))}<small className="block text-[12px] text-muted">{timeOnly.format(new Date(incident.occurredAt))}</small></td>
                        <td className="px-3 py-3.5 align-top"><Tip title={`${severity.label} severity`} text={severity.hint} focusable><span className="text-[12.5px] font-bold" style={{ color: severity.colour }}>{severity.label}</span></Tip></td>
                        <td className="px-3 py-3.5 align-top"><Tip title={status.label} text={statusMeaning[incident.status]} focusable block><span className="block whitespace-nowrap text-[12.5px] font-semibold" style={{ color: status.colour }}>{status.label}</span></Tip>
                          {commission && <Tip block title="NDIS Commission" text={commission.tone === "done" ? "The Commission has been told and it is recorded on the report." : "This may be a reportable incident. If it is, the NDIS Commission must be told by the deadline: most within 24 hours, an unauthorised restrictive practice with nobody hurt within 5 business days."}><small className={`mt-0.5 flex items-center gap-1 whitespace-nowrap text-[11.5px] font-semibold ${commission.tone === "urgent" || commission.tone === "overdue" ? "pulse-text" : ""}`} style={{ color: commissionColour[commission.tone] }}><ShieldAlert className="size-3" />{commission.text}</small></Tip>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pages={pages} size={size} total={data.total} onPage={setPage} onSize={setSize} label="incidents" />
          </div>
        )}

      {reporting && <ReportIncidentModal onClose={() => setReporting(false)} />}
      {openId && <IncidentDrawer id={openId} manage={Boolean(access.data?.manage)} onClose={close} />}
    </section>
  );
}
