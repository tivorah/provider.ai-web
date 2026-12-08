import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, ChevronRight, KeyRound, Link2, Plus, Search, Send, ShieldCheck, TriangleAlert, Upload, X } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AssistedTextarea } from "../../../components/AssistedTextarea";
import { CountUp } from "../../../components/CountUp";
import { PageHeader } from "../../../components/PageHeader";
import { Skeleton } from "../../../components/Skeleton";
import { firstTime } from "../../auth/signInHolds";
import { ApiError, integrationsApi, type ImportEntity, type ImportRun, type IntegrationItem } from "../../../liveApi";
import { fieldLabel, Modal } from "../../access/live/shared";
import { ImportFlow } from "./ImportFlow";

/** Asked for but not built yet. Shown so people can say which one they need first. */
const planned = [
  { id: "microsoft", name: "Microsoft 365", category: "Communications", purpose: "Bring shared provider mail into one team inbox.", mark: "M", colour: "#2563eb" },
  { id: "google", name: "Google Workspace", category: "Communications", purpose: "Connect Gmail for participant, worker and stakeholder communication.", mark: "G", colour: "#ea4335" },
  { id: "myob", name: "MYOB", category: "Finance", purpose: "Bring your customers and employees across from MYOB.", mark: "M", colour: "#7356bf" },
  { id: "docusign", name: "DocuSign", category: "Documents", purpose: "Issue and track service agreements and employment documents.", mark: "D", colour: "#d6a800" },
] as const;
const categories = ["All", "Files", "Finance", "Workforce", "Communications", "Documents"] as const;
const entityWord: Record<ImportEntity, [string, string]> = { participants: ["participant", "participants"], workers: ["team member", "team members"], shifts: ["shift", "shifts"], support_rates: ["support rate", "support rates"], pay_rates: ["pay rate", "pay rates"] };
/** "a, b and c" */
const listed = (words: string[]) => (words.length < 3 ? words.join(" and ") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);
const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
const problem = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);
const relative = new Intl.RelativeTimeFormat("en-AU", { numeric: "auto" });
function ago(iso: string) {
  const minutes = Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
  return Math.abs(minutes) < 1 ? "just now" : Math.abs(minutes) < 60 ? relative.format(minutes, "minute") : Math.abs(minutes) < 1440 ? relative.format(Math.round(minutes / 60), "hour") : relative.format(Math.round(minutes / 1440), "day");
}
const runLine = (run: ImportRun) => `${run.added} ${entityWord[run.entity][run.added === 1 ? 0 : 1]} brought in`;
const errorNote = "m-0 flex gap-2 rounded-lg border border-[#f0c7cf] bg-[#fdf3f5] p-3 text-[12.5px] leading-5 text-[#a83c52]";

function Mark({ mark, colour, size = "size-11" }: { mark: string; colour: string; size?: string }) {
  return <span className={`keep-colours grid ${size} shrink-0 place-items-center rounded-xl text-[11px] font-bold text-[#fff]`} style={{ background: colour }}>{mark}</span>;
}

/** How an organisation connects its own account: sign in at the service, or paste a key it created there. */
/** What went wrong when the person came back from signing in at the other service (see the API's integration callback). */
const returnProblem = (name: string, reason: string | null) =>
  reason === "denied" ? `${name} sign-in was cancelled, so nothing was connected. Sign in again and choose Allow access when ${name} asks.`
  : reason === "expired" ? `The ${name} sign-in took too long and expired. Sign in again to connect.`
  : reason === "forbidden" ? `Only an organisation owner or administrator can connect ${name}. Ask one of them to sign in here.`
  : `${name} could not be connected just now. Sign in again, and if it keeps failing, check that you chose the right ${name} organisation.`;

function ConnectPanel({ item, returned }: { item: IntegrationItem; returned?: string }) {
  const queryClient = useQueryClient();
  const [values, setValues] = useState<Record<string, string>>({});
  const signIn = useMutation({ mutationFn: () => integrationsApi.authorize(item.id), onSuccess: (address) => window.location.assign(address) });
  const withKey = useMutation({
    mutationFn: () => integrationsApi.connect(item.id, Object.fromEntries(Object.entries(values).filter(([, value]) => value.trim()))),
    onSuccess: (result) => { void queryClient.invalidateQueries({ queryKey: ["integrations"] }); notify(`${item.name} connected${result.accountName ? ` to ${result.accountName}` : ""}.`); },
  });
  if (!item.available) {
    return <div className="flex gap-3 rounded-xl border border-[#ecdcae] bg-[#fdf8e7] p-4 text-[13px] leading-6 text-[#6f5510]"><TriangleAlert className="mt-0.5 size-4 shrink-0" /><span><strong className="font-semibold">{item.name} is not switched on yet.</strong> Whoever runs your VivaWorkbench needs to finish its set-up before anyone can connect. Your data is not affected.</span></div>;
  }
  const again = item.connection.status === "error";
  return (
    <section className="grid gap-3 rounded-xl border border-line p-4">
      <div>
        <h3 className="m-0 text-[15px]! font-semibold!">{again ? `Connect ${item.name} again` : `Connect your ${item.name} account`}</h3>
        <p className="m-0 mt-1 text-[13px] leading-6 text-muted">{again ? item.connection.lastError ?? "The saved sign-in has stopped working." : item.connect.kind === "oauth" ? `You sign in at ${item.name} and approve access. VivaWorkbench never sees your ${item.name} password.` : `Create a key in ${item.name} and paste it here. It is stored encrypted and never shown again.`}</p>
      </div>
      {item.connect.kind === "oauth" ? (
        <>
          {returned && !signIn.isPending && !signIn.isError && <p role="alert" className={errorNote}><TriangleAlert className="mt-0.5 size-4 shrink-0" />{returned}</p>}
          {signIn.isError && <p role="alert" className={errorNote}><TriangleAlert className="mt-0.5 size-4 shrink-0" />{problem(signIn.error, `${item.name} could not be opened. Try again.`)}</p>}
          <button type="button" className="primary-button justify-self-start" disabled={signIn.isPending} onClick={() => signIn.mutate()}><Link2 className="size-4" />{signIn.isPending ? `Opening ${item.name}…` : `Sign in to ${item.name}`}</button>
        </>
      ) : (
        <form className="grid gap-3" onSubmit={(event: FormEvent) => { event.preventDefault(); withKey.mutate(); }}>
          {item.connect.fields?.map((field) => (
            <label key={field.name} className={fieldLabel}><span>{field.label}{field.optional && <span className="ml-1 font-normal text-muted">(optional)</span>}</span>
              <input className="workspace-field" type={field.secret ? "password" : "text"} autoComplete="off" spellCheck={false} required={!field.optional} value={values[field.name] ?? ""} onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))} />
              <small className="text-[12px] font-normal leading-5 text-muted">{field.help}</small>
            </label>
          ))}
          {withKey.isError && <p role="alert" className={errorNote}><TriangleAlert className="mt-0.5 size-4 shrink-0" />{problem(withKey.error, `${item.name} could not be connected. Try again.`)}</p>}
          <button className="primary-button justify-self-start" disabled={withKey.isPending}><KeyRound className="size-4" />{withKey.isPending ? "Checking the key…" : `Connect ${item.name}`}</button>
        </form>
      )}
    </section>
  );
}

function IntegrationDrawer({ item, returned, onClose }: { item: IntegrationItem; returned?: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const connected = item.connection.status === "connected";
  const isFile = item.connect.kind === "file";
  const disconnect = useMutation({ mutationFn: () => integrationsApi.disconnect(item.id), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["integrations"] }); notify(`${item.name} disconnected.`); setConfirming(false); } });
  useEffect(() => { const close = (event: KeyboardEvent) => { if (event.key === "Escape" && !event.defaultPrevented) onClose(); }; window.addEventListener("keydown", close); return () => window.removeEventListener("keydown", close); }, [onClose]);
  return (
    <div className="fixed inset-0 z-[110] flex justify-end app-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside role="dialog" aria-modal aria-label={item.name} className="drawer-in flex h-full w-full max-w-[780px] flex-col bg-white shadow-2xl">
        <header className="flex items-center justify-between gap-4 border-b border-line p-6">
          <div className="flex min-w-0 items-center gap-3.5"><Mark mark={item.mark} colour={item.colour} size="size-12" />
            <div className="min-w-0"><h2 className="m-0 truncate text-[20px]! font-semibold!">{item.name}</h2>
              <p className="m-0 mt-0.5 text-[13px] text-muted">{isFile ? "Upload a file. Nothing to connect." : connected ? <span className="font-semibold text-[#16815e]">Connected{item.connection.accountName ? ` to ${item.connection.accountName}` : ""}</span> : "Not connected"}</p></div>
          </div>
          <button className="icon-button" aria-label="Close" onClick={onClose}><X className="size-4" /></button>
        </header>
        <div className="grid content-start gap-5 overflow-y-auto p-6">
          <div className="flex gap-3 rounded-xl bg-[#f4f7f5] p-4 text-[13px] leading-6 text-copy"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-[#16815e]" /><span><strong className="font-semibold text-ink">What is read:</strong> {item.dataUsed}{!isFile && ` VivaWorkbench never changes anything in ${item.name}.`}</span></div>
          {!isFile && !connected && <ConnectPanel item={item} returned={returned} />}
          {(isFile || connected) && <ImportFlow key={item.id} item={item} />}
          {item.history.length > 0 && (
            <section>
              <h3 className="m-0 mb-2 text-[13px]! font-semibold! uppercase tracking-[.05em] text-muted!">Recent</h3>
              <ul className="m-0 grid list-none gap-1.5 p-0">
                {item.history.map((run) => <li key={run.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 rounded-lg border border-line px-3.5 py-2.5 text-[13px]"><span className="text-ink">{runLine(run)}{run.sourceName && <span className="text-muted"> · {run.sourceName}</span>}{run.failed > 0 && <span className="text-[#c44d63]"> · {run.failed} failed</span>}</span><time className="text-[12px] text-muted" dateTime={run.createdAt}>{ago(run.createdAt)}</time></li>)}
              </ul>
            </section>
          )}
          {connected && (
            <section className="border-t border-line pt-5">
              {confirming ? (
                <div className="grid gap-3 rounded-xl border border-[#f0c7cf] bg-[#fdf3f5] p-4">
                  <p className="m-0 text-[13px] leading-6 text-[#7c2c3d]"><strong className="font-semibold">Disconnect {item.name}?</strong> The saved sign-in is deleted from VivaWorkbench. Everyone you have already brought in stays.</p>
                  {disconnect.isError && <p role="alert" className="m-0 text-[12.5px] text-[#a83c52]">{problem(disconnect.error, "It could not be disconnected. Try again.")}</p>}
                  <div className="flex flex-wrap gap-2"><button type="button" className="secondary-button" disabled={disconnect.isPending} onClick={() => setConfirming(false)}>Keep it connected</button><button type="button" className="inline-flex min-h-9 items-center rounded-lg border-0 bg-[#c44d63] px-3.5 text-[13px] font-semibold text-[#fff] disabled:opacity-60" disabled={disconnect.isPending} onClick={() => disconnect.mutate()}>{disconnect.isPending ? "Disconnecting…" : "Disconnect"}</button></div>
                </div>
              ) : <button type="button" className="border-0 bg-transparent p-0 text-[13px] font-semibold text-[#c44d63]" onClick={() => setConfirming(true)}>Disconnect {item.name}</button>}
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}

function RequestModal({ app, onClose }: { app: string; onClose: () => void }) {
  const [name, setName] = useState(app);
  const send = useMutation({ mutationFn: (need: string) => integrationsApi.requestApp(name.trim(), need), onSuccess: () => { notify("Request recorded. Thank you."); onClose(); } });
  return (
    <Modal title="Request an integration" description="Tell us the job it should do, not just the name of the software." icon={Send} busy={send.isPending} onClose={onClose}
      onSubmit={(event) => send.mutate(String(new FormData(event.currentTarget).get("need") ?? "").trim())}
      footer={<><button type="button" className="secondary-button" onClick={onClose} disabled={send.isPending}>Cancel</button><button className="primary-button" disabled={send.isPending}>{send.isPending ? "Sending…" : "Send request"}<ChevronRight className="size-4" /></button></>}>
      <label className={fieldLabel}>App name<input className="workspace-field" required minLength={2} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. your rostering or payroll system" /></label>
      <label className={fieldLabel}>What should it help your team do?<AssistedTextarea kind="general" name="need" className="workspace-field min-h-24 py-2.5" required minLength={10} maxLength={1000} placeholder="Describe what you currently type twice or move by hand." /></label>
      {send.isError && <p role="alert" className={errorNote}><TriangleAlert className="mt-0.5 size-4 shrink-0" />{problem(send.error, "The request could not be sent. Try again.")}</p>}
    </Modal>
  );
}

export function LiveIntegrations() {
  const client = useQueryClient();
  const catalogue = useQuery({ queryKey: ["integrations"], queryFn: integrationsApi.list });
  const [category, setCategory] = useState<(typeof categories)[number]>("All");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  // Why the last sign-in at another service failed, shown in that integration's panel until it is closed.
  const [returned, setReturned] = useState<{ id: string; reason: string | null }>();
  const [requesting, setRequesting] = useState<string | null>(null);
  const list = catalogue.data ?? [];

  // Back from signing in at another service: #/integrations?integration=xero&status=connected|error
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
    const id = params.get("integration");
    if (!id) return;
    history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/integrations`);
    setOpenId(id);
    // Back with a held sign-in: it is only saved once this signed-in person confirms it.
    const hold = params.get("hold");
    if (params.get("status") === "confirm" && hold) {
      if (!firstTime(hold)) return;
      void integrationsApi.complete(id, hold)
        .then(() => notify("Connected. You can bring your data in now."))
        .catch((cause) => notify(cause instanceof ApiError ? cause.message : "That could not be connected. Try again."))
        .finally(() => void client.invalidateQueries({ queryKey: ["integrations"] }));
      return;
    }
    if (params.get("status") === "error") setReturned({ id, reason: params.get("reason") });
  }, [client]);

  const matches = (text: string, kind: string) => (category === "All" || kind === category) && text.toLowerCase().includes(query.trim().toLowerCase());
  const live = useMemo(() => list.filter((item) => matches(`${item.name} ${item.category} ${item.summary}`, item.category)), [list, category, query]); // eslint-disable-line react-hooks/exhaustive-deps
  const soon = planned.filter((item) => matches(`${item.name} ${item.category} ${item.purpose}`, item.category));
  const connected = list.filter((item) => item.connection.status === "connected");
  const broughtIn = list.reduce((sum, item) => sum + item.history.reduce((total, run) => total + run.added, 0), 0);
  const open = list.find((item) => item.id === openId);

  return (
    <section className="page w-full max-w-none px-[clamp(12px,1.5vw,24px)] pb-14 pt-8 text-[13px]">
      <PageHeader category="Administration" title="Integrations" description="Connect the tools your team already uses and bring your records across. VivaWorkbench stays the place you work; each connection reads only what it needs.">
        <button className="secondary-button" onClick={() => setRequesting("")}><Plus className="size-4" />Request integration</button>
      </PageHeader>

      <div className="sage-dark relative isolate mb-5 flex flex-wrap items-center justify-between gap-x-10 gap-y-6 overflow-hidden rounded-[24px] px-6 py-7 text-[#fff] sm:px-9">
        <div className="max-w-[560px]">
          <h2 className="m-0 text-[clamp(22px,2.4vw,30px)]! font-semibold! leading-tight! tracking-[-.03em]! [color:#fff]!">Bring your data with you.</h2>
          <p className="m-0 mt-2 text-[14.5px] leading-6 text-[#fff]/75">Moving from another system should not mean typing everyone in again. Connect it, check who would come across, then bring them in. Nothing is copied until you say so.</p>
          <ol className="stagger m-0 mt-4 flex list-none flex-wrap gap-x-5 gap-y-2 p-0 text-[13px] font-medium text-[#fff]/90">
            {["Connect or upload", "Check the list", "Bring them in"].map((step, index) => <li key={step} className="flex items-center gap-2"><span className="grid size-6 place-items-center rounded-full bg-brand-600 text-[12px] font-bold text-[#fff]">{index + 1}</span>{step}</li>)}
          </ol>
        </div>
        <div className="flow" aria-hidden>
          <div className="grid gap-2">{(list.length ? list : [{ id: "a", mark: "CSV", colour: "#2f8f5b" }, { id: "b", mark: "X", colour: "#13b5ea" }, { id: "c", mark: "EH", colour: "#6d4aff" }]).slice(0, 3).map((item) => <span key={item.id} className="flow-tile" style={{ background: item.colour }}>{item.mark}</span>)}</div>
          <span className="flow-line">{[0, 0.8, 1.6].map((delay) => <i key={delay} style={{ ["--d" as string]: `${delay}s` }} />)}</span>
          <span className="flow-tile flow-home" style={{ background: "var(--color-brand-600)" }}>P</span>
        </div>
      </div>

      <div className="summary-grid">
        <div className="summary-card"><p className="text-[13px] font-medium text-muted">Connected</p><strong className="mb-1.5 mt-3 block text-[26px] font-semibold leading-none tracking-[-.03em] text-ink">{catalogue.isLoading ? "…" : <CountUp value={String(connected.length)} />}</strong><p className="text-xs leading-5 text-muted">{connected.length ? connected.map((item) => item.name).join(" · ") : "Nothing connected yet"}</p></div>
        <div className="summary-card"><p className="text-[13px] font-medium text-muted">Records brought in</p><strong className="mb-1.5 mt-3 block text-[26px] font-semibold leading-none tracking-[-.03em] text-ink">{catalogue.isLoading ? "…" : <CountUp value={String(broughtIn)} />}</strong><p className="text-xs leading-5 text-muted">{broughtIn ? "From your recent imports" : "Start with a spreadsheet export"}</p></div>
      </div>

      <div className="mb-4 flex items-center gap-3 max-md:flex-col max-md:items-stretch">
        <label className="flex h-9 min-w-0 max-w-[420px] flex-1 items-center gap-2 rounded-lg border border-[#d5dcd8] bg-white px-2.5">
          <Search className="size-4 text-[#9a9d94]" />
          <input className="min-w-0 flex-1 border-0 bg-transparent text-[13px] outline-0" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name or job…" aria-label="Search integrations" />
          {query && <button className="border-0 bg-transparent" aria-label="Clear search" onClick={() => setQuery("")}><X className="size-3.5" /></button>}
        </label>
        <nav className="workspace-tabs mb-0! max-w-full overflow-x-auto" aria-label="Integration categories">
          {categories.map((item) => <button key={item} className={category === item ? "active" : ""} onClick={() => setCategory(item)}>{item}</button>)}
        </nav>
      </div>

      {catalogue.isLoading ? <div className="grid gap-3 lg:grid-cols-2">{Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-40 rounded-xl" />)}</div>
        : catalogue.isError ? <div role="alert" className="rounded-2xl border border-warning/30 bg-warning/5 p-6 text-[14px] leading-6 text-copy"><strong className="font-semibold text-ink">Integrations could not be loaded.</strong> {problem(catalogue.error, "Check your connection.")} <button className="border-0 bg-transparent p-0 font-semibold text-ink underline" onClick={() => catalogue.refetch()}>Try again</button></div>
        : (
          <div className="stagger grid gap-3 lg:grid-cols-2">
            {live.map((item) => {
              const on = item.connection.status === "connected"; const isFile = item.connect.kind === "file"; const last = item.history[0];
              return (
                <article key={item.id} className="group grid grid-cols-[44px_1fr] items-start gap-4 rounded-xl border border-line bg-white p-5 transition-[border-color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[#c3ccc7] hover:shadow-[0_14px_30px_-22px_rgba(20,22,26,.45)]">
                  <Mark mark={item.mark} colour={item.colour} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <h2 className="m-0 text-[15px]! font-semibold!">{item.name}</h2>
                      {on && <span className="badge-pop inline-flex items-center gap-1 text-[12px] font-semibold text-[#16815e]"><Check className="size-3.5" />Connected{item.connection.accountName ? ` · ${item.connection.accountName}` : ""}</span>}
                      {item.connection.status === "error" && <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#c44d63]"><TriangleAlert className="size-3.5" />Needs reconnecting</span>}
                      {!item.available && <span className="text-[12px] font-semibold text-[#a8690c]">Not switched on yet</span>}
                    </div>
                    <small className="mt-0.5 block text-[12px] text-muted">{item.category} · Brings in {listed(item.imports.map((entry) => entityWord[entry.entity][1]))}</small>
                    <p className="mb-0 mt-2.5 text-[13px] leading-6 text-copy">{item.summary}</p>
                    {last && <p className="mb-0 mt-2 text-[12px] text-muted">Last time: {runLine(last)} · {ago(last.createdAt)}</p>}
                    <div className="mt-3.5">
                      {isFile ? <button className="primary-button" onClick={() => setOpenId(item.id)}><Upload className="size-4" />Upload a file</button>
                        : on ? <button className="primary-button" onClick={() => setOpenId(item.id)}>Bring data in<ArrowRight className="size-4" /></button>
                        : <button className={item.available ? "primary-button" : "secondary-button"} onClick={() => setOpenId(item.id)}>{item.available ? "Connect" : "See details"}<ArrowRight className="size-4" /></button>}
                    </div>
                  </div>
                </article>
              );
            })}
            {soon.map((item) => (
              <article key={item.id} className="grid grid-cols-[44px_1fr] items-start gap-4 rounded-xl border border-dashed border-[#cfd6d2] bg-[#fbfcfb] p-5">
                <Mark mark={item.mark} colour={item.colour} />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5"><h2 className="m-0 text-[15px]! font-semibold!">{item.name}</h2><span className="text-[12px] font-semibold text-muted">Coming soon</span></div>
                  <small className="mt-0.5 block text-[12px] text-muted">{item.category}</small>
                  <p className="mb-0 mt-2.5 text-[13px] leading-6 text-copy">{item.purpose}</p>
                  <button className="secondary-button mt-3.5" onClick={() => setRequesting(item.name)}>Ask for this</button>
                </div>
              </article>
            ))}
          </div>
        )}
      {!catalogue.isLoading && !catalogue.isError && !live.length && !soon.length && (
        <div className="grid min-h-48 place-content-center text-center text-muted">
          <strong className="text-ink">Nothing matches that search</strong>
          <button className="mt-2 border-0 bg-transparent text-[13px] font-semibold text-ink" onClick={() => { setQuery(""); setCategory("All"); }}>Clear filters</button>
        </div>
      )}

      {open && <IntegrationDrawer key={open.id} item={open} returned={returned?.id === open.id ? returnProblem(open.name, returned.reason) : undefined} onClose={() => { setOpenId(null); setReturned(undefined); }} />}
      {requesting !== null && <RequestModal app={requesting} onClose={() => setRequesting(null)} />}
    </section>
  );
}
