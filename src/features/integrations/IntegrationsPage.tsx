import { ArrowRight, Check, ChevronRight, Plus, Search, Settings2, X } from "lucide-react";
import { AssistedTextarea } from "../../components/AssistedTextarea";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { PageHeader } from "../../components/PageHeader";
import { isMockMode } from "../../api";
import { useXeroConnection, XeroConnectionPanel } from "./XeroConnection";

type Integration = {
  id: string;
  name: string;
  category: "Communications" | "Finance" | "Workforce" | "Documents";
  purpose: string;
  moves: string;
  mark: string;
  colour: string;
  /** Backed by a real API connection flow (vs. demo-only or coming soon). */
  live?: boolean;
};

const catalogue: Integration[] = [
  { id: "xero", name: "Xero", category: "Finance", purpose: "Send approved invoices and reconcile payments without re-entering data.", moves: "Contacts, invoices, payments and credit notes", mark: "X", colour: "#13b5ea", live: true },
  { id: "microsoft", name: "Microsoft 365", category: "Communications", purpose: "Bring shared provider mail into one secure team inbox.", moves: "Email, sender details and attachments", mark: "M", colour: "#2563eb" },
  { id: "google", name: "Google Workspace", category: "Communications", purpose: "Connect Gmail for participant, worker and stakeholder communication.", moves: "Email, sender details and attachments", mark: "G", colour: "#ea4335" },
  { id: "myob", name: "MYOB", category: "Finance", purpose: "Move approved billing records into your existing accounting workflow.", moves: "Customers, invoices and payment status", mark: "M", colour: "#7356bf" },
  { id: "employment-hero", name: "Employment Hero Payroll", category: "Workforce", purpose: "Export approved hours when the roster and timesheets are ready for payroll.", moves: "People, approved hours and pay categories", mark: "EH", colour: "#6d4aff" },
  { id: "docusign", name: "DocuSign", category: "Documents", purpose: "Issue and track service agreements and employment documents.", moves: "Documents, recipients and signing status", mark: "D", colour: "#d6a800" },
];

const categories = ["All", "Communications", "Finance", "Workforce", "Documents"] as const;

export function IntegrationsPage() {
  const xero = useXeroConnection();
  // Demo workspace only: non-Xero connections are simulated locally.
  const [demoConnected, setDemoConnected] = useState<string[]>(() => (isMockMode ? ["microsoft"] : []));
  const [category, setCategory] = useState<(typeof categories)[number]>("All");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Integration | null>(null);
  const [requesting, setRequesting] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const isConnected = (item: Integration) => (item.live ? xero.connected : demoConnected.includes(item.id));
  const isAvailable = (item: Integration) => item.live || isMockMode;

  // Returning from the Xero sign-in redirect: #/integrations?integration=xero&status=connected|error
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
    if (params.get("integration") !== "xero") return;
    notify(params.get("status") === "connected" ? "Xero connected to VivaWorkbench." : "Xero could not be connected. Try again.");
    if (params.get("status") === "error") setSelected(catalogue[0]);
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }, []);

  const visible = useMemo(
    () => catalogue.filter((item) => (category === "All" || item.category === category) && `${item.name} ${item.category} ${item.purpose}`.toLowerCase().includes(query.toLowerCase())),
    [category, query],
  );
  const connected = catalogue.filter(isConnected);

  function notify(copy: string) {
    setNotice(copy);
    window.setTimeout(() => setNotice(""), 2600);
  }
  const connect = (item: Integration) => {
    if (item.live) return void xero.connect();
    setDemoConnected((current) => [...current, item.id]);
    notify(`${item.name} connected (demo).`);
  };
  const disconnect = async (item: Integration) => {
    if (item.live) await xero.disconnect();
    else setDemoConnected((current) => current.filter((id) => id !== item.id));
    setSelected(null);
    notify(`${item.name} disconnected.`);
  };

  return (
    <section className="page w-full max-w-none px-[clamp(12px,1.5vw,24px)] pb-14 pt-8 text-[13px]">
      <PageHeader category="Administration" title="Integrations" description="Connect the other apps your team already uses. VivaWorkbench stays the source of truth; each connection only exchanges the records its workflow needs.">
        <button className="secondary-button" onClick={() => setRequesting("")}><Plus className="size-4" />Request integration</button>
      </PageHeader>

      <div className="summary-grid">
        <div className="summary-card">
          <p className="text-[13px] font-medium text-muted">Connected apps</p>
          <strong className="mb-1.5 mt-3 block text-[26px] font-semibold leading-none tracking-[-.03em] text-ink">{xero.loading ? "…" : connected.length}</strong>
          <p className="text-xs leading-5 text-muted">{connected.length ? connected.map((item) => item.name).join(" · ") : "Nothing connected yet"}</p>
        </div>
        <div className="summary-card">
          <p className="text-[13px] font-medium text-muted">Available to connect</p>
          <strong className="mb-1.5 mt-3 block text-[26px] font-semibold leading-none tracking-[-.03em] text-ink">{catalogue.filter((item) => isAvailable(item) && !isConnected(item)).length}</strong>
          <p className="text-xs leading-5 text-muted">{isMockMode ? "Demo connections stay in this browser" : "More apps are on the way"}</p>
        </div>
      </div>

      <div className="mb-4 flex items-center gap-3 max-md:flex-col max-md:items-stretch">
        <label className="flex h-9 min-w-0 max-w-[420px] flex-1 items-center gap-2 rounded-lg border border-[#d5dcd8] bg-white px-2.5">
          <Search className="size-4 text-[#9a9d94]" />
          <input className="min-w-0 flex-1 border-0 bg-transparent text-[13px] outline-0" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search apps by name or workflow…" />
          {query && <button className="border-0 bg-transparent" aria-label="Clear search" onClick={() => setQuery("")}><X className="size-3.5" /></button>}
        </label>
        <nav className="workspace-tabs mb-0!" aria-label="Integration categories">
          {categories.map((item) => <button key={item} className={category === item ? "active" : ""} onClick={() => setCategory(item)}>{item}</button>)}
        </nav>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {visible.map((item) => {
          const on = isConnected(item);
          const available = isAvailable(item);
          return (
            <article key={item.id} className="grid grid-cols-[44px_1fr_auto] items-start gap-4 rounded-xl border border-line bg-white p-5 transition-colors hover:border-[#c3ccc7] max-sm:grid-cols-[44px_1fr]">
              <span className="grid size-11 place-items-center rounded-xl text-xs font-bold text-white" style={{ background: item.colour }}>{item.mark}</span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="m-0 text-[15px]! font-semibold!">{item.name}</h2>
                  {on && <span className="inline-flex items-center gap-1 rounded-full bg-positive/10 px-2 py-0.5 text-[11px] font-semibold text-positive"><Check className="size-3" />Connected</span>}
                  {!available && <span className="rounded-full bg-[#eef2f0] px-2 py-0.5 text-[11px] font-medium text-muted">Coming soon</span>}
                </div>
                <small className="mt-0.5 block text-[12px] text-muted">{item.category}</small>
                <p className="mb-0 mt-2.5 text-[13px] leading-6 text-copy">{item.purpose}</p>
                <p className="mb-0 mt-2 text-[12px] text-muted"><span className="font-medium text-copy">Data used:</span> {item.moves}</p>
              </div>
              {on ? (
                <button className="secondary-button max-sm:col-span-2" onClick={() => setSelected(item)}><Settings2 className="size-4" />Manage</button>
              ) : available ? (
                <button className="primary-button max-sm:col-span-2" onClick={() => (item.live ? setSelected(item) : connect(item))}>Connect<ArrowRight className="size-4" /></button>
              ) : (
                <button className="secondary-button max-sm:col-span-2" onClick={() => setRequesting(item.name)}>Request</button>
              )}
            </article>
          );
        })}
      </div>
      {!visible.length && (
        <div className="grid min-h-48 place-content-center text-center text-muted">
          <strong className="text-ink">No apps match that search</strong>
          <button className="mt-2 border-0 bg-transparent text-[13px] text-ink" onClick={() => { setQuery(""); setCategory("All"); }}>Clear filters</button>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-[110] flex justify-end app-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
          <aside className="flex h-full w-full max-w-[560px] flex-col overflow-y-auto bg-white shadow-2xl" role="dialog" aria-label={`${selected.name} connection`}>
            <header className="flex items-start justify-between gap-4 border-b border-line p-6">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl text-xs font-bold text-white" style={{ background: selected.colour }}>{selected.mark}</span>
                <div>
                  <h2 className="m-0 text-[18px]! font-semibold!">{selected.name}</h2>
                  <p className="m-0 mt-0.5 text-[12.5px] text-muted">{isConnected(selected) ? "Connected" : "Not connected"} · {selected.category}</p>
                </div>
              </div>
              <button className="icon-button" aria-label="Close" onClick={() => setSelected(null)}><X className="size-4" /></button>
            </header>
            <div className="grid gap-4 p-6">
              {selected.live ? (
                <XeroConnectionPanel connection={xero} />
              ) : (
                <>
                  <section className="rounded-lg border border-line p-4"><strong className="text-[13px]">Workflow</strong><p className="mb-0 mt-1.5 text-[13px] leading-6 text-muted">{selected.purpose}</p></section>
                  <section className="rounded-lg border border-line p-4"><strong className="text-[13px]">Permitted data</strong><p className="mb-0 mt-1.5 text-[13px] leading-6 text-muted">{selected.moves}</p></section>
                  <label className="flex items-center justify-between rounded-lg border border-line p-4"><span><strong className="block text-[13px]">Automatic sync</strong><small className="mt-1 block text-[12px] text-muted">Keep approved records up to date.</small></span><input type="checkbox" defaultChecked /></label>
                  <div className="flex justify-between gap-2">
                    <button className="secondary-button text-danger" onClick={() => disconnect(selected)}>Disconnect</button>
                    <button className="primary-button" onClick={() => { setSelected(null); notify(`${selected.name} settings saved.`); }}>Save</button>
                  </div>
                </>
              )}
            </div>
          </aside>
        </div>
      )}

      {requesting !== null && (
        <div className="modal-backdrop app-backdrop z-[120]!">
          <form className="modal-card max-w-[480px]!" onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setRequesting(null); notify("Integration request sent to the VivaWorkbench team."); }}>
            <button type="button" className="modal-close" aria-label="Close" onClick={() => setRequesting(null)}><X className="size-4" /></button>
            <h2 className="m-0 text-[18px]!">Request an integration</h2>
            <p className="mt-1 text-[13px] text-muted">Tell us the workflow, not just the software name.</p>
            <div className="mt-4 grid gap-4">
              <label className="grid gap-1.5 text-[12px] font-semibold">App name<input className="workspace-field" required defaultValue={requesting} placeholder="e.g. your payroll system" /></label>
              <label className="grid gap-1.5 text-[12px] font-semibold">What should it help your team do?<AssistedTextarea kind="general" className="workspace-field min-h-24 py-2.5" required placeholder="Describe the information you currently enter twice or move manually." /></label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="secondary-button" onClick={() => setRequesting(null)}>Cancel</button>
              <button className="primary-button">Send request<ChevronRight className="size-4" /></button>
            </div>
          </form>
        </div>
      )}
      {notice && <div className="action-toast" role="status"><Check className="size-4 text-[#58d3a5]" />{notice}</div>}
    </section>
  );
}
