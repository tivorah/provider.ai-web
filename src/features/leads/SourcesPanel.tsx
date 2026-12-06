/** Where leads come from: a mailbox Sage reads, the website form, Meta and Google lead ads, and Zapier. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Download, ExternalLink, Globe, Inbox, KeyRound, Loader2, Mail, Megaphone, Plug, RefreshCw, Search, Send, Trash2, TriangleAlert, Webhook } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Select } from "../../components/Select";
import { Skeleton } from "../../components/Skeleton";
import { ApiError, leadsApi, type LeadSource, type LeadSourceKind } from "../../liveApi";
import { fieldLabel } from "../access/live/shared";
import { ModalForm, problemFrom } from "../participants/live/shared";
import { FacebookPanel, type FacebookReturn } from "./FacebookPanel";
import { ago, notify, sourceKindLabel } from "./model";

const problem = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);
const kinds: Array<{ kind: LeadSourceKind; Icon: typeof Mail; blurb: string }> = [
  { kind: "mailbox", Icon: Mail, blurb: "Sage reads your enquiries inbox every 10 minutes, picks out the real enquiries, and drafts each reply." },
  { kind: "web_form", Icon: Globe, blurb: "A ready-made enquiry form to link to, or a web address your own website's form posts to." },
  { kind: "meta", Icon: Megaphone, blurb: "Leads from Facebook and Instagram lead ads arrive the moment someone submits." },
  { kind: "google_ads", Icon: Search, blurb: "Leads from Google Ads lead form assets arrive the moment someone submits." },
  { kind: "webhook", Icon: Webhook, blurb: "Anything else: Zapier, Make, your CRM or booking tool, sending JSON." },
];

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <label className="grid gap-1 text-[11.5px] font-semibold text-muted">{label}
      <span className="flex gap-1.5">
        <input readOnly value={value} onFocus={(event) => event.currentTarget.select()} className="workspace-field min-w-0 flex-1 font-mono text-[12px]!" />
        <button type="button" className="secondary-button shrink-0" onClick={() => { void navigator.clipboard.writeText(value).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }); }}>{copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}{copied ? "Copied" : "Copy"}</button>
      </span>
    </label>
  );
}

function SourceCard({ source, manage, onChanged }: { source: LeadSource; manage: boolean; onChanged: () => void }) {
  const Icon = kinds.find((item) => item.kind === source.kind)?.Icon ?? Plug;
  const toggle = useMutation({ mutationFn: (enabled: boolean) => leadsApi.changeSource(source.id, { enabled }), onSuccess: (next) => { onChanged(); notify(next.enabled ? `${next.name} switched on.` : `${next.name} paused.`); }, onError: (cause) => notify(problem(cause, "That could not be changed.")) });
  const [on, setOn] = useState(source.enabled);
  const check = useMutation({ mutationFn: () => leadsApi.checkSource(source.id), onSuccess: () => { onChanged(); notify("Checked the mailbox."); }, onError: (cause) => notify(problem(cause, "The mailbox could not be checked.")) });
  const rotate = useMutation({ mutationFn: () => leadsApi.changeSource(source.id, { rotateToken: true }), onSuccess: () => { onChanged(); notify("New address made. Update it wherever the old one was used."); } });
  const remove = useMutation({ mutationFn: () => leadsApi.removeSource(source.id), onSuccess: () => { onChanged(); notify("Source removed. Its leads are kept."); } });
  const reimport = useMutation({ mutationFn: () => leadsApi.importSource(source.id, 90), onSuccess: () => { onChanged(); notify("Bringing in the last 90 days. Leads already here are skipped."); }, onError: (cause) => notify(problem(cause, "The import couldn't start.")) });
  const test = useMutation({
    mutationFn: () => leadsApi.testSource(source.id),
    onSuccess: (result) => {
      if (result.testWith) { window.open(result.testWith, "_blank", "noopener"); return; }
      onChanged(); notify("A sample lead just arrived. Sage has read it and drafted a reply. Find it under New on the pipeline.");
    },
    onError: (cause) => notify(problem(cause, "The test lead couldn't be sent.")),
  });
  const page = source.kind === "meta" && Boolean(source.settings.connectionId);
  const imported = source.settings.import;
  const broken = source.lastError || (source.kind === "mailbox" && source.mailboxStatus !== "connected");
  return (
    <li className="grid gap-3 rounded-2xl border border-line bg-white p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#f4f6f5] text-ink"><Icon className="size-[18px]" /></span>
        <div className="min-w-0 flex-1">
          <strong className="block truncate text-[14.5px] font-semibold text-ink">{source.name}</strong>
          <span className="block text-[12.5px] text-muted">{page ? `Facebook page${source.settings.demo ? " · sample" : ""}` : sourceKindLabel[source.kind]}{source.mailboxAddress ? ` · ${source.mailboxAddress}` : ""}{source.mailboxOwner ? ` (${source.mailboxOwner}'s connection)` : ""}</span>
        </div>
        {manage && (
          <button type="button" role="switch" aria-checked={on} aria-label={on ? "Pause" : "Switch on"} disabled={toggle.isPending}
            onClick={() => { const next = !on; setOn(next); toggle.mutate(next, { onError: () => setOn(!next) }); }}
            className={`relative h-6 w-11 shrink-0 rounded-full border-0 transition-colors ${on ? "bg-[#343b30]" : "bg-[#d5dcd8]"}`}><i className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-[left] ${on ? "left-[22px]" : "left-0.5"}`} /></button>
        )}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
        <span><strong className="font-semibold text-ink tabular-nums">{source.leads}</strong> leads</span>
        <span><strong className="font-semibold text-ink tabular-nums">{source.won}</strong> won</span>
        {source.lastLeadAt && <span>Last lead {ago(source.lastLeadAt)}</span>}
        {source.kind === "mailbox" && source.lastCheckedAt && <span>Checked {ago(source.lastCheckedAt)}</span>}
      </div>
      {broken && <p className="m-0 flex items-start gap-2 rounded-lg border border-[#ecdcae] bg-[#fdf8e7] p-2.5 text-[12.5px] leading-5 text-[#6f5510]"><TriangleAlert className="mt-0.5 size-3.5 shrink-0" />{source.lastError ?? "The mailbox needs connecting again."}{source.kind === "mailbox" && <a href="#/inbox" className="ml-1 font-semibold text-[#6f5510]">Open Email</a>}</p>}
      {source.urls?.form && <div className="grid gap-2">
        <CopyField label="Link to your ready-made enquiry form" value={source.urls.form} />
        <CopyField label="Or point your own website form here (POST)" value={source.urls.submit!} />
        <a href={source.urls.form} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 justify-self-start text-[12.5px] font-semibold text-ink">Preview the form<ExternalLink className="size-3" /></a>
      </div>}
      {source.kind === "google_ads" && source.urls?.webhook && <div className="grid gap-2">
        <CopyField label="Webhook URL (Google Ads › lead form › webhook integration)" value={source.urls.webhook} />
        <CopyField label="Key" value={source.urls.key ?? ""} />
      </div>}
      {page && <div className="grid gap-2 text-[12.5px]">
        {source.settings.forms && <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-muted">Lead forms:</span>
          {source.settings.forms.length ? source.settings.forms.map((form) => <span key={form.id} className="rounded-md bg-[#f1f3f2] px-2 py-0.5 font-medium text-ink">{form.name}</span>) : <span className="text-muted">none on this page yet. Leads arrive as soon as you create one.</span>}
        </div>}
        {imported?.status === "running" && <p className="m-0 flex items-center gap-2 text-copy"><Loader2 className="size-3.5 animate-spin" />Bringing in leads from the last {imported.days} days… {imported.added} so far</p>}
        {imported?.status === "done" && imported.days > 0 && <p className="m-0 text-muted">Brought in {imported.added === 1 ? "1 lead" : `${imported.added} leads`} from the last {imported.days} days{imported.at ? `, ${ago(imported.at)}` : ""}.</p>}
        {imported?.status === "failed" && <p className="m-0 text-[#6f5510]">{imported.error ?? "The import stopped part-way."}</p>}
      </div>}
      {source.kind === "meta" && !page && source.urls?.webhook && <div className="grid gap-2">
        <p className="m-0 text-[12.5px] text-muted">Page {source.settings.pageId}{source.settings.hasPageToken ? " · page token saved" : " · no page token"}</p>
        <CopyField label="Callback URL (Meta app › Webhooks › Page › leadgen)" value={source.urls.webhook} />
      </div>}
      {manage && <div className="flex flex-wrap items-center gap-2 border-t border-[#eef1ef] pt-3">
        {page && <button type="button" className="secondary-button" disabled={test.isPending || !on || Boolean(source.lastError)} onClick={() => test.mutate()}>{source.settings.demo ? <Send className="size-3.5" /> : <ExternalLink className="size-3.5" />}{test.isPending ? "Sending…" : "Send a test lead"}</button>}
        {page && <button type="button" className="secondary-button" disabled={reimport.isPending || imported?.status === "running" || !on || Boolean(source.lastError)} onClick={() => reimport.mutate()}><Download className="size-3.5" />Bring in older leads</button>}
        {source.kind === "mailbox" && <button type="button" className="secondary-button" disabled={check.isPending || !on} onClick={() => check.mutate()}><RefreshCw className={`size-3.5 ${check.isPending ? "animate-spin" : ""}`} />{check.isPending ? "Checking…" : "Check now"}</button>}
        {(source.kind === "web_form" || source.kind === "webhook" || source.kind === "google_ads") && <button type="button" className="secondary-button" disabled={rotate.isPending} onClick={() => { if (window.confirm("Make a new address? The old one stops working straight away.")) rotate.mutate(); }}><KeyRound className="size-3.5" />New address</button>}
        <button type="button" className="ml-auto border-0 bg-transparent p-0 text-[12.5px] font-semibold text-muted hover:text-[#c44d63]" onClick={() => { if (window.confirm(`Remove ${source.name}? Leads it brought in are kept.`)) remove.mutate(); }}><Trash2 className="mr-1 inline size-3.5 align-[-2px]" />Remove</button>
      </div>}
    </li>
  );
}

function AddSourceModal({ kind, data, onClose, onSaved }: { kind: LeadSourceKind; data: Awaited<ReturnType<typeof leadsApi.sources>>; onClose: () => void; onSaved: (source: LeadSource) => void }) {
  const free = data.mailboxes.filter((mailbox) => !mailbox.used && mailbox.status === "connected");
  const [mailboxId, setMailboxId] = useState(free[0]?.id ?? "");
  const [name, setName] = useState(kind === "mailbox" ? "Enquiries inbox" : kind === "web_form" ? "Website enquiry form" : kind === "meta" ? "Facebook lead ads" : kind === "google_ads" ? "Google Ads lead form" : "Zapier");
  const [pageId, setPageId] = useState("");
  const [pageToken, setPageToken] = useState("");
  const [intro, setIntro] = useState("");
  const save = useMutation({ mutationFn: () => leadsApi.addSource({ kind, name: name.trim(), mailboxId: kind === "mailbox" ? mailboxId : undefined, pageId: kind === "meta" ? pageId.trim() : undefined, pageToken: kind === "meta" ? pageToken.trim() : undefined, intro: kind === "web_form" && intro.trim() ? intro.trim() : undefined }), onSuccess: onSaved });
  const Icon = kinds.find((item) => item.kind === kind)?.Icon ?? Plug;
  const blocked = kind === "mailbox" && !free.length;
  return (
    <ModalForm title={`Add ${sourceKindLabel[kind].toLowerCase()}`} description={kinds.find((item) => item.kind === kind)?.blurb} icon={Icon} submitLabel="Add source" busy={save.isPending} error={save.isError ? problemFrom(save.error).message : undefined} onClose={onClose} width="max-w-[600px]!" onSubmit={() => { if (!blocked) save.mutate(); }}>
      <label className={fieldLabel}>Name<input value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={80} required className="workspace-field" /></label>
      {kind === "mailbox" && (blocked
        ? <p className="m-0 rounded-lg bg-canvas p-3 text-[13px] leading-6 text-copy">Connect the mailbox your enquiries arrive in first (for example info@ or intake@). <a href="#/inbox" className="font-semibold text-ink">Connect a mailbox in Email</a>, then come back here.</p>
        : <>
          <label className={fieldLabel}>Which mailbox<Select value={mailboxId} onChange={setMailboxId} options={free.map((mailbox) => ({ value: mailbox.id, label: mailbox.address }))} ariaLabel="Which mailbox" /></label>
          <p className="m-0 text-[12.5px] leading-5 text-muted">Only emails Sage judges to be enquiries (and replies from people you are talking to) are kept as leads. Everything else is left untouched in the mailbox. Replies you approve are sent from this mailbox, in the same email thread.</p>
        </>)}
      {kind === "web_form" && <label className={fieldLabel}><span>Line at the top of the form <span className="font-normal text-muted">(optional)</span></span><textarea value={intro} onChange={(event) => setIntro(event.target.value)} maxLength={400} className="workspace-field min-h-16 py-2.5 leading-6" placeholder="Tell us a little about the support you're looking for…" /></label>}
      {kind === "meta" && <>
        <p className="m-0 text-[12.5px] leading-5 text-muted">For a page you can't connect with “Connect with Facebook”: paste its ID and a page access token. Connecting with Facebook is easier and keeps the token up to date for you.</p>
        {!data.meta.configured && <p className="m-0 flex gap-2 rounded-lg border border-[#ecdcae] bg-[#fdf8e7] p-3 text-[12.5px] leading-5 text-[#6f5510]"><TriangleAlert className="mt-0.5 size-3.5 shrink-0" />Leads reach a page added by hand only once VivaWorkbench's Meta app is set up (META_APP_SECRET and META_VERIFY_TOKEN).</p>}
        <label className={fieldLabel}>Facebook page ID<input value={pageId} onChange={(event) => setPageId(event.target.value.replace(/\D/g, ""))} inputMode="numeric" required className="workspace-field" placeholder="From the page's About › Page transparency" /></label>
        <label className={fieldLabel}>Page access token<input value={pageToken} onChange={(event) => setPageToken(event.target.value)} type="password" required minLength={20} className="workspace-field" placeholder="A long-lived token with leads_retrieval" /></label>
        <p className="m-0 text-[12px] text-muted">The token is stored encrypted and only used to fetch each new lead.</p>
      </>}
      {kind === "google_ads" && <p className="m-0 text-[12.5px] leading-5 text-muted">After adding, copy the webhook URL and key into your lead form asset in Google Ads (Lead form › Lead delivery option › Webhook integration), then press “Send test data”.</p>}
      {kind === "webhook" && <p className="m-0 text-[12.5px] leading-5 text-muted">Send a JSON POST with fields like name, email, phone, message, suburb, postcode, ndis_number, funding and services. Any other fields are read too.</p>}
    </ModalForm>
  );
}

export function SourcesPanel({ manage, link, facebookReturn, onFacebookReturned }: { manage: boolean; link: boolean; facebookReturn?: FacebookReturn; onFacebookReturned: () => void }) {
  const client = useQueryClient();
  // While a Facebook page is bringing in its leads, look every few seconds so the count moves.
  const query = useQuery({ queryKey: ["leads", "sources"], queryFn: leadsApi.sources, refetchInterval: (current) => (current.state.data?.sources.some((source) => source.settings.import?.status === "running") ? 2500 : false) });
  const [adding, setAdding] = useState<LeadSourceKind>();
  const refresh = () => { void client.invalidateQueries({ queryKey: ["leads"] }); };
  // When an import finishes, the board, reports and the Facebook panel catch up.
  const running = query.data?.sources.filter((source) => source.settings.import?.status === "running").length ?? 0;
  const wasRunning = useRef(running);
  useEffect(() => { if (wasRunning.current > running) void client.invalidateQueries({ queryKey: ["leads"] }); wasRunning.current = running; }, [running, client]);
  if (query.isLoading) return <div className="grid gap-4 md:grid-cols-2">{[0, 1].map((item) => <Skeleton key={item} className="h-48 w-full rounded-2xl" />)}</div>;
  if (query.isError || !query.data) return <p role="alert" className="m-0 rounded-xl border border-warning/30 bg-warning/5 p-4 text-[13.5px] text-copy">{problem(query.error, "Sources could not be loaded.")}</p>;
  const data = query.data;
  const notes: ReactNode[] = [];
  if (!data.ai) notes.push("Sage is switched off, so enquiries are read by simple rules and replies use a plain template.");
  if (!data.emailReady) notes.push("VivaWorkbench's own email sending isn't set up, so approved replies can only go out through a connected mailbox.");
  return (
    <div className="grid gap-6">
      {notes.length > 0 && <div className="flex gap-2 rounded-xl border border-line bg-canvas p-3.5 text-[12.5px] leading-5 text-copy"><Inbox className="mt-0.5 size-4 shrink-0 text-muted" /><div className="grid gap-1">{notes.map((note, index) => <p key={index} className="m-0">{note}</p>)}</div></div>}
      <FacebookPanel manage={manage} link={link} returned={facebookReturn} onReturned={onFacebookReturned} onManual={() => setAdding("meta")} />
      {data.sources.length > 0 && <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-2">{data.sources.map((source) => <SourceCard key={`${source.id}:${source.enabled}`} source={source} manage={manage} onChanged={refresh} />)}</ul>}
      {manage && (
        <section className="grid gap-3">
          <h2 className="m-0 text-[14px]! font-semibold! text-ink">{data.sources.length ? "Add another source" : "Connect where your enquiries come from"}</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {kinds.filter((item) => item.kind !== "meta" || data.meta.mode === "off").map(({ kind, Icon, blurb }) => (
              <button key={kind} type="button" onClick={() => setAdding(kind)} className="grid content-start gap-2 rounded-2xl border border-dashed border-[#cfd6d2] bg-[#fbfcfb] p-4 text-left transition-colors hover:border-[#aab3ae] hover:bg-white">
                <span className="flex items-center gap-2 text-[13.5px] font-semibold text-ink"><Icon className="size-4" />{sourceKindLabel[kind]}</span>
                <span className="text-[12.5px] leading-5 text-muted">{blurb}</span>
              </button>
            ))}
          </div>
          <p className="m-0 text-[12px] text-muted">Phone calls, referrals and walk-ins: use “Add a lead” at the top of the page.</p>
        </section>
      )}
      {adding && <AddSourceModal kind={adding} data={data} onClose={() => setAdding(undefined)} onSaved={(source) => { setAdding(undefined); refresh(); notify(`${source.name} added.`); }} />}
    </div>
  );
}
