import { useIsFetching, useIsMutating } from "@tanstack/react-query";
import { useEffect, useState } from "react";

/**
 * Thin bar across the top of the window while the person is waiting on the server: a screen loading for the first
 * time, or something they did (saving, sending). Background refreshes are left out. Many screens quietly re-check
 * the server every minute (and some every few seconds while a job runs), and counting those kept the bar running
 * when nobody was waiting for anything.
 * It waits a moment before appearing, so quick requests never flash it.
 */
export function TopProgress() {
  const loading = useIsFetching({ predicate: (query) => query.state.data === undefined });
  const busy = loading + useIsMutating() > 0;
  const [state, setState] = useState<"idle" | "running" | "done">("idle");
  useEffect(() => {
    if (busy) { const timer = window.setTimeout(() => setState("running"), 180); return () => window.clearTimeout(timer); }
    setState((current) => (current === "running" ? "done" : "idle"));
    const timer = window.setTimeout(() => setState("idle"), 420);
    return () => window.clearTimeout(timer);
  }, [busy]);
  if (state === "idle") return null;
  return <div className={`top-progress top-progress--${state}`} role="progressbar" aria-label="Loading" aria-busy={state === "running"}><span /></div>;
}
