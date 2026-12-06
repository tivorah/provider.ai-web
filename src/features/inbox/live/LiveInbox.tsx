import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { Archive, FileText, Inbox, Lock, Mail, MailPlus, Paperclip, PenLine, Plus, RefreshCw, Search, Send, ShieldCheck, Star, Trash2, Unplug, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { PageHeader } from "../../../components/PageHeader";
import { Select } from "../../../components/Select";
import { Skeleton } from "../../../components/Skeleton";
import { firstTime } from "../../auth/signInHolds";
import { ApiError, mailApi, type Mailbox, type MailFolder, type MailMessage, type MailOverview, type MailService } from "../../../liveApi";
import { dangerButton, Modal } from "../../access/live/shared";
import { Compose } from "./Compose";
import { folderNames, notify, shortDate, startFrom, useDebounced, who, type ComposeStart, type ListPage, type Row } from "./mail";
import { Reader } from "./Reader";

const folderIcons: Record<MailFolder, LucideIcon> = { inbox: Inbox, starred: Star, sent: Send, drafts: FileText, archive: Archive, trash: Trash2 };
const folderOrder: MailFolder[] = ["inbox", "starred", "sent", "drafts", "archive", "trash"];
const problem = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);
const same = (a: { mailboxId: string; id: string }, b: { mailboxId: string; id: string }) => a.mailboxId === b.mailboxId && a.id === b.id;
type Change = { read?: boolean; starred?: boolean; folder?: "inbox" | "archive" | "trash" };

/** The mail service's initial on its own colour. The colour is the service's, so it stays the same in the dark theme. */
function Mark({ service, size = "size-10 text-[15px]" }: { service?: Pick<MailService, "mark" | "colour">; size?: string }) {
  return <span aria-hidden className={`keep-colours grid shrink-0 place-items-center rounded-xl font-bold text-[#fff] ${size}`} style={{ background: service?.colour ?? "#6b7483" }}>{service?.mark ?? "@"}</span>;
}

/** Sends the browser to the mail service to sign in. It comes back to this screen when the person has approved. */
function useConnect() {
  return useMutation({ mutationFn: (provider: string) => mailApi.authorize(provider), onSuccess: (url) => window.location.assign(url), onError: (cause) => notify(problem(cause, "That mail service could not be reached. Try again.")) });
}

function ServiceCards({ overview }: { overview: MailOverview }) {
  const connect = useConnect();
  return <div className="stagger grid gap-3 sm:grid-cols-3">{overview.providers.map((service) => (
    <article key={service.id} className="feature-card flex flex-col gap-3 rounded-2xl border border-line bg-white p-4">
      <div className="flex items-center gap-3"><Mark service={service} /><div className="min-w-0"><h3 className="m-0 text-[15.5px]! font-semibold!">{service.name}</h3><p className="m-0 text-[12.5px] text-muted">{service.hint}</p></div></div>
      {service.available
        ? <button type="button" className="primary-button mt-auto w-full max-sm:min-h-11" disabled={connect.isPending} onClick={() => connect.mutate(service.id)}>{connect.isPending && connect.variables === service.id ? "Opening sign-in…" : `Connect ${service.name}`}</button>
        : <p className="m-0 mt-auto text-[12.5px] leading-5 text-muted"><strong className="font-semibold text-[#8a5a00]">Not switched on yet.</strong> Whoever runs your VivaWorkbench needs to add the {service.name} app details first.</p>}
    </article>
  ))}</div>;
}

/** First visit: what this is, what it does with your email, and the three services to choose from. */
function Welcome({ overview }: { overview: MailOverview }) {
  return (
    <div className="grid gap-5">
      <div className="sage-dark relative isolate flex flex-wrap items-center justify-between gap-6 overflow-hidden rounded-[24px] px-6 py-8 text-[#fff] sm:px-9">
        <div className="max-w-[600px]">
          <h2 className="m-0 text-[clamp(22px,2.4vw,30px)]! font-semibold! leading-tight! tracking-[-.03em]! [color:#fff]!">Your email, right where you work.</h2>
          <p className="m-0 mt-2 text-[14.5px] leading-6 text-[#fff]/75">Connect the mailbox you already use and read, answer and send from here. No more switching tabs to check for a reply from a plan manager.</p>
          <p className="m-0 mt-4 flex items-start gap-2.5 text-[13.5px] leading-6 text-[#fff]/90"><Lock className="mt-1 size-4 shrink-0 text-brand-400" /><span>Only you can see your mailbox. Your emails stay with Google, Microsoft or Zoho; VivaWorkbench shows them here and does not keep a copy.</span></p>
        </div>
        <div aria-hidden className="flex items-end gap-3 pr-2">{overview.providers.map((service, index) => <span key={service.id} className="mail-float" style={{ animationDelay: `${index * 0.5}s` }}><Mark service={service} size={index === 1 ? "size-16 text-[24px]" : "size-12 text-[18px]"} /></span>)}</div>
      </div>
      {!overview.ready && <p role="alert" className="m-0 rounded-2xl border border-warning/30 bg-warning/5 p-4 text-[13.5px] leading-6 text-copy"><strong className="font-semibold text-ink">Email needs a database update first.</strong> Ask whoever runs your VivaWorkbench to apply it, then come back here.</p>}
      <ServiceCards overview={overview} />
      <ul className="stagger m-0 grid list-none gap-3 p-0 sm:grid-cols-3">{[
        { icon: ShieldCheck, title: "You sign in with them, not us", text: "You approve access at your mail service. VivaWorkbench never sees your password." },
        { icon: Mail, title: "Everything you do every day", text: "Read, search, reply, forward, attach files, star, archive and delete." },
        { icon: Unplug, title: "Leave whenever you like", text: "Disconnect in one click. Nothing in your mailbox changes when you do." },
      ].map((point) => <li key={point.title} className="flex items-start gap-3 rounded-2xl bg-canvas p-4"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-ink"><point.icon className="size-[18px]" /></span><span><strong className="block text-[14px] font-semibold text-ink">{point.title}</strong><span className="block text-[13px] leading-5 text-muted">{point.text}</span></span></li>)}</ul>
    </div>
  );
}

/** Connected mailboxes, with the way to add another or let one go. */
function Mailboxes({ overview, onClose, onLeave }: { overview: MailOverview; onClose: () => void; onLeave: (mailbox: Mailbox) => void }) {
  const connect = useConnect();
  const service = (mailbox: Mailbox) => overview.providers.find((item) => item.id === mailbox.provider);
  const full = overview.mailboxes.length >= overview.limits.mailboxes;
  return (
    <Modal title="Your mailboxes" description="Only you can see these. Connect up to five." icon={MailPlus} onClose={onClose} width="max-w-[640px]" footer={<button type="button" className="secondary-button" onClick={onClose}>Done</button>}>
      <ul className="m-0 grid list-none gap-2 p-0">{overview.mailboxes.map((mailbox) => (
        <li key={mailbox.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-3">
          <Mark service={service(mailbox)} size="size-9 text-[14px]" />
          <span className="min-w-0 flex-1"><strong className="block truncate text-[14px] font-semibold text-ink">{mailbox.address}</strong><span className={`block text-[12.5px] font-medium ${mailbox.status === "connected" ? "text-positive" : "text-danger"}`}>{mailbox.status === "connected" ? "Connected" : mailbox.lastError ?? "Needs connecting again"}</span></span>
          {mailbox.status === "error" && <button type="button" className="primary-button" disabled={connect.isPending} onClick={() => connect.mutate(mailbox.provider)}>Connect again</button>}
          <button type="button" className="secondary-button text-danger" onClick={() => onLeave(mailbox)}>Disconnect</button>
        </li>
      ))}</ul>
      {full ? <p className="m-0 text-[13px] text-muted">You have connected the most mailboxes allowed. Disconnect one to add another.</p> : <><h3 className="m-0 text-[14px]! font-semibold!">Connect another</h3><ServiceCards overview={overview} /></>}
    </Modal>
  );
}

function RowSkeleton() {
  return <li className="grid gap-2 border-b border-line px-4 py-3.5" aria-hidden><div className="flex justify-between gap-6"><Skeleton className="h-3.5 w-32 rounded" /><Skeleton className="h-3 w-12 rounded" /></div><Skeleton className="h-3.5 w-3/4 rounded" /><Skeleton className="h-3 w-full rounded" /></li>;
}

/** The Email screen for a real workspace: the person's own connected mailboxes, read live from their mail service. */
export function LiveInbox() {
  const queryClient = useQueryClient();
  const overview = useQuery({ queryKey: ["mail"], queryFn: mailApi.overview, retry: false, staleTime: 30_000 });
  const [scope, setScope] = useState("all");
  const [folder, setFolder] = useState<MailFolder>("inbox");
  const [search, setSearch] = useState("");
  const query = useDebounced(search.trim());
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [open, setOpen] = useState<Row | null>(null);
  const [compose, setCompose] = useState<ComposeStart | null>(null);
  const [managing, setManaging] = useState(false);
  const [leaving, setLeaving] = useState<Mailbox | null>(null);
  const [inboxUnread, setInboxUnread] = useState<{ count: number; more: boolean } | null>(null);

  // Back from signing in at the mail service: say how it went, then tidy the address.
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
    const status = params.get("mailbox");
    if (!status) return;
    history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/inbox`);
    // The mail service sent the browser back with a held sign-in: it is only saved once this signed-in person confirms it.
    const hold = params.get("hold"), provider = params.get("provider");
    if (status === "confirm" && hold && provider) {
      if (!firstTime(hold)) return;
      void mailApi.complete(provider, hold)
        .then((result) => notify(`${result.address} connected. Your email is loading.`))
        .catch((cause) => notify(cause instanceof ApiError ? cause.message : "That mailbox could not be connected. Try again."))
        .finally(() => void queryClient.invalidateQueries({ queryKey: ["mail"] }));
      return;
    }
    notify(status === "cancelled" ? "Connecting was cancelled. Nothing was changed." : "That mailbox could not be connected. Try again, and check you approved access when asked.");
  }, [queryClient]);

  const mailboxes = overview.data?.mailboxes ?? [];
  const services = overview.data?.providers ?? [];
  const serviceOf = (mailboxId: string) => services.find((service) => service.id === mailboxes.find((mailbox) => mailbox.id === mailboxId)?.provider);
  const inScope = mailboxes.filter((mailbox) => scope === "all" || mailbox.id === scope);
  const folders = folderOrder.filter((item) => inScope.some((mailbox) => mailbox.folders.includes(item)));
  const active = inScope.filter((mailbox) => mailbox.folders.includes(folder));
  const ids = active.map((mailbox) => mailbox.id).join(",");
  useEffect(() => { if (scope !== "all" && mailboxes.length && !mailboxes.some((mailbox) => mailbox.id === scope)) setScope("all"); }, [mailboxes, scope]);
  useEffect(() => { if (folders.length && !folders.includes(folder)) setFolder("inbox"); }, [folders, folder]);

  // One request per mailbox, side by side. A mailbox that fails says so without blanking the others.
  const list = useInfiniteQuery({
    queryKey: ["mail", "list", ids, folder, query],
    enabled: active.length > 0,
    initialPageParam: {} as Record<string, string | null>,
    queryFn: async ({ pageParam }): Promise<ListPage> => {
      const targets = active.filter((mailbox) => pageParam[mailbox.id] !== null);
      const results = await Promise.allSettled(targets.map((mailbox) => mailApi.list(mailbox.id, folder, query || undefined, pageParam[mailbox.id] ?? undefined)));
      const page: ListPage = { items: [], cursors: Object.fromEntries(active.map((mailbox) => [mailbox.id, null])), problems: {} };
      results.forEach((result, index) => {
        const mailbox = targets[index]!;
        if (result.status === "fulfilled") { page.items.push(...result.value.messages.map((message) => ({ ...message, mailboxId: mailbox.id }))); page.cursors[mailbox.id] = result.value.next ?? null; }
        else page.problems[mailbox.id] = problem(result.reason, "This mailbox could not be loaded. Try again in a minute.");
      });
      return page;
    },
    getNextPageParam: (last) => (Object.values(last.cursors).some(Boolean) ? last.cursors : undefined),
    refetchInterval: 60_000, staleTime: 20_000, retry: false,
  });
  const rows = useMemo(() => {
    const seen = new Set<string>(); const all: Row[] = [];
    for (const page of list.data?.pages ?? []) for (const item of page.items) { const key = `${item.mailboxId}:${item.id}`; if (!seen.has(key)) { seen.add(key); all.push(item); } }
    return all.sort((a, b) => b.date.localeCompare(a.date));
  }, [list.data]);
  const visible = unreadOnly ? rows.filter((row) => row.unread) : rows;
  const problems = Object.entries(list.data?.pages[0]?.problems ?? {});
  const broken = problems.length > 0;
  // A mailbox that needs connecting again shows that in its status straight away.
  useEffect(() => { if (broken) void queryClient.invalidateQueries({ queryKey: ["mail"], exact: true }); }, [broken, queryClient]);
  useEffect(() => { if (folder === "inbox" && !query && list.data) setInboxUnread({ count: rows.filter((row) => row.unread).length, more: Boolean(list.hasNextPage) }); }, [folder, query, rows, list.data, list.hasNextPage]);
  const shown = open ? rows.find((row) => same(row, open)) ?? open : null;

  // After filing a few emails in a row the list is checked against the mail service once, a moment after the last one.
  const recheck = useRef(0);
  useEffect(() => () => window.clearTimeout(recheck.current), []);
  const recheckSoon = () => { window.clearTimeout(recheck.current); recheck.current = window.setTimeout(() => void queryClient.invalidateQueries({ queryKey: ["mail", "list"] }), 2500); };
  // The list changes the moment a button is pressed; if the mail service then says no, it is put back and the person is told.
  const change = useMutation({
    mutationFn: ({ row, change: wanted }: { row: Row; change: Change }) => mailApi.change(row.mailboxId, row.id, wanted),
    onMutate: async ({ row, change: wanted }) => {
      await queryClient.cancelQueries({ queryKey: ["mail", "list"] });
      const previous = queryClient.getQueriesData<InfiniteData<ListPage>>({ queryKey: ["mail", "list"] });
      for (const [key, data] of previous) {
        if (!data) continue;
        const leaves = Boolean(wanted.folder) || (key[3] === "starred" && wanted.starred === false);
        queryClient.setQueryData<InfiniteData<ListPage>>(key, { ...data, pages: data.pages.map((page) => ({ ...page, items: leaves ? page.items.filter((item) => !same(item, row)) : page.items.map((item) => (same(item, row) ? { ...item, ...(wanted.read === undefined ? {} : { unread: !wanted.read }), ...(wanted.starred === undefined ? {} : { starred: wanted.starred }) } : item)) })) });
      }
      if (open && same(open, row)) { if (wanted.folder) setOpen(null); else setOpen({ ...open, ...(wanted.read === undefined ? {} : { unread: !wanted.read }), ...(wanted.starred === undefined ? {} : { starred: wanted.starred }) }); }
      return { previous };
    },
    onError: (cause, _input, context) => { for (const [key, data] of context?.previous ?? []) queryClient.setQueryData(key, data); notify(problem(cause, "That did not go through. Nothing was changed.")); },
    onSuccess: (_result, { change: wanted }) => { if (wanted.folder) notify(wanted.folder === "trash" ? "Moved to the bin." : wanted.folder === "archive" ? "Archived." : "Moved to the inbox."); },
    onSettled: (_result, _error, { change: wanted }) => { if (wanted.folder) recheckSoon(); },
  });
  const act = (row: Row, wanted: Change) => change.mutate({ row, change: wanted });
  const read = (row: Row) => { setOpen(row); if (row.unread) act(row, { read: true }); };
  const leave = useMutation({
    mutationFn: (mailbox: Mailbox) => mailApi.disconnect(mailbox.id),
    onSuccess: (_result, mailbox) => {
      setLeaving(null); setOpen(null); setScope("all"); notify(`${mailbox.address} disconnected.`);
      // Take it off the screen first, so nothing asks the server for a mailbox that is no longer there.
      queryClient.setQueryData<MailOverview>(["mail"], (data) => data && { ...data, mailboxes: data.mailboxes.filter((item) => item.id !== mailbox.id) });
      queryClient.removeQueries({ queryKey: ["mail", "message", mailbox.id] });
      void queryClient.invalidateQueries({ queryKey: ["mail"], exact: true });
    },
    onError: (cause) => notify(problem(cause, "That mailbox could not be disconnected. Try again.")),
  });
  const connect = useConnect();
  const firstUsable = (scope !== "all" ? mailboxes.find((mailbox) => mailbox.id === scope && mailbox.status === "connected") : undefined) ?? mailboxes.find((mailbox) => mailbox.status === "connected");
  const write = () => firstUsable ? setCompose({ mailboxId: firstUsable.id, to: "", cc: "", subject: "" }) : setManaging(true);
  const answer = (message: MailMessage, mode: "reply" | "replyAll" | "forward") => { if (shown) setCompose(startFrom(message, shown.mailboxId, mailboxes.find((mailbox) => mailbox.id === shown.mailboxId)?.address ?? "", mode)); };
  const pick = (next: MailFolder) => { setFolder(next); setOpen(null); setUnreadOnly(false); };

  return (
    <section className="page w-full max-w-none px-[clamp(12px,1.5vw,24px)] pb-10 pt-8">
      <PageHeader category="Workspace" title="Email" description="Read and answer your email here, without leaving VivaWorkbench. Only you can see your mailbox.">
        {mailboxes.length > 0 && <><button type="button" className="secondary-button max-sm:min-h-11" onClick={() => setManaging(true)}><Plus />Mailboxes</button><button type="button" className="primary-button max-sm:min-h-11" onClick={write}><PenLine />Write an email</button></>}
      </PageHeader>

      {overview.isLoading ? <div className="grid gap-4"><Skeleton className="h-44 rounded-[24px]" /><div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map((item) => <Skeleton key={item} className="h-32 rounded-2xl" />)}</div></div>
        : overview.isError || !overview.data ? <div role="alert" className="rounded-2xl border border-warning/30 bg-warning/5 p-6 text-[14px] leading-6 text-copy"><strong className="font-semibold text-ink">Email is not available yet.</strong> {problem(overview.error, "It could not be loaded.")} <button type="button" className="border-0 bg-transparent p-0 font-semibold text-ink underline" onClick={() => overview.refetch()}>Try again</button></div>
        : !mailboxes.length ? <Welcome overview={overview.data} />
        : (
          <div className="overflow-hidden rounded-[22px] border border-line bg-white lg:grid lg:h-[calc(100dvh-215px)] lg:min-h-[560px] lg:grid-cols-[212px_minmax(300px,390px)_minmax(0,1fr)]">
            <aside className={`flex min-w-0 gap-2 border-line bg-[#fbfcfb] p-3 max-lg:flex-wrap max-lg:items-center max-lg:border-b lg:flex-col lg:border-r ${shown ? "max-lg:hidden" : ""}`} aria-label="Folders">
              {mailboxes.length > 1 && <Select ariaLabel="Which mailbox" size="sm" className="max-lg:w-full" value={scope} onChange={(value) => { setScope(value); setOpen(null); }} options={[{ value: "all", label: "All mailboxes" }, ...mailboxes.map((mailbox) => ({ value: mailbox.id, label: mailbox.address }))]} />}
              <nav className="flex min-w-0 gap-1 max-lg:overflow-x-auto lg:flex-col">{folders.map((item) => { const Icon = folderIcons[item]; const on = item === folder; return (
                <button key={item} type="button" aria-current={on ? "page" : undefined} onClick={() => pick(item)} className={`flex min-h-9 shrink-0 items-center gap-2.5 rounded-lg border-0 px-2.5 text-left text-[13.5px] transition-colors max-sm:min-h-11 ${on ? "bg-[#f4f6f5] font-semibold text-ink" : "bg-transparent font-medium text-copy hover:bg-canvas"}`}>
                  <Icon className="size-4 shrink-0" /><span className="lg:flex-1">{folderNames[item]}</span>
                  {item === "inbox" && inboxUnread && inboxUnread.count > 0 && <span className="text-[12px] font-bold text-ink" aria-label={`${inboxUnread.count} unread`}>{inboxUnread.count}{inboxUnread.more ? "+" : ""}</span>}
                </button>); })}</nav>
              <div className="mt-auto grid gap-1.5 border-t border-line pt-3 max-lg:hidden">
                {mailboxes.map((mailbox) => <button key={mailbox.id} type="button" onClick={() => setManaging(true)} title="Manage mailboxes" className="flex min-w-0 items-center gap-2 rounded-lg border-0 bg-transparent p-1 text-left hover:bg-canvas"><Mark service={serviceOf(mailbox.id)} size="size-6 rounded-md text-[11px]" /><span className="min-w-0"><span className="block truncate text-[12px] font-medium text-ink">{mailbox.address}</span>{mailbox.status === "error" && <span className="block text-[11.5px] font-semibold text-danger">Needs connecting again</span>}</span></button>)}
                <p className="m-0 flex items-start gap-1.5 px-1 pt-1 text-[11.5px] leading-4 text-muted"><Lock className="mt-0.5 size-3 shrink-0" />Private to you. Emails are not kept by VivaWorkbench.</p>
              </div>
            </aside>

            <div className={`flex min-h-0 min-w-0 flex-col border-line lg:border-r ${shown ? "max-lg:hidden" : ""}`}>
              <div className="grid gap-2 border-b border-line p-3">
                <label className="relative block"><span className="sr-only">Search email</span><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" /><input type="search" className="workspace-field w-full pl-9!" value={search} onChange={(event) => { setSearch(event.target.value); setOpen(null); }} placeholder={`Search ${folderNames[folder].toLowerCase()}`} /></label>
                <div className="flex items-center gap-1.5 text-[12.5px]">
                  {([["All", false], ["Unread", true]] as const).map(([label, value]) => <button key={label} type="button" aria-pressed={unreadOnly === value} onClick={() => setUnreadOnly(value)} className={`min-h-7 rounded-full border px-3 font-medium transition-colors max-sm:min-h-9 ${unreadOnly === value ? "border-pine-900 bg-pine-900 text-[#fff]" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>{label}</button>)}
                  <span className="ml-auto text-muted" aria-live="polite">{list.isFetching && !list.isLoading ? "Checking for new email…" : ""}</span>
                  <button type="button" className="icon-button size-8!" aria-label="Check for new email" onClick={() => list.refetch()}><RefreshCw className={list.isFetching ? "animate-spin" : ""} /></button>
                </div>
              </div>
              {problems.map(([mailboxId, text]) => { const mailbox = mailboxes.find((item) => item.id === mailboxId); return <p key={mailboxId} role="alert" className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-warning/5 px-4 py-2.5 text-[12.5px] leading-5 text-copy"><span className="min-w-0 flex-1">{text}</span>{mailbox && /connect/i.test(text) && <button type="button" className="border-0 bg-transparent p-0 font-semibold text-ink underline" onClick={() => connect.mutate(mailbox.provider)}>Connect again</button>}</p>; })}
              <ul className="m-0 min-h-0 flex-1 list-none overflow-y-auto p-0" aria-label={`${folderNames[folder]} emails`} aria-busy={list.isLoading}>
                {list.isLoading ? Array.from({ length: 7 }, (_, index) => <RowSkeleton key={index} />)
                  : !visible.length ? <li className="grid justify-items-center gap-2 px-6 py-14 text-center"><span className="grid size-12 place-items-center rounded-full bg-canvas text-muted"><Mail className="size-5" /></span><strong className="text-[14.5px] font-semibold text-ink">{query ? `No emails match “${query}”.` : unreadOnly ? "You are all caught up." : `Nothing in ${folderNames[folder].toLowerCase()}.`}</strong><span className="max-w-[30ch] text-[13px] text-muted">{query ? "Try a name, a subject or a word from the email." : unreadOnly ? "No unread email here." : "Emails will show here as they arrive."}</span></li>
                  : visible.map((row) => { const on = shown ? same(row, shown) : false; return (
                    <li key={`${row.mailboxId}:${row.id}`} className={`relative border-b border-line transition-colors ${on ? "bg-[#f4f6f5]" : "hover:bg-[#fafbfa]"}`}>
                      <button type="button" onClick={() => read(row)} aria-current={on ? "true" : undefined} className="grid w-full grid-cols-[minmax(0,1fr)] gap-0.5 border-0 bg-transparent py-3 pl-7 pr-11 text-left">
                        {row.unread && <span aria-label="Unread" className="absolute left-3 top-[19px] size-2 rounded-full bg-brand-600" />}
                        <span className="flex items-baseline justify-between gap-3"><span className={`min-w-0 truncate text-[13.5px] ${row.unread ? "font-bold text-ink" : "font-medium text-copy"}`}>{folder === "sent" || folder === "drafts" ? `To ${row.to.map(who).join(", ") || "nobody yet"}` : who(row.from)}</span><time dateTime={row.date} className={`shrink-0 text-[12px] ${row.unread ? "font-semibold text-ink" : "text-muted"}`}>{shortDate(row.date)}</time></span>
                        <span className={`truncate text-[13.5px] ${row.unread ? "font-semibold text-ink" : "text-copy"}`}>{row.subject || "(no subject)"}</span>
                        <span className="flex items-center gap-1.5 text-[12.5px] text-muted">{scope === "all" && mailboxes.length > 1 && <Mark service={serviceOf(row.mailboxId)} size="size-4 rounded text-[9px]" />}{row.hasAttachments && <Paperclip className="size-3.5 shrink-0" aria-label="Has attachments" />}<span className="min-w-0 truncate">{row.snippet}</span></span>
                      </button>
                      <button type="button" onClick={() => act(row, { starred: !row.starred })} aria-pressed={row.starred} aria-label={row.starred ? "Remove star" : "Add star"} className="absolute bottom-2 right-2 grid size-8 place-items-center rounded-md border-0 bg-transparent text-[#b9c0c8] transition-colors hover:bg-white hover:text-[#e8a317] max-sm:size-10"><Star className={`size-4 ${row.starred ? "fill-[#e8a317] text-[#e8a317]" : ""}`} /></button>
                    </li>); })}
                {list.hasNextPage && !unreadOnly && <li className="grid place-items-center p-3"><button type="button" className="secondary-button max-sm:min-h-11" disabled={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>{list.isFetchingNextPage ? "Loading…" : "Load more"}</button></li>}
                {list.hasNextPage && unreadOnly && <li className="p-3 text-center text-[12.5px] text-muted">Showing unread email from what has loaded. <button type="button" className="border-0 bg-transparent p-0 font-semibold text-ink underline" disabled={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>Load more</button></li>}
              </ul>
            </div>

            <div className={`flex min-h-0 min-w-0 flex-col max-lg:h-[calc(100dvh-150px)] max-lg:min-h-[480px] ${shown ? "" : "max-lg:hidden"}`}>
              {shown ? <Reader key={`${shown.mailboxId}:${shown.id}`} row={shown} folder={folder} mailbox={mailboxes.find((mailbox) => mailbox.id === shown.mailboxId) ?? mailboxes[0]!} actions={{ change: act, compose: answer, back: () => setOpen(null) }} />
                : <div className="grid flex-1 place-items-center p-8 text-center"><div className="grid justify-items-center gap-3"><span className="mail-float grid size-16 place-items-center rounded-2xl bg-canvas text-ink"><Mail className="size-7" /></span><strong className="text-[16px] font-semibold text-ink">Choose an email to read</strong><span className="max-w-[34ch] text-[13.5px] leading-5 text-muted">Or write a new one. Replies go out from your own address, exactly as if you sent them from your mail app.</span><button type="button" className="primary-button" onClick={write}><PenLine />Write an email</button></div></div>}
            </div>
          </div>
        )}

      {managing && overview.data && <Mailboxes overview={overview.data} onClose={() => setManaging(false)} onLeave={(mailbox) => { setManaging(false); setLeaving(mailbox); }} />}
      {leaving && <Modal title={`Disconnect ${leaving.address}?`} icon={Unplug} tone="danger" busy={leave.isPending} onClose={() => setLeaving(null)} footer={<><button type="button" className="secondary-button" disabled={leave.isPending} onClick={() => setLeaving(null)}>Keep it</button><button type="button" className={dangerButton} disabled={leave.isPending} onClick={() => leave.mutate(leaving)}>{leave.isPending ? "Disconnecting…" : "Disconnect"}</button></>}>
        <p className="m-0 text-[14px] leading-6 text-copy">VivaWorkbench forgets this mailbox and its sign-in. <strong className="font-semibold text-ink">Nothing in the mailbox is deleted or changed</strong>: your emails stay with {services.find((service) => service.id === leaving.provider)?.name ?? "your mail service"}, and you can connect it again any time.</p>
      </Modal>}
      {compose && overview.data && <Compose key={`${compose.mailboxId}:${compose.quote?.id ?? "new"}:${compose.quote?.mode ?? ""}`} start={compose} mailboxes={mailboxes} limits={overview.data.limits} onClose={() => setCompose(null)} onSent={() => void queryClient.invalidateQueries({ queryKey: ["mail", "list"] })} />}
    </section>
  );
}
