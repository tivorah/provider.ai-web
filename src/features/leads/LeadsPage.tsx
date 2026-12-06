/**
 * Leads: every enquiry from people who may become participants, wherever it came from. Sage reads each one, scores
 * the fit and drafts the reply; a person approves before anything is sent. The board shows where each lead is up to.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BarChart3, Clock3, Columns3, Gauge, Inbox, List, Mail, MessageCircleReply, Plug, Plus, Search, Settings2, Sparkles, TriangleAlert, X } from "lucide-react";
import { useEffect, useMemo, useState, type DragEvent } from "react";
import { CountUp } from "../../components/CountUp";
import { PageHeader } from "../../components/PageHeader";
import { Skeleton } from "../../components/Skeleton";
import { ApiError, leadsApi, type LeadStage, type LeadSummary } from "../../liveApi";
import type { FacebookReturn } from "./FacebookPanel";
import { AddLeadModal, LeadSettingsModal } from "./forms";
import { LeadDrawer } from "./LeadDrawer";
import { ReportsPanel } from "./ReportsPanel";
import { SourcesPanel } from "./SourcesPanel";
import { ago, boardStages, channelLabel, duration, leadName, notify, openStages, stageLabel, stages, temperatureLook } from "./model";
import { poll } from "../../realtime/liveUpdates";

type Tab = "board" | "list" | "sources" | "reports";
type Filter = "open" | "approval" | "hot" | "replied" | "won" | "lost" | "all";
const problem = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);
/** `#/leads?id=…` (from a notification or an alert email) opens that lead; `?tab=sources&facebook=…` is the way back from connecting Facebook. */
const linked = () => new URLSearchParams(window.location.hash.split("?")[1] ?? "");
const linkedId = () => linked().get("id") ?? undefined;
const linkedTab = (): Tab | undefined => { const tab = linked().get("tab"); return tab === "board" || tab === "list" || tab === "sources" || tab === "reports" ? tab : undefined; };
const linkedFacebook = (): FacebookReturn | undefined => {
  const value = linked().get("facebook"), hold = linked().get("hold");
  if (value === "confirm") return hold && /^[A-Za-z0-9_-]{43}$/.test(hold) ? `confirm:${hold}` : "error";
  return value === "connected" || value === "cancelled" || value === "error" || value === "no-pages" ? value : undefined;
};
const plainHash = () => history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/leads`);
const overdue = (lead: LeadSummary) => Boolean(lead.respondBy && !lead.firstResponseAt && openStages.includes(lead.stage) && new Date(lead.respondBy).getTime() < Date.now());

function Badges({ lead }: { lead: LeadSummary }) {
  return (
    <span className="flex flex-wrap gap-1">
      {lead.drafts > 0 && <span className="inline-flex items-center gap-1 rounded-md bg-[#fff1e6] px-1.5 py-0.5 text-[11px] font-semibold text-[#c2440c]"><Sparkles className="size-3" />Reply to approve</span>}
      {lead.unanswered && lead.stage !== "new" && <span className="inline-flex items-center gap-1 rounded-md bg-[#e8f1fa] px-1.5 py-0.5 text-[11px] font-semibold text-[#2f6aa8]"><MessageCircleReply className="size-3" />Wrote back</span>}
      {overdue(lead) && <span className="inline-flex items-center gap-1 rounded-md bg-[#fbe6ea] px-1.5 py-0.5 text-[11px] font-semibold text-[#c44d63]"><Clock3 className="size-3" />Overdue</span>}
    </span>
  );
}

function LeadCard({ lead, services, onOpen, onDragStart }: { lead: LeadSummary; services: Map<string, string>; onOpen: () => void; onDragStart: (event: DragEvent) => void }) {
  const look = temperatureLook[lead.temperature];
  return (
    <li className="list-none">
      <button type="button" draggable onDragStart={onDragStart} onClick={onOpen} className="grid w-full cursor-grab gap-2 rounded-xl border border-line bg-white p-3 text-left transition-[border-color,box-shadow] hover:border-[#d5dcd8] hover:shadow-[0_6px_18px_-14px_rgba(20,24,32,.3)] active:cursor-grabbing">
        <span className="flex items-start justify-between gap-2">
          <strong className="min-w-0 truncate text-[13.5px] font-semibold text-ink">{leadName(lead)}</strong>
          <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${look.chip}`}><i className={`size-1.5 rounded-full ${look.dot}`} />{lead.score}</span>
        </span>
        <span className="line-clamp-2 text-[12px] leading-[17px] text-copy">{lead.services.length ? lead.services.map((service) => services.get(service) ?? service).join(", ") : lead.needs || lead.lastMessage || "No details yet"}</span>
        <span className="flex min-w-0 items-center text-[11.5px] text-muted">
          <span className="truncate">{[channelLabel[lead.channel], lead.suburb, ago(lead.receivedAt)].filter(Boolean).join(" · ")}</span>
        </span>
        <Badges lead={lead} />
      </button>
    </li>
  );
}

export function LeadsPage() {
  const client = useQueryClient();
  const access = useQuery({ queryKey: ["leads", "access"], queryFn: leadsApi.access, staleTime: 60_000 });
  const ready = access.data?.ready === true;
  const list = useQuery({ queryKey: ["leads", "list"], queryFn: () => leadsApi.list("all"), enabled: ready, refetchInterval: poll(60_000) });
  const report = useQuery({ queryKey: ["leads", "report", 90], queryFn: () => leadsApi.report(90), enabled: ready });
  const options = useQuery({ queryKey: ["leads", "options"], queryFn: leadsApi.options, staleTime: 60_000, enabled: ready });
  const health = useQuery({ queryKey: ["leads", "health"], queryFn: leadsApi.health, enabled: ready, refetchInterval: poll(60_000) });
  const [tab, setTab] = useState<Tab>(() => linkedTab() ?? "board");
  const [facebookReturn, setFacebookReturn] = useState<FacebookReturn | undefined>(linkedFacebook);
  const [filter, setFilter] = useState<Filter>("open");
  const [find, setFind] = useState("");
  const [openId, setOpenId] = useState<string | undefined>(linkedId);
  const [dialog, setDialog] = useState<"add" | "settings">();
  const [dragging, setDragging] = useState<string>();
  const [over, setOver] = useState<LeadStage>();
  useEffect(() => {
    const follow = () => {
      const id = linkedId(); if (id) setOpenId(id);
      const next = linkedTab(); if (next) setTab(next);
      const facebook = linkedFacebook(); if (facebook) setFacebookReturn(facebook);
    };
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);
  const close = () => { setOpenId(undefined); void client.invalidateQueries({ queryKey: ["leads", "list"] }); if (linkedId()) history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/leads`); };
  const manage = Boolean(access.data?.manage);
  const leads = list.data?.items ?? [];
  const services = useMemo(() => new Map((options.data?.services ?? []).map((service) => [service.value, service.label])), [options.data]);

  const move = useMutation({
    mutationFn: ({ id, stage }: { id: string; stage: LeadStage }) => leadsApi.change(id, { stage }),
    // The card moves at once and goes back if the server says no.
    onMutate: ({ id, stage }) => {
      const before = client.getQueryData<{ items: LeadSummary[] }>(["leads", "list"]);
      if (before) client.setQueryData(["leads", "list"], { ...before, items: before.items.map((lead) => (lead.id === id ? { ...lead, stage } : lead)) });
      return { before };
    },
    onError: (cause, _move, context) => { if (context?.before) client.setQueryData(["leads", "list"], context.before); notify(problem(cause, "That lead could not be moved.")); },
    onSuccess: (lead) => { notify(`${leadName(lead)} moved to ${stageLabel[lead.stage]}.`); void client.invalidateQueries({ queryKey: ["leads", "report"] }); },
  });

  const searched = useMemo(() => {
    const term = find.trim().toLowerCase();
    if (!term) return leads;
    return leads.filter((lead) => [lead.contactName, lead.participantName, lead.contactEmail ?? "", lead.contactPhone ?? "", lead.suburb ?? "", lead.postcode ?? "", lead.sourceName ?? "", lead.campaign ?? "", lead.summary].join(" ").toLowerCase().includes(term));
  }, [leads, find]);
  const filtered = useMemo(() => searched.filter((lead) => filter === "all" ? true : filter === "open" ? openStages.includes(lead.stage) : filter === "approval" ? lead.drafts > 0 : filter === "hot" ? lead.temperature === "hot" && openStages.includes(lead.stage) : filter === "replied" ? lead.unanswered && lead.stage !== "new" : lead.stage === filter), [searched, filter]);
  const approvals = leads.filter((lead) => lead.drafts > 0).length;
  const weekAgo = Date.now() - 7 * 86_400_000;
  const fresh = leads.filter((lead) => new Date(lead.receivedAt).getTime() >= weekAgo).length;
  const late = leads.filter(overdue).length;
  const total90 = report.data?.speed.total ?? 0;
  const won90 = report.data?.stages.won ?? 0;
  const tiles = [
    { label: "New this week", value: String(fresh), note: `${leads.filter((lead) => lead.stage === "new").length} not answered yet` },
    { label: "Waiting on you", value: String(approvals + leads.filter((lead) => lead.unanswered && lead.stage !== "new").length), note: approvals ? `${approvals} ${approvals === 1 ? "reply" : "replies"} to approve` : "Nothing to approve", colour: approvals ? "#c2440c" : undefined },
    { label: "Speed to lead", value: duration(report.data?.speed.medianMinutes), note: late ? `${late} past your response time` : `Target: within ${list.data?.settings.respondWithinHours ?? 4} business hours` },
    { label: "Became participants", value: total90 ? `${Math.round((won90 / total90) * 100)}%` : "–", note: `${won90} of ${total90} in the last 90 days` },
  ];
  const chips: Array<{ id: Filter; label: string; count: number }> = [
    { id: "open", label: "Open", count: searched.filter((lead) => openStages.includes(lead.stage)).length },
    { id: "approval", label: "Reply to approve", count: searched.filter((lead) => lead.drafts > 0).length },
    { id: "replied", label: "Wrote back", count: searched.filter((lead) => lead.unanswered && lead.stage !== "new").length },
    { id: "hot", label: "Hot", count: searched.filter((lead) => lead.temperature === "hot" && openStages.includes(lead.stage)).length },
    { id: "won", label: "Won", count: searched.filter((lead) => lead.stage === "won").length },
    { id: "lost", label: "Lost", count: searched.filter((lead) => lead.stage === "lost").length },
    { id: "all", label: "All", count: searched.length },
  ];
  const tabs = [{ id: "board" as const, label: "Pipeline", Icon: Columns3 }, { id: "list" as const, label: "List", Icon: List }, { id: "sources" as const, label: "Sources", Icon: Plug }, { id: "reports" as const, label: "Reports", Icon: BarChart3 }];
  const drop = (stage: LeadStage) => { const id = dragging; setDragging(undefined); setOver(undefined); const lead = leads.find((item) => item.id === id); if (lead && lead.stage !== stage && manage) move.mutate({ id: lead.id, stage }); };

  return (
    <section className="page w-full max-w-none px-[clamp(12px,1.5vw,24px)] pb-14 pt-8 text-[13px]">
      <PageHeader category="Workspace" title="Leads" description="Enquiries from your inbox, website and ads in one place. Sage reads each one, scores how well it fits and drafts the reply. Nothing is sent until you approve it.">
        {manage && <>
          <button className="secondary-button" onClick={() => setDialog("settings")} disabled={!ready}><Settings2 className="size-4" />Lead settings</button>
          <button className="primary-button" onClick={() => setDialog("add")} disabled={!ready}><Plus className="size-4" />Add a lead</button>
        </>}
      </PageHeader>

      {access.data && !access.data.ready && (
        <div role="alert" className="mb-5 flex gap-3 rounded-xl border border-[#ecdcae] bg-[#fdf8e7] p-4 text-[13px] leading-6 text-[#6f5510]"><TriangleAlert className="mt-0.5 size-4 shrink-0" /><span><strong className="font-semibold">Leads need a database update.</strong> Ask whoever runs your VivaWorkbench to apply it.</span></div>
      )}

      {ready && (
        <div className="summary-grid">
          {tiles.map((tile) => (
            <div key={tile.label} className="summary-card">
              <p className="text-[13px] font-medium text-muted">{tile.label}</p>
              <strong className="mb-1.5 mt-3 block text-[26px] font-semibold leading-none tracking-[-.03em] text-ink" style={tile.colour ? { color: tile.colour } : undefined}>{list.isLoading ? "…" : <CountUp value={tile.value} />}</strong>
              <p className="text-xs leading-5 text-muted">{tile.note}</p>
            </div>
          ))}
        </div>
      )}

      {approvals > 0 && tab !== "sources" && tab !== "reports" && filter !== "approval" && (
        <button type="button" onClick={() => { setFilter("approval"); setTab("list"); }} className="mb-4 flex w-full items-center gap-3 rounded-xl border border-[#f2c9ad] bg-[#fffaf6] px-4 py-3 text-left text-[13px] text-[#9a3a0a] transition-colors hover:bg-[#fff4ec]">
          <Sparkles className="size-4 shrink-0" /><span className="flex-1"><strong className="font-semibold">{approvals === 1 ? "1 reply is" : `${approvals} replies are`} waiting for your approval.</strong> Sage drafted {approvals === 1 ? "it" : "them"}; read, change if needed, and send.</span><span className="font-semibold">Review</span>
        </button>
      )}

      {/* Something stopped bringing leads in. Shown everywhere but Sources, which shows the detail. */}
      {tab !== "sources" && health.data && health.data.broken.length > 0 && (
        <button type="button" onClick={() => setTab("sources")} className="mb-4 flex w-full items-center gap-3 rounded-xl border border-[#ecdcae] bg-[#fdf8e7] px-4 py-3 text-left text-[13px] text-[#6f5510] transition-colors hover:bg-[#fbf3d9]">
          <TriangleAlert className="size-4 shrink-0" />
          <span className="flex-1"><strong className="font-semibold">{(() => { const facebookDown = health.data.facebook?.status === "expired" && health.data.broken.some((item) => item.kind === "meta"); const names = [...new Set([...(facebookDown ? ["Facebook"] : []), ...health.data.broken.filter((item) => !(facebookDown && item.kind === "meta")).map((item) => item.name)])]; return names.length === 1 ? `Leads from ${names[0]} have stopped arriving.` : `${names.length} sources have stopped bringing in leads.`; })()}</strong> Reconnect so new enquiries keep coming in.</span>
          <span className="font-semibold">Fix in Sources</span>
        </button>
      )}
      {tab !== "sources" && manage && health.data?.ai && health.data.ai.limit > 0 && health.data.ai.used >= health.data.ai.limit && (
        <button type="button" onClick={() => setDialog("settings")} className="mb-4 flex w-full items-center gap-3 rounded-xl border border-line bg-white px-4 py-3 text-left text-[13px] text-copy transition-colors hover:bg-[#fbfcfb]">
          <Gauge className="size-4 shrink-0 text-muted" /><span className="flex-1"><strong className="font-semibold text-ink">Sage has read this month's {health.data.ai.limit} enquiries.</strong> New ones are read by simple rules and get a template reply until next month.</span><span className="font-semibold text-ink">Raise the limit</span>
        </button>
      )}

      <nav className="mb-4 flex gap-1 border-b border-line" role="tablist">
        {tabs.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)}
            className={`-mb-px inline-flex items-center gap-1.5 border-0 border-b-2 bg-transparent px-3 pb-2.5 pt-1 text-[13px] font-semibold transition-colors ${tab === item.id ? "border-[#343b30] text-ink" : "border-transparent text-muted hover:text-ink"}`}><item.Icon className="size-3.5" />{item.label}</button>
        ))}
      </nav>

      {(tab === "board" || tab === "list") && (
        <div className="mb-4 flex flex-wrap items-center gap-x-1 gap-y-2">
          {tab === "list" && chips.map((chip) => (
            <button key={chip.id} type="button" aria-pressed={filter === chip.id} onClick={() => setFilter(chip.id)}
              className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${filter === chip.id ? "border-ink bg-ink text-[#fff]" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>{chip.label} <span className={filter === chip.id ? "opacity-70" : "text-muted"}>{chip.count}</span></button>
          ))}
          {tab === "board" && <p className="m-0 text-[12.5px] text-muted">{manage ? "Drag a card to move it along. Open it to reply, convert or mark it lost." : "Where each open lead is up to."}</p>}
          <label className="ml-auto flex h-9 min-w-0 items-center gap-2 rounded-lg border border-[#d5dcd8] bg-white px-2.5 max-sm:w-full sm:w-[280px]">
            <Search className="size-4 text-[#9a9d94]" /><input className="min-w-0 flex-1 border-0 bg-transparent text-[13px] outline-0" value={find} onChange={(event) => setFind(event.target.value)} placeholder="Name, suburb, email or campaign…" aria-label="Search leads" />
            {find && <button type="button" aria-label="Clear search" className="grid size-6 place-items-center rounded border-0 bg-transparent text-muted" onClick={() => setFind("")}><X className="size-3.5" /></button>}
          </label>
        </div>
      )}

      {tab === "sources" ? <SourcesPanel manage={manage} link={Boolean(access.data?.link)} facebookReturn={facebookReturn} onFacebookReturned={() => { setFacebookReturn(undefined); if (linkedFacebook()) plainHash(); }} />
        : tab === "reports" ? <ReportsPanel />
        : access.isLoading || list.isLoading ? <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">{[0, 1, 2, 3, 4].map((item) => <Skeleton key={item} className="h-72 w-full rounded-2xl" />)}</div>
        : access.isError || list.isError ? <div role="alert" className="rounded-2xl border border-warning/30 bg-warning/5 p-6 text-[14px] leading-6 text-copy"><strong className="font-semibold text-ink">Leads could not be loaded.</strong> {problem(access.error ?? list.error, "Check your connection.")} <button className="border-0 bg-transparent p-0 font-semibold text-ink underline" onClick={() => { void access.refetch(); void list.refetch(); }}>Try again</button></div>
        : !leads.length ? (
          <div className="grid min-h-72 place-content-center justify-items-center gap-3 rounded-2xl border border-dashed border-[#cfd6d2] bg-[#fbfcfb] p-8 text-center">
            <span className="grid size-16 place-items-center rounded-full bg-white text-ink shadow-sm" aria-hidden><Inbox className="size-7" /></span>
            <strong className="text-[16px] font-semibold text-ink">No leads yet</strong>
            <p className="m-0 max-w-[52ch] text-[13.5px] leading-6 text-muted">Connect your enquiries inbox, your website form or your ads, and every new enquiry lands here with a reply already drafted.</p>
            {manage && <div className="flex flex-wrap justify-center gap-2"><button className="primary-button" onClick={() => setTab("sources")}><Plug className="size-4" />Connect a source</button><button className="secondary-button" onClick={() => setDialog("add")}><Plus className="size-4" />Add one by hand</button></div>}
          </div>
        ) : tab === "board" ? (
          <div className="grid gap-3 overflow-x-auto pb-2 md:grid-cols-[repeat(5,minmax(196px,1fr))]">
            {boardStages.map((stage) => {
              const column = searched.filter((lead) => lead.stage === stage).sort((a, b) => (b.drafts > 0 ? 1 : 0) - (a.drafts > 0 ? 1 : 0) || b.score - a.score || b.receivedAt.localeCompare(a.receivedAt));
              return (
                <section key={stage} aria-label={stageLabel[stage]} onDragOver={(event) => { if (dragging) { event.preventDefault(); setOver(stage); } }} onDragLeave={() => setOver((value) => (value === stage ? undefined : value))} onDrop={(event) => { event.preventDefault(); drop(stage); }}
                  className={`grid content-start gap-2 rounded-2xl border p-2.5 transition-colors ${over === stage ? "border-[#343b30] bg-[#f4f6f5]" : "border-line bg-[#fbfcfb]"}`}>
                  <header className="flex items-center justify-between px-1 pb-1" title={stages.find((item) => item.value === stage)?.hint}>
                    <strong className="text-[12.5px] font-semibold text-ink">{stageLabel[stage]}</strong><span className="rounded-full bg-white px-2 text-[11.5px] font-semibold tabular-nums text-muted">{column.length}</span>
                  </header>
                  <ul className="m-0 grid gap-2 p-0">
                    {column.map((lead) => <LeadCard key={lead.id} lead={lead} services={services} onOpen={() => setOpenId(lead.id)} onDragStart={(event) => { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", lead.id); setDragging(lead.id); }} />)}
                  </ul>
                  {!column.length && <p className="m-0 rounded-lg border border-dashed border-[#dfe4e1] p-3 text-center text-[12px] text-muted">{stage === "new" ? "No unanswered enquiries" : "None"}</p>}
                </section>
              );
            })}
          </div>
        ) : !filtered.length ? <p className="m-0 rounded-2xl border border-dashed border-[#cfd6d2] bg-[#fbfcfb] p-8 text-center text-[13.5px] text-muted">{find ? "Nothing matches that." : "No leads here."}</p> : (
          <div className="overflow-x-auto rounded-xl border border-line bg-white">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead><tr className="border-b border-line bg-[#fbfcfb] text-[11.5px] uppercase tracking-[.04em] text-muted"><th className="px-4 py-2.5 font-semibold">Lead</th><th className="px-3 py-2.5 font-semibold">Fit</th><th className="px-3 py-2.5 font-semibold">Wants</th><th className="px-3 py-2.5 font-semibold">From</th><th className="px-3 py-2.5 font-semibold">Stage</th><th className="px-3 py-2.5 font-semibold">Owner</th><th className="px-3 py-2.5 font-semibold">Arrived</th></tr></thead>
              <tbody>{filtered.map((lead) => {
                const look = temperatureLook[lead.temperature];
                return (
                  <tr key={lead.id} tabIndex={0} onClick={() => setOpenId(lead.id)} onKeyDown={(event) => { if (event.key === "Enter") setOpenId(lead.id); }} className="cursor-pointer border-b border-[#eef2f0] align-top last:border-0 hover:bg-[#fbfcfb]">
                    <td className="px-4 py-3"><strong className="block font-semibold text-ink">{leadName(lead)}</strong><span className="block text-[12px] text-muted">{lead.participantName && lead.contactName !== lead.participantName ? `${lead.contactName} · ` : ""}{lead.suburb ?? lead.contactEmail ?? lead.contactPhone ?? ""}</span><span className="mt-1 block"><Badges lead={lead} /></span></td>
                    <td className="px-3 py-3"><span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${look.chip}`}><i className={`size-1.5 rounded-full ${look.dot}`} />{lead.score}</span></td>
                    <td className="max-w-[260px] px-3 py-3 text-copy">{lead.services.length ? lead.services.map((service) => services.get(service) ?? service).join(", ") : <span className="text-muted">Not said</span>}</td>
                    <td className="px-3 py-3 text-copy"><span className="inline-flex items-center gap-1">{lead.channel === "email" && <Mail className="size-3.5 text-muted" />}{channelLabel[lead.channel]}</span>{lead.campaign && <span className="block text-[12px] text-muted">{lead.campaign}</span>}</td>
                    <td className={`px-3 py-3 font-semibold ${lead.stage === "won" ? "text-[#16815e]" : lead.stage === "lost" ? "text-[#c44d63]" : "text-ink"}`}>{stageLabel[lead.stage]}{lead.lostReason && <span className="block text-[12px] font-normal text-muted">{lead.lostReason}</span>}</td>
                    <td className="px-3 py-3 text-copy">{lead.ownerName ?? <span className="text-muted">Nobody</span>}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-muted">{ago(lead.receivedAt)}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}

      {dialog === "add" && <AddLeadModal onClose={() => setDialog(undefined)} onSaved={(lead) => { setDialog(undefined); notify("Lead added."); void list.refetch(); setOpenId(lead.id); }} />}
      {dialog === "settings" && <LeadSettingsModal onClose={() => setDialog(undefined)} onSaved={() => { setDialog(undefined); notify("Lead settings saved. New enquiries are scored with them."); void client.invalidateQueries({ queryKey: ["leads"] }); }} />}
      {openId && <LeadDrawer id={openId} manage={manage} onClose={close} />}
    </section>
  );
}
