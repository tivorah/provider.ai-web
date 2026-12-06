import { Check, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

const KEY = "provider-ai-theme";
type Theme = "light" | "dark";
function stored(): Theme { try { return localStorage.getItem(KEY) === "dark" ? "dark" : "light"; } catch { return "light"; } }

/** The colours a person can choose for the workspace. Orange is VivaWorkbench's own and the default. */
export const accents = [{ id: "charcoal", label: "Charcoal", hex: "#2d3441" }, { id: "orange", label: "Orange", hex: "#e2560b" }, { id: "teal", label: "Teal", hex: "#0f766e" }, { id: "blue", label: "Blue", hex: "#2563eb" }, { id: "green", label: "Green", hex: "#15803d" }, { id: "violet", label: "Violet", hex: "#7c3aed" }, { id: "rose", label: "Rose", hex: "#e11d48" }, { id: "gold", label: "Gold", hex: "#b45309" }, { id: "slate", label: "Graphite", hex: "#3a4251" }] as const;
export type Accent = (typeof accents)[number]["id"];
const ACCENT_KEY = "provider-ai-accent";
export function preferredAccent(): Accent { try { const saved = localStorage.getItem(ACCENT_KEY); return accents.some((item) => item.id === saved) ? (saved as Accent) : "charcoal"; } catch { return "charcoal"; } }

/** The saved preference. The theme itself is applied by the app shell, and only inside the signed-in workspace. */
export const preferredTheme = stored;
export const applyTheme = (active: boolean) => {
  const root = document.documentElement;
  root.dataset.theme = active && stored() === "dark" ? "dark" : "light";
  // The public pages keep VivaWorkbench's orange; a person's colour applies once they are in their workspace.
  const accent = active ? preferredAccent() : "charcoal";
  if (accent === "charcoal") delete root.dataset.accent; else root.dataset.accent = accent;
};

/** Choose the workspace colour. It changes at once and is remembered on this device. */
export function AccentPicker() {
  const [accent, setAccent] = useState<Accent>(preferredAccent);
  useEffect(() => {
    const sync = () => setAccent(preferredAccent());
    window.addEventListener("storage", sync); window.addEventListener("provider-theme", sync);
    return () => { window.removeEventListener("storage", sync); window.removeEventListener("provider-theme", sync); };
  }, []);
  const choose = (next: Accent) => { try { localStorage.setItem(ACCENT_KEY, next); } catch { /* not remembered, but still applied for this visit */ } setAccent(next); window.dispatchEvent(new Event("provider-theme")); };
  return (
    <div role="radiogroup" aria-label="Colour" className="flex flex-wrap gap-2">
      {accents.map((item) => { const active = accent === item.id; return (
        <button key={item.id} type="button" role="radio" aria-checked={active} onClick={() => choose(item.id)} className={`inline-flex min-h-11 items-center gap-2.5 rounded-xl border bg-white py-1.5 pl-1.5 pr-3.5 text-[13px] font-medium text-ink transition-[border-color,scale] duration-150 hover:scale-[1.03] ${active ? "border-brand-600" : "border-line"}`}>
          <span className="keep-colours grid size-8 place-items-center rounded-lg" style={{ background: item.hex }}>{active && <Check className="size-4 text-[#fff]" />}</span>{item.label}
        </button>
      ); })}
    </div>
  );
}

/** Top-bar button that switches the workspace between light and dark and remembers the choice on this device. */
export function ThemeToggle({ className = "icon-button" }: { className?: string }) {
  const [theme, setTheme] = useState<Theme>(stored);
  // Keep several toggles (and other tabs) in step.
  useEffect(() => {
    const sync = () => setTheme(stored());
    window.addEventListener("storage", sync);
    window.addEventListener("provider-theme", sync);
    return () => { window.removeEventListener("storage", sync); window.removeEventListener("provider-theme", sync); };
  }, []);
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button type="button" className={className} aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`} aria-pressed={theme === "dark"}
      onClick={() => { try { localStorage.setItem(KEY, next); } catch { /* ignore */ } setTheme(next); window.dispatchEvent(new Event("provider-theme")); }}>
      {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
