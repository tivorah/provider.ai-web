import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpen, ExternalLink, X } from "lucide-react";
import { useEffect, useState } from "react";
import { isMockMode } from "../../api";
import { botsApi, type BotPresence } from "../../liveApi";
import { BotFace } from "./BotFace";
import { poll } from "../../realtime/liveUpdates";

/** The bots that are switched on, and the latest news read-up. One request shared by the menu, Home and the read-up. */
export function useBotPresence() {
  return useQuery({ queryKey: ["bots-presence"], queryFn: botsApi.presence, enabled: !isMockMode, staleTime: 30_000, refetchInterval: poll(60_000), retry: false });
}
const openBots = () => window.dispatchEvent(new CustomEvent("provider-navigate", { detail: "bots" }));
const openReadUp = () => window.dispatchEvent(new CustomEvent("provider-readup"));
const relative = new Intl.RelativeTimeFormat("en-AU", { numeric: "auto" });
function ago(iso: string) { const minutes = Math.round((new Date(iso).getTime() - Date.now()) / 60_000); return Math.abs(minutes) < 1 ? "just now" : Math.abs(minutes) < 60 ? relative.format(minutes, "minute") : Math.abs(minutes) < 1440 ? relative.format(Math.round(minutes / 60), "hour") : relative.format(Math.round(minutes / 1440), "day"); }
const atHome = () => ["", "dashboard"].includes(window.location.hash.replace(/^#\/?/, "").split("?")[0] ?? "");
const SEEN = "provider-ai-readup-seen";
const seen = () => { try { return localStorage.getItem(SEEN) ?? ""; } catch { return ""; } };
const markSeen = (runId: string) => { try { localStorage.setItem(SEEN, runId); } catch { /* storage unavailable: it will simply be offered again */ } };

/** At the top of the side menu: the faces of the bots that are working right now. */
export function SidebarBots({ collapsed }: { collapsed: boolean }) {
  const presence = useBotPresence();
  const bots = presence.data?.bots ?? [];
  if (!bots.length) return null;
  const manager = Boolean(presence.data?.manager);
  const needs = bots.reduce((sum, bot) => sum + (bot.needsYou ?? 0), 0);
  const label = `${bots.length} ${bots.length === 1 ? "bot is" : "bots are"} working${needs ? `, ${needs} ${needs === 1 ? "thing needs" : "things need"} you` : ""}`;
  const faces = <span className="flex shrink-0 items-end -space-x-1.5">{bots.slice(0, collapsed ? 1 : 5).map((bot, index) => <span key={bot.id} title={`${bot.name} · ${bot.role}`} className="pop-in inline-grid"><BotFace persona={bot.persona} size={collapsed ? 30 : 26} delay={index * 0.5} /></span>)}</span>;
  const body = <>{faces}{!collapsed && <span className="min-w-0 flex-1 text-left"><strong className="block truncate text-[12.5px] font-semibold text-ink">{bots.length} {bots.length === 1 ? "bot" : "bots"} working</strong><span className={`block truncate text-[11.5px] ${needs ? "font-semibold text-ink" : "text-muted"}`}>{needs ? `${needs} ${needs === 1 ? "thing needs" : "things need"} you` : bots.map((bot) => bot.name).join(", ")}</span></span>}</>;
  const frame = `sidebar-bots mt-3 flex w-full items-center gap-2.5 rounded-[12px] border border-line bg-white px-2.5 py-2 ${collapsed ? "justify-center px-1!" : ""}`;
  return manager ? <button type="button" onClick={openBots} aria-label={`${label}. Open Bots`} className={`${frame} transition-colors hover:border-[#dfe4e1]`}>{body}</button> : <div role="status" aria-label={label} className={frame}>{body}</div>;
}

function CrewMember({ bot, order, manager }: { bot: BotPresence; order: number; manager: boolean }) {
  const needs = bot.needsYou ?? 0;
  const line = bot.lastSummary ?? (bot.nextRunAt ? `Next run ${ago(bot.nextRunAt)}` : bot.role);
  const inner = <>
    <BotFace persona={bot.persona} mood={needs ? "worried" : "idle"} size={46} delay={order * 0.4} />
    <span className="min-w-0 flex-1"><span className="flex min-w-0 items-baseline gap-2"><strong className="max-w-[60%] shrink-0 truncate text-[14px] font-semibold text-ink">{bot.name}</strong><span className="min-w-0 truncate text-[11.5px] font-semibold uppercase tracking-[.05em] text-ink" title={bot.role}>{bot.role}</span></span>
      <span className="line-clamp-2 text-[12.5px] leading-[1.45] text-muted">{line}</span>
      <span className="mt-0.5 block text-[11.5px] font-semibold">{needs ? <span className="text-[#b86e00]">{needs} {needs === 1 ? "thing needs" : "things need"} you</span> : bot.lastRunAt ? <span className="font-normal text-muted">{ago(bot.lastRunAt)}</span> : <span className="text-[#16815e]">On</span>}</span></span>
  </>;
  const frame = "flex min-w-[230px] flex-1 items-start gap-3 rounded-2xl border border-line bg-white p-3.5 text-left";
  if (bot.kind === "news_watch") return <button type="button" onClick={openReadUp} className={`${frame} transition-colors hover:border-[#dfe4e1]`}>{inner}</button>;
  return manager ? <button type="button" onClick={openBots} className={`${frame} transition-colors hover:border-[#dfe4e1]`}>{inner}</button> : <div className={frame}>{inner}</div>;
}

/** On Home: who is working for you right now, and what each one last did. Shown only while at least one bot is on. */
export function BotsAtWork() {
  const presence = useBotPresence();
  const bots = presence.data?.bots ?? [];
  if (!bots.length) return null;
  const manager = Boolean(presence.data?.manager);
  return (
    <section aria-label="Bots at work" className="rounded-[20px] border border-line bg-canvas p-3.5">
      <header className="mb-2.5 flex items-center justify-between gap-3 px-1"><h2 className="m-0 text-[14px]! font-semibold! text-ink">{bots.length} {bots.length === 1 ? "bot is" : "bots are"} working for you</h2>{manager && <button type="button" onClick={openBots} className="inline-flex items-center gap-1 border-0 bg-transparent p-0 text-[12.5px] font-semibold text-ink">Manage bots<ArrowRight className="size-3.5" /></button>}</header>
      <div className="stagger flex flex-wrap gap-2.5">{bots.map((bot, index) => <CrewMember key={bot.id} bot={bot} order={index} manager={manager} />)}</div>
    </section>
  );
}

/**
 * The news bot's read-up. A small card rises from the bottom of the screen when there is a new one; opening it
 * shows the items with a link to each source. "Later" puts it away until the next read-up.
 */
export function ReadUpSheet() {
  const presence = useBotPresence();
  const briefing = presence.data?.briefing ?? null;
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(seen);
  useEffect(() => { const show = () => setOpen(true); window.addEventListener("provider-readup", show); return () => window.removeEventListener("provider-readup", show); }, []);
  // The small card only rises on Home, so it never sits over the bottom of a working screen (a list's "Load more", a form's Save).
  const [onHome, setOnHome] = useState(atHome);
  useEffect(() => { const moved = () => setOnHome(atHome()); window.addEventListener("hashchange", moved); window.addEventListener("popstate", moved); const timer = window.setInterval(moved, 1500); return () => { window.removeEventListener("hashchange", moved); window.removeEventListener("popstate", moved); window.clearInterval(timer); }; }, []);
  useEffect(() => { if (!open) return; const close = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); }; window.addEventListener("keydown", close); return () => window.removeEventListener("keydown", close); }, [open]);
  if (!briefing?.items.length) return null;
  const put = () => { markSeen(briefing.runId); setDismissed(briefing.runId); setOpen(false); };
  const date = new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "long" }).format(new Date(briefing.at));
  if (!open) {
    if (dismissed === briefing.runId || !onHome) return null;
    return (
      <div className="readup-sheet fixed inset-x-0 bottom-0 z-[90] flex justify-center px-3 pb-3 pointer-events-none">
        <div role="status" className="pointer-events-auto flex w-full max-w-[560px] items-center gap-3 rounded-2xl border border-line bg-white p-3 shadow-[0_18px_50px_rgba(20,24,32,.22)]">
          <BotFace persona={briefing.persona} mood="happy" size={44} follow={false} />
          <div className="min-w-0 flex-1"><strong className="block truncate text-[14px] font-semibold text-ink">{briefing.botName} has {briefing.items.length} {briefing.items.length === 1 ? "update" : "updates"} for you</strong><span className="block truncate text-[12.5px] text-muted">What changed for disability providers · {date}</span></div>
          <button type="button" className="primary-button min-h-9!" onClick={() => setOpen(true)}><BookOpen className="size-3.5" />Read</button>
          <button type="button" className="secondary-button min-h-9!" onClick={put}>Later</button>
        </div>
      </div>
    );
  }
  return (
    <div className="fixed inset-0 z-[115] flex items-end justify-center app-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-label={`${briefing.botName}'s read-up`} className="readup-sheet flex max-h-[86dvh] w-full max-w-[760px] flex-col rounded-t-[26px] bg-white shadow-2xl">
        <header className="flex items-center gap-4 border-b border-line px-6 py-5">
          <BotFace persona={briefing.persona} mood="happy" size={56} />
          <div className="min-w-0 flex-1"><p className="m-0 text-[12px] font-semibold uppercase tracking-[.06em] text-ink">Read-up · {date}</p><h2 className="m-0 text-[21px]! font-semibold! tracking-[-.02em]">What changed for providers like you</h2></div>
          <button className="icon-button" aria-label="Close" onClick={() => setOpen(false)}><X className="size-4" /></button>
        </header>
        <ol className="stagger m-0 grid list-none gap-3 overflow-y-auto p-6">
          {briefing.items.map((item, index) => (
            <li key={item.url} className="grid grid-cols-[auto_1fr] gap-3.5 rounded-2xl border border-line p-4">
              <span className="grid size-7 place-items-center rounded-full bg-brand-600 text-[12.5px] font-semibold text-[#fff]">{index + 1}</span>
              <div className="min-w-0"><h3 className="m-0 text-[15.5px]! font-semibold! leading-snug text-ink">{item.title}</h3><p className="m-0 mt-1.5 text-[14px] leading-6 text-copy">{item.summary}</p>
                <a href={item.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink">Read it on {item.source || "the source"}<ExternalLink className="size-3.5" /></a></div>
            </li>
          ))}
        </ol>
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-6 py-4"><span className="max-w-[46ch] text-[12.5px] leading-5 text-muted">Written by {briefing.botName} from the pages linked above. Always check the source before acting on it.</span><button className="primary-button" onClick={put}>Got it</button></footer>
      </section>
    </div>
  );
}
