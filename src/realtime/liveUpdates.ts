import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { apiBaseUrl } from "../liveApi";

/**
 * Live updates from the server (GET /v1/events, server-sent events).
 *
 * The server says which tables of this business changed (never their contents), whoever changed them: a colleague,
 * a bot, a new Facebook lead, the phone app. The screens that show those tables are marked out of date, so the ones
 * on screen re-read straight away and the rest re-read when next opened.
 *
 * While the stream is connected, screens that used to ask the server every minute only check every few minutes as a
 * safety net (`poll`). If it drops, they go back to every minute until it reconnects.
 */

/** Which screens (query key roots) show each table. */
const screensFor: Record<string, string[]> = {
  leads: ["leads"], lead_messages: ["leads"], lead_sources: ["leads"], lead_stage_changes: ["leads"], lead_settings: ["leads"], lead_ad_spend: ["leads"], meta_connections: ["leads"],
  incidents: ["incidents", "shift-incidents"], incident_updates: ["incidents", "shift-incidents"],
  shifts: ["shifts", "dashboard", "availability-warnings", "shift-brief", "my-pay"], shift_claims: ["shifts", "claims", "my-pay"],
  shift_offers: ["shift-offers", "shifts"], shift_notes: ["shift-notes", "shifts"],
  bots: ["bots", "bots-presence"], bot_runs: ["bots", "bots-presence"], bot_actions: ["bots", "bots-presence"],
  ai_usage_events: ["ai-usage", "ai-usage-summary", "ai-usage-bots"], ai_usage_settings: ["ai-usage", "ai-usage-summary", "ai-usage-bots"], ai_credit_purchases: ["ai-usage", "ai-usage-summary"],
  homes: ["homes"], home_rooms: ["homes"], home_residencies: ["homes", "participant-record"], home_notes: ["homes"], home_documents: ["homes"],
  participants: ["participants", "participant-record"], participant_plans: ["participant-record", "participants", "budgets"], plan_budget_lines: ["budgets"], controlled_documents: ["documents"], controlled_document_versions: ["documents"], document_acknowledgements: ["documents"], participant_notes: ["participant-record"], participant_documents: ["participant-record"],
  worker_availability: ["availability", "availability-warnings"], worker_availability_set: ["availability", "availability-warnings"], worker_leave: ["availability", "availability-warnings"],
  candidates: ["candidates", "job-analysis"], candidate_assessments: ["candidates", "job-analysis"],
  tasks: ["dashboard", "notifications"], appointments: ["dashboard", "notifications"],
};
/** Everything a missed message could have touched, re-read after the stream was down. */
const everyScreen = [...new Set(Object.values(screensFor).flat()), "notifications"];

/** Notifications are worked out from almost everything, so they refresh on any change, at most this often. */
const NOTIFICATIONS_EVERY_MS = 5_000;
/** How often screens check on their own while the stream is connected. */
const SAFETY_NET_MS = 5 * 60_000;

let connected = false;

/**
 * For `refetchInterval`: every `ms` while live updates are down, every few minutes while they are up.
 * Read each time React Query schedules the next check, so it follows the connection without re-rendering.
 */
export const poll = (ms: number) => () => (connected ? Math.max(ms, SAFETY_NET_MS) : ms);

function refresh(client: QueryClient, roots: Iterable<string>) {
  for (const root of new Set(roots)) void client.invalidateQueries({ queryKey: [root] });
}

/** Keeps one live-update stream open for the signed-in business; reconnects when it changes or the stream drops. */
export function useLiveUpdates(organisationId: string | undefined) {
  const client = useQueryClient();
  useEffect(() => {
    if (!organisationId || typeof EventSource === "undefined") return;
    let source: EventSource | undefined;
    let retry: number | undefined;
    let attempts = 0;
    let wasLive = false;
    let planned = false;
    let notificationsTimer: number | undefined;
    let stopped = false;

    const refreshNotifications = () => {
      if (notificationsTimer !== undefined) return;
      notificationsTimer = window.setTimeout(() => { notificationsTimer = undefined; refresh(client, ["notifications"]); }, NOTIFICATIONS_EVERY_MS);
    };

    const open = () => {
      if (stopped) return;
      source = new EventSource(`${apiBaseUrl}/v1/events`, { withCredentials: true });
      source.addEventListener("ready", (event) => {
        attempts = 0;
        // `live` is false while the server cannot hear the database yet: keep checking every minute until it can.
        try { connected = JSON.parse((event as MessageEvent<string>).data).live === true; } catch { connected = false; }
        // After the stream dropped, anything that changed meanwhile was missed: re-read it all once. Not after the
        // server's planned goodbye (every ten minutes, so the session is checked again), which comes straight back.
        if (wasLive && !planned) refresh(client, everyScreen);
        wasLive = true;
        planned = false;
      });
      source.addEventListener("bye", () => { planned = true; });
      source.addEventListener("change", (event) => {
        let message: { tables?: unknown; resync?: unknown };
        try { message = JSON.parse((event as MessageEvent<string>).data); } catch { return; }
        if (message.resync === true) { refresh(client, everyScreen); return; }
        const tables = Array.isArray(message.tables) ? message.tables.filter((table): table is string => typeof table === "string") : [];
        refresh(client, tables.flatMap((table) => screensFor[table] ?? []));
        if (tables.length) refreshNotifications();
      });
      source.onerror = () => {
        connected = false;
        // The browser retries by itself after a dropped stream. If the server refused it (signed out, server down),
        // the browser gives up, so try again with a growing pause: 3s, 6s, 12s… up to a minute.
        if (source?.readyState === EventSource.CLOSED) {
          source.close();
          attempts += 1;
          retry = window.setTimeout(open, Math.min(60_000, 3_000 * 2 ** (attempts - 1)));
        }
      };
    };

    open();
    return () => {
      stopped = true;
      connected = false;
      source?.close();
      window.clearTimeout(retry);
      window.clearTimeout(notificationsTimer);
    };
  }, [client, organisationId]);
}
