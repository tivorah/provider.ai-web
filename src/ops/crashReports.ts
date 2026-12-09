/**
 * Crash reports: when the web app breaks for someone, the API hears about it (POST /v1/client-errors) and it reaches
 * the same alert email as server errors. Only the error's message, a few stack lines, the screen name and the app
 * version are sent; the API scrubs them again. At most 10 reports per page load, each kind once.
 */
import { apiBaseUrl } from "../liveApi";

const sent = new Set<string>();
const MAX_PER_LOAD = 10;
/** Browser noise that is not a fault in the app. */
const IGNORED = [/ResizeObserver loop/i, /^Script error\.?$/i, /Non-Error promise rejection captured/i];

export function reportCrash(error: unknown, where?: string) {
  if (import.meta.env.DEV) return;
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error ?? "Unknown error");
  if (!message.trim() || IGNORED.some((pattern) => pattern.test(message)) || sent.has(message) || sent.size >= MAX_PER_LOAD) return;
  sent.add(message);
  const page = where ?? (window.location.hash.replace(/^#\/?/, "").split("?")[0] || "home");
  const stack = error instanceof Error ? error.stack?.split("\n").slice(0, 8).join("\n") : undefined;
  void fetch(`${apiBaseUrl}/v1/client-errors`, {
    method: "POST", keepalive: true, credentials: "omit", headers: { "content-type": "application/json" },
    body: JSON.stringify({ source: "web", message: message.slice(0, 1000), stack: stack?.slice(0, 4000), page: page.slice(0, 200), version: import.meta.env.VITE_APP_VERSION || undefined }),
  }).catch(() => undefined);
}

/** Uncaught errors and promise rejections anywhere on the page. */
export function watchForCrashes() {
  window.addEventListener("error", (event) => reportCrash(event.error ?? event.message));
  window.addEventListener("unhandledrejection", (event) => reportCrash(event.reason));
}
