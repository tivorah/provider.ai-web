import type { Page } from "../../types";

/** Opens Settings at the AI credits section from anywhere (bell, dashboard, Bots page). Kept tiny so the bell does not load the whole screen. */
export function openAiCredits() {
  window.dispatchEvent(new CustomEvent("provider-navigate", { detail: "settings" satisfies Page }));
  const started = Date.now();
  const find = () => { const target = document.getElementById("ai-credits"); if (target) target.scrollIntoView({ behavior: "smooth", block: "start" }); else if (Date.now() - started < 3000) window.setTimeout(find, 120); };
  window.setTimeout(find, 80);
}
