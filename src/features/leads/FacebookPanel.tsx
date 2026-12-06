/**
 * The business's own Facebook: connect once, pick the pages whose lead forms feed Leads, and bring in ad spend for
 * cost per lead. In sample mode (before VivaWorkbench's Meta app is approved) the same flow runs on a sample account.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, FlaskConical, Link2Off, Megaphone, RefreshCw, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Skeleton } from "../../components/Skeleton";
import { firstTime } from "../auth/signInHolds";
import { ApiError, leadsApi, type MetaAdAccount, type MetaStatus } from "../../liveApi";
import { ModalForm, problemFrom } from "../participants/live/shared";
import { ago, notify } from "./model";

const problem = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);
/** Coming back from Facebook (or the sample account), the page says how it went. */
/** `confirm:{hold}`: back from Facebook with a held sign-in, saved only once this signed-in person confirms it. */
export type FacebookReturn = "connected" | "cancelled" | "error" | "no-pages" | `confirm:${string}`;
const returnMessages: Record<"cancelled" | "error" | "no-pages", string> = {
  cancelled: "Facebook wasn't connected. You can try again any time.",
  error: "Facebook couldn't be connected. Try again, and allow everything Facebook asks for.",
  "no-pages": "Facebook connected, but that account doesn't manage any pages. Sign in with an account that's an admin of your business page.",
};

/** Send the browser to Facebook, or (sample mode) straight back to the page picker. */
function go(url: string) {
  const target = new URL(url, window.location.href);
  if (target.hash.startsWith("#/leads")) window.location.hash = target.hash;
  else window.location.assign(target.toString());
}

function PagePicker({ status, onClose, onDone }: { status: MetaStatus; onClose: () => void; onDone: () => void }) {
  const pages = status.connection?.pages ?? [];
  const [chosen, setChosen] = useState<string[]>(() => pages.filter((page) => !page.enabled).map((page) => page.id));
  const [days, setDays] = useState<0 | 30 | 90>(90);
  const demo = status.connection?.mode === "demo";
  const add = useMutation({
    mutationFn: () => leadsApi.addPages(chosen, days),
    onSuccess: (result) => {
      const count = result.sources.length;
      if (count) notify(days ? `Taking leads from ${count === 1 ? "1 page" : `${count} pages`}. Bringing in the last ${days} days now.` : `Taking leads from ${count === 1 ? "1 page" : `${count} pages`}.`);
      for (const item of result.problems) notify(item);
      onDone();
    },
  });
  const toggle = (id: string) => setChosen((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  return (
    <ModalForm title="Choose your pages" description="Leads from these pages' lead forms (on Facebook and Instagram) come into Leads, with a reply drafted for each." icon={Megaphone} submitLabel={chosen.length ? `Take leads from ${chosen.length === 1 ? "1 page" : `${chosen.length} pages`}` : "Choose a page"} busy={add.isPending} error={add.isError ? problemFrom(add.error).message : undefined} onClose={onClose} width="max-w-[600px]!" onSubmit={() => { if (chosen.length) add.mutate(); }}>
      <ul className="m-0 grid list-none gap-2 p-0">
        {pages.map((page) => {
          const on = chosen.includes(page.id);
          return (
            <li key={page.id}>
              <label className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors ${page.enabled ? "cursor-default border-line bg-[#fbfcfb]" : on ? "border-[#343b30] bg-white" : "border-line bg-white hover:border-[#c3ccc7]"}`}>
                <input type="checkbox" className="size-4 accent-[#343b30]" checked={page.enabled || on} disabled={page.enabled} onChange={() => toggle(page.id)} />
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#f1f3f2] text-[13px] font-semibold text-ink">{page.name.slice(0, 1)}</span>
                <span className="min-w-0 flex-1"><strong className="block truncate text-[13.5px] font-semibold text-ink">{page.name}</strong><span className="block text-[12px] text-muted">{page.category ?? "Facebook page"}</span></span>
                {page.enabled && <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#16815e]"><CircleCheck className="size-3.5" />Taking leads</span>}
              </label>
            </li>
          );
        })}
      </ul>
      <fieldset className="m-0 grid gap-2 border-0 p-0">
        <legend className="mb-1.5 text-[12.5px] font-semibold text-ink">Leads already on Facebook</legend>
        {([[90, "Bring in the last 90 days", "Everything Facebook still holds. The last two weeks get a drafted reply; older ones come in as a record."], [30, "Bring in the last 30 days", ""], [0, "Only new leads from now on", ""]] as const).map(([value, label, hint]) => (
          <label key={value} className="flex cursor-pointer items-start gap-2.5 text-[13px] text-ink">
            <input type="radio" name="import" className="mt-0.5 accent-[#343b30]" checked={days === value} onChange={() => setDays(value)} />
            <span>{label}{hint && <span className="block text-[12px] text-muted">{hint}</span>}</span>
          </label>
        ))}
      </fieldset>
      {demo && <p className="m-0 flex items-start gap-2 rounded-lg bg-canvas p-3 text-[12.5px] leading-5 text-muted"><FlaskConical className="mt-0.5 size-4 shrink-0" />Sample pages with made-up leads. Older sample leads come in already moved along (answered, won or lost) so the board and reports look like a few months of use.</p>}
    </ModalForm>
  );
}

/**
 * Which ad accounts are the business's own. The person connecting may also run ads for other businesses (an agency, or
 * someone who works for two providers), so spend only counts from the accounts ticked here.
 */
function AdAccountsModal({ accounts, onClose, onDone }: { accounts: MetaAdAccount[]; onClose: () => void; onDone: () => void }) {
  const [chosen, setChosen] = useState<string[]>(() => accounts.filter((account) => account.chosen).map((account) => account.id));
  const save = useMutation({ mutationFn: () => leadsApi.chooseAdAccounts(chosen), onSuccess: () => { notify(chosen.length ? "Ad accounts saved. Their spend is being brought in now." : "No ad accounts chosen. Ad spend won't be read from Facebook."); onDone(); } });
  const toggle = (id: string) => setChosen((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  return (
    <ModalForm title="Choose your ad accounts" description="Tick only the ad accounts that run this business's ads. If you also manage ads for other businesses, leave theirs unticked so their spend stays out of your reports." icon={Megaphone} submitLabel="Save" busy={save.isPending} error={save.isError ? problemFrom(save.error).message : undefined} onClose={onClose} width="max-w-[560px]!" onSubmit={() => save.mutate()}>
      {accounts.length ? (
        <ul className="m-0 grid list-none gap-2 p-0">
          {accounts.map((account) => {
            const on = chosen.includes(account.id);
            return (
              <li key={account.id}>
                <label className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors ${on ? "border-[#343b30] bg-white" : "border-line bg-white hover:border-[#c3ccc7]"}`}>
                  <input type="checkbox" className="size-4 accent-[#343b30]" checked={on} onChange={() => toggle(account.id)} />
                  <span className="min-w-0 flex-1"><strong className="block truncate text-[13.5px] font-semibold text-ink">{account.name}</strong><span className="block text-[12px] text-muted">Account {account.id}{account.currency ? ` · ${account.currency}` : ""}</span></span>
                </label>
              </li>
            );
          })}
        </ul>
      ) : <p className="m-0 text-[13px] text-muted">This Facebook account can't see any ad accounts. Lead forms still work; ad spend can be typed in under Reports.</p>}
      {accounts.some((account) => chosen.includes(account.id) && account.currency && account.currency !== "AUD") && <p className="m-0 text-[12px] leading-5 text-muted">Spend is shown as Facebook reports it, in each account's own currency, without converting it.</p>}
    </ModalForm>
  );
}

function DisconnectModal({ demo, onClose, onDone }: { demo: boolean; onClose: () => void; onDone: () => void }) {
  const [clear, setClear] = useState(demo);
  const remove = useMutation({ mutationFn: () => leadsApi.disconnectMeta(clear), onSuccess: (result) => { notify(result.sampleLeadsRemoved ? `Facebook disconnected and ${result.sampleLeadsRemoved} sample leads removed.` : "Facebook disconnected. Leads already in are kept."); onDone(); } });
  return (
    <ModalForm title="Disconnect Facebook" description={demo ? "The sample account and its pages are removed." : "Your pages stop sending leads here and ad spend stops syncing. Leads already in VivaWorkbench are kept."} icon={Link2Off} danger submitLabel="Disconnect" busy={remove.isPending} error={remove.isError ? problemFrom(remove.error).message : undefined} onClose={onClose} onSubmit={() => remove.mutate()}>
      {demo && <label className="flex cursor-pointer items-start gap-2.5 text-[13px] text-ink"><input type="checkbox" className="mt-0.5 size-4 accent-[#343b30]" checked={clear} onChange={(event) => setClear(event.target.checked)} /><span>Also delete the sample leads<span className="block text-[12px] text-muted">Do this before connecting the real Facebook account, so made-up leads don't mix with real ones.</span></span></label>}
    </ModalForm>
  );
}

/**
 * `manage`: can work leads (import, test, sync). `link`: can also connect or disconnect the business's Facebook, which
 * needs permission to manage integrations too (owners and administrators by default).
 */
export function FacebookPanel({ manage, link, returned, onReturned, onManual }: { manage: boolean; link: boolean; returned?: FacebookReturn; onReturned: () => void; onManual: () => void }) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["leads", "meta"], queryFn: leadsApi.meta });
  const [picking, setPicking] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [choosingAccounts, setChoosingAccounts] = useState(false);
  const refresh = () => { void client.invalidateQueries({ queryKey: ["leads"] }); };
  useEffect(() => {
    if (!returned) return;
    if (returned.startsWith("confirm:") && !firstTime(returned.slice(8))) return;
    const confirm = returned.startsWith("confirm:") ? leadsApi.completeMeta(returned.slice(8)).then(() => "connected" as const) : Promise.resolve(returned);
    void confirm.catch((cause) => { notify(problem(cause, returnMessages.error)); return undefined; }).then(async (outcome) => {
      if (!outcome) return;
      const result = await query.refetch();
      if (outcome !== "connected") { notify(returnMessages[outcome as keyof typeof returnMessages]); return; }
      void client.invalidateQueries({ queryKey: ["leads"] });
      // Reconnecting with every page already added: nothing to choose, leads just start again.
      const pages = result.data?.connection?.pages ?? [];
      if (pages.length && pages.every((page) => page.enabled)) notify("Facebook is connected again. Leads from your pages arrive as before.");
      else setPicking(true);
    });
    onReturned();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [returned]);
  const connect = useMutation({ mutationFn: leadsApi.connectMeta, onSuccess: (result) => go(result.authorizeUrl), onError: (cause) => notify(problem(cause, "Facebook couldn't be connected just now.")) });
  const sync = useMutation({ mutationFn: leadsApi.syncSpend, onSuccess: () => { refresh(); notify("Ad spend brought up to date."); }, onError: (cause) => { refresh(); notify(problem(cause, "Ad spend couldn't be synced.")); } });
  const expire = useMutation({ mutationFn: leadsApi.sampleExpiry, onSuccess: () => { refresh(); notify("The sample connection now shows as expired, as it would if Facebook ended it."); } });

  if (query.isLoading) return <Skeleton className="h-40 w-full rounded-2xl" />;
  if (query.isError || !query.data) return null;
  const status = query.data;
  const connection = status.connection;
  const demo = connection ? connection.mode === "demo" : status.mode === "demo";
  const expired = connection?.status === "expired";
  const expiresSoon = connection?.tokenExpiresAt && new Date(connection.tokenExpiresAt).getTime() - Date.now() < 10 * 86_400_000;
  const added = connection?.pages.filter((page) => page.enabled) ?? [];
  // The person's own sign-in running out stops ad spend only; each page keeps its own access, so leads carry on.
  const leadsStopped = expired && (added.length === 0 || added.some((page) => page.error));
  const accounts = connection?.adAccounts ?? [];
  const ownAccounts = accounts.filter((account) => account.chosen);

  return (
    <section className={`grid gap-4 rounded-2xl border bg-white p-5 ${expired ? "border-[#ecdcae]" : "border-line"}`} aria-label="Facebook and Instagram lead ads">
      <div className="flex flex-wrap items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#f4f6f5] text-ink"><Megaphone className="size-[18px]" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="m-0 text-[14.5px]! font-semibold! text-ink">Facebook and Instagram lead ads</h2>
          <p className="m-0 mt-0.5 text-[12.5px] text-muted">{connection ? <>{connection.accountName} · connected {ago(connection.connectedAt)}</> : "Leads from your lead forms arrive the moment someone submits, with a reply drafted. Your ad spend comes too, so reports show what each new participant cost."}</p>
        </div>
        {connection && <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${expired ? "bg-[#fdf8e7] text-[#6f5510]" : "bg-[#f1f3f2] text-ink"}`}><i className={`size-1.5 rounded-full ${expired ? "bg-[#d99a1e]" : "bg-[#16815e]"}`} />{expired ? "Needs reconnecting" : demo ? "Sample account" : "Connected"}</span>}
      </div>

      {expired && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-[#ecdcae] bg-[#fdf8e7] p-3 text-[12.5px] leading-5 text-[#6f5510]"><TriangleAlert className="size-4 shrink-0" /><span className="min-w-0 flex-1">{leadsStopped ? <><strong className="font-semibold">Leads from Facebook have stopped.</strong> {connection?.lastError ?? "Facebook ended the connection."} Reconnect to start them again; nothing already in is lost.</> : connection?.lastError ?? "Ad spend has stopped updating. Connect Facebook again to carry on."}</span>{link && <button type="button" className="primary-button" disabled={connect.isPending} onClick={() => connect.mutate()}>Reconnect Facebook</button>}</div>}
      {!expired && expiresSoon && <p className="m-0 flex items-start gap-2 rounded-lg border border-[#ecdcae] bg-[#fdf8e7] p-2.5 text-[12.5px] leading-5 text-[#6f5510]"><TriangleAlert className="mt-0.5 size-3.5 shrink-0" />Facebook's sign-in ends {ago(connection!.tokenExpiresAt!)}. Reconnect before then so ad spend keeps syncing.</p>}

      {connection ? (
        <>
          <ul className="m-0 grid list-none gap-1.5 p-0">
            {connection.pages.map((page) => (
              <li key={page.id} className="flex items-center gap-3 rounded-lg px-1 py-1.5 text-[13px]">
                <span className="grid size-7 shrink-0 place-items-center rounded-md bg-[#f1f3f2] text-[12px] font-semibold text-ink">{page.name.slice(0, 1)}</span>
                <span className="min-w-0 flex-1 truncate"><strong className="font-semibold text-ink">{page.name}</strong>{page.category && <span className="ml-2 text-[12px] text-muted">{page.category}</span>}</span>
                {page.enabled && page.error && !expired ? <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#6f5510]" title={page.error}><TriangleAlert className="size-3.5" />Needs attention</span> : page.enabled ? <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#16815e]"><CircleCheck className="size-3.5" />Taking leads</span> : <span className="text-[12px] text-muted">Not added</span>}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#eef1ef] pt-3 text-[12.5px] text-muted">
            <span>{ownAccounts.length ? <>Ad spend from {ownAccounts.map((account) => account.name).join(", ")}{connection.spendSyncedAt ? `, synced ${ago(connection.spendSyncedAt)}` : ""}</> : accounts.length ? `No ad account chosen yet. Facebook shows ${accounts.length === 1 ? "1 ad account" : `${accounts.length} ad accounts`}; choose this business's own so spend counts in reports.` : "No ad accounts on this Facebook account."}</span>
            {link && accounts.length > 0 && <button type="button" className="border-0 bg-transparent p-0 text-[12.5px] font-semibold text-ink underline" onClick={() => setChoosingAccounts(true)}>{ownAccounts.length ? "Change" : "Choose ad accounts"}</button>}
          </div>
          {manage && <div className="flex flex-wrap items-center gap-2">
            {link && <button type="button" className="primary-button" disabled={expired} onClick={() => setPicking(true)}>{added.length ? "Choose pages" : "Choose your pages"}</button>}
            <button type="button" className="secondary-button" disabled={sync.isPending || expired || !ownAccounts.length} onClick={() => sync.mutate()}><RefreshCw className={`size-3.5 ${sync.isPending ? "animate-spin" : ""}`} />Sync ad spend</button>
            {link && !expired && <button type="button" className="secondary-button" disabled={connect.isPending} onClick={() => connect.mutate()}>Reconnect</button>}
            {link && demo && !expired && <button type="button" className="border-0 bg-transparent p-0 text-[12.5px] font-semibold text-muted hover:text-ink" disabled={expire.isPending} onClick={() => expire.mutate()}>Try an expired connection</button>}
            {link && <button type="button" className="ml-auto border-0 bg-transparent p-0 text-[12.5px] font-semibold text-muted hover:text-[#c44d63]" onClick={() => setDisconnecting(true)}><Link2Off className="mr-1 inline size-3.5 align-[-2px]" />Disconnect</button>}
          </div>}
        </>
      ) : status.mode === "off" ? (
        <p className="m-0 rounded-lg bg-canvas p-3 text-[12.5px] leading-5 text-copy">Facebook lead ads aren't switched on for this VivaWorkbench yet.{link && <> <button type="button" className="border-0 bg-transparent p-0 font-semibold text-ink underline" onClick={onManual}>Add a page with a page access token</button> instead.</>}</p>
      ) : link ? (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="primary-button" disabled={connect.isPending} onClick={() => connect.mutate()}>{connect.isPending ? "Connecting…" : demo ? "Connect a sample Facebook account" : "Connect with Facebook"}</button>
          <span className="text-[12px] leading-5 text-muted">VivaWorkbench asks to see your pages, read lead forms and leads, and read ad spend. It never posts or changes your ads.</span>
        </div>
      ) : <p className="m-0 text-[12.5px] text-muted">Not connected yet.{manage ? " An owner or administrator can connect the business's Facebook here." : ""}</p>}

      {demo && <p className="m-0 flex items-start gap-2 rounded-lg bg-canvas p-3 text-[12px] leading-5 text-muted"><FlaskConical className="mt-0.5 size-3.5 shrink-0" />Sample mode. VivaWorkbench's Meta app isn't set up yet, so this uses a sample account with made-up leads and ad spend, and nothing goes to Facebook. Replies to sample leads are marked as sent without emailing anyone. Once the Meta app is approved, the same button signs in to the business's real Facebook.</p>}
      {status.mode === "live" && status.missing.length > 0 && <p className="m-0 text-[12px] text-muted">Still to set up by whoever runs VivaWorkbench: {status.missing.join(", ")}.</p>}
      {link && !connection && status.mode === "live" && <button type="button" className="justify-self-start border-0 bg-transparent p-0 text-[12px] font-semibold text-muted underline" onClick={onManual}>Have a page access token? Add a page by hand</button>}

      {picking && connection && <PagePicker status={status} onClose={() => setPicking(false)} onDone={() => { setPicking(false); refresh(); }} />}
      {choosingAccounts && connection && <AdAccountsModal accounts={accounts} onClose={() => setChoosingAccounts(false)} onDone={() => { setChoosingAccounts(false); refresh(); }} />}
      {disconnecting && <DisconnectModal demo={demo} onClose={() => setDisconnecting(false)} onDone={() => { setDisconnecting(false); refresh(); }} />}
    </section>
  );
}
