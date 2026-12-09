import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, KeyRound, Plus } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { isMockMode } from "../../api";
import { accessCodeApi, ApiError, liveApi } from "../../liveApi";
import type { Principal } from "../../types";

const initials = (name: string) => name.split(" ").slice(0, 2).map((word) => word[0]).join("").toUpperCase();
const roleLabel = (role: string) => role.replace(/_/g, " ").replace(/^\w/, (letter) => letter.toUpperCase());

/**
 * The business card at the top of the sidebar. For someone who belongs to more than one business it is
 * also the selector: choose another business, or (owners) add one. Choosing a business reloads every
 * screen's data for that business; nothing from the previous one is kept on screen.
 */
export function WorkspaceSwitcher({ principal, collapsed }: { principal: Principal; collapsed: boolean }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [joining, setJoining] = useState(false);
  const [code, setCode] = useState("");
  const [ownEmail, setOwnEmail] = useState(false);
  const [problem, setProblem] = useState("");
  const [place, setPlace] = useState({ left: 0, top: 0, width: 280 });
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const list = useQuery({ queryKey: ["workspaces"], queryFn: liveApi.workspaces, enabled: !isMockMode, staleTime: 60_000 });
  const workspaces = list.data?.workspaces ?? [];
  const canAdd = workspaces.some((item) => item.role === "owner");
  // Always open in a real workspace: anyone can add a business they work for with an access code.
  const selectable = !isMockMode;
  const workerLimit = list.data?.workerLimit ?? 4;
  const workerCount = list.data?.workerCount ?? 0;

  // Everything on screen belongs to the business just left: drop it, then show the new one's home.
  const enter = (next: Principal, message: string) => {
    void queryClient.cancelQueries();
    queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
    queryClient.setQueryData(["me"], next);
    setOpen(false); setAdding(false); setJoining(false); setCode(""); setProblem("");
    window.location.hash = "#/dashboard";
    window.dispatchEvent(new CustomEvent("provider-notice", { detail: message }));
  };
  const fail = (cause: unknown) => setProblem(cause instanceof ApiError ? cause.message : "That did not work. Try again.");
  const change = useMutation({ mutationFn: liveApi.switchWorkspace, onSuccess: (next) => enter(next, `You are now in ${next.organisation.name}.`), onError: fail });
  const create = useMutation({ mutationFn: liveApi.createWorkspace, onSuccess: (next) => enter(next, `${next.organisation.name} is ready. You are its owner.`), onError: fail });
  const redeem = useMutation({ mutationFn: (value: string) => accessCodeApi.redeem(value), onSuccess: (next) => { void queryClient.invalidateQueries({ queryKey: ["workspaces"] }); enter(next, next.alreadyMember ? `You already had access to ${next.organisation.name}. You are now in it.` : `${next.organisation.name} added. You are now in it.`); }, onError: fail });
  const shapeCode = (value: string) => { const raw = value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10); return [raw.slice(0, 4), raw.slice(4, 8), raw.slice(8)].filter(Boolean).join("-"); };

  const toggle = () => {
    if (!selectable) return;
    const box = trigger.current?.getBoundingClientRect();
    if (box) setPlace({ left: box.left, top: box.bottom + 6, width: Math.max(box.width, 280) });
    setProblem(""); setAdding(false); setJoining(false); setOpen((current) => !current);
  };
  useEffect(() => {
    if (!open) return;
    const outside = (event: MouseEvent) => { if (!menu.current?.contains(event.target as Node) && !trigger.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener("mousedown", outside); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("mousedown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const form = new FormData(event.currentTarget); const name = form.get("name")?.toString().trim() ?? ""; const contactEmail = ownEmail ? form.get("contactEmail")?.toString().trim() : undefined; if (name.length >= 2) create.mutate({ name, ...(contactEmail ? { contactEmail } : {}) }); };

  return (
    <>
      <button ref={trigger} type="button" onClick={toggle} aria-haspopup={selectable ? "menu" : undefined} aria-expanded={selectable ? open : undefined} aria-label={selectable ? `Business: ${principal.organisation.name}. Change business` : undefined}
        className={`workspace-card grid min-h-14 w-full shrink-0 items-center gap-2.5 rounded-xl border-0 bg-white/[.045] p-2.5 text-left shadow-none transition-colors ${selectable ? "cursor-pointer hover:bg-[#f4f6f5]" : "cursor-default"} ${collapsed ? "grid-cols-1 place-items-center" : "grid-cols-[38px_1fr_auto]"}`}>
        <span className="workspace-avatar grid size-[38px] place-items-center rounded-lg bg-[#eceeed] text-[11px] font-medium tracking-[.03em] text-ink">{initials(principal.organisation.name)}</span>
        <span className={`min-w-0 ${collapsed ? "hidden" : ""}`}><strong className="block truncate text-[13px] font-semibold tracking-[-.01em]">{principal.organisation.name}</strong><small className="mt-0.5 block text-[11px] text-muted">{workspaces.length > 1 ? `${workspaces.length} businesses · switch` : "Provider workspace"}</small></span>
        {selectable && <ChevronDown className={`transition-transform duration-200 ${collapsed ? "hidden" : ""} ${open ? "rotate-180" : ""}`} size={16} />}
      </button>
      {/* Drawn at the top of the page, not inside the sidebar, so the sidebar’s edge cannot cut it off. */}
      {open && createPortal(
        <div ref={menu} role="menu" aria-label="Your businesses" className="select-pop fixed z-[80] overflow-hidden rounded-xl border border-line bg-white font-sans text-ink shadow-[0_18px_40px_-16px_rgba(20,22,26,.35)]" style={{ left: place.left, top: place.top, width: place.width }}>
          <p className="m-0 border-b border-line px-3.5 py-2.5 text-[11px] font-semibold uppercase tracking-[.06em] text-muted">Your businesses</p>
          <ul className="m-0 max-h-72 list-none overflow-y-auto p-1.5">{workspaces.map((item) => { const current = item.id === principal.organisation.id; const busy = change.isPending && change.variables === item.id; return (
            <li key={item.id}><button type="button" role="menuitemradio" aria-checked={current} disabled={change.isPending || create.isPending} onClick={() => (current ? setOpen(false) : change.mutate(item.id))} className={`flex w-full items-center gap-3 rounded-lg border-0 px-2.5 py-2 text-left transition-colors ${current ? "bg-[#f4f6f5]" : "bg-transparent hover:bg-[#f4f7f5]"}`}>
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-pine-900 text-[10.5px] font-semibold text-[#fff]">{initials(item.name)}</span>
              <span className="min-w-0 flex-1 leading-4"><strong className="block truncate text-[13.5px] font-semibold text-ink">{item.name}</strong><span className="text-[11.5px] text-muted">{item.roleName ?? roleLabel(item.role)}{item.worksShifts && item.role !== "support_worker" ? " · works shifts" : ""}</span></span>
              {busy ? <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-[#dfe4e1] border-t-brand-600" aria-hidden /> : current && <Check className="size-4 shrink-0 text-brand-600" />}
            </button></li>
          ); })}</ul>
          {problem && <p role="alert" className="m-0 border-t border-line px-3.5 py-2.5 text-[12.5px] font-medium text-danger">{problem}</p>}
          {joining ? (
            <form onSubmit={(event) => { event.preventDefault(); setProblem(""); if (code.replace(/-/g, "").length < 10) { setProblem("Access codes have 10 letters and numbers."); return; } redeem.mutate(code); }} className="grid gap-2 border-t border-line p-3">
              <label className="grid gap-1.5 text-[12px] font-semibold text-ink">Access code from the business<input value={code} onChange={(event) => setCode(shapeCode(event.target.value))} autoFocus placeholder="XXXX-XXXX-XX" autoComplete="one-time-code" spellCheck={false} aria-label="Access code" className="workspace-field text-center font-mono text-[16px]! tracking-[.1em] uppercase" /></label>
              <p className="m-0 text-[11.5px] leading-4 text-muted">The business is added to your sign-in, {principal.email}, and you switch to it. You can work shifts for up to {workerLimit} businesses with one sign-in{workerCount ? ` (you have ${workerCount})` : ""}. Codes that give you a manager or owner role don’t count.</p>
              <div className="flex justify-end gap-2"><button type="button" className="secondary-button min-h-9!" onClick={() => { setJoining(false); setProblem(""); }}>Cancel</button><button className="primary-button min-h-9!" disabled={redeem.isPending}>{redeem.isPending ? "Adding…" : "Add business"}</button></div>
            </form>
          ) : !adding && (
            <button type="button" role="menuitem" onClick={() => { setProblem(""); setCode(""); setJoining(true); }} className="flex w-full items-center gap-3 border-0 border-t border-line bg-transparent px-4 py-3 text-left text-[13.5px] font-medium text-ink transition-colors hover:bg-[#f4f6f5]"><span className="grid size-8 place-items-center rounded-lg border border-dashed border-[#cfd6d2]"><KeyRound className="size-4" /></span><span className="min-w-0 leading-4">Add a business with an access code<small className="block text-[11.5px] font-normal text-muted">From a business you work for or help run</small></span></button>
          )}
          {canAdd && !joining && (adding ? (
            <form onSubmit={submit} className="grid gap-2 border-t border-line p-3">
              <label className="grid gap-1.5 text-[12px] font-semibold text-ink">Business name<input name="name" required minLength={2} maxLength={120} autoFocus placeholder="e.g. Harbour Care South" className="workspace-field" /></label>
              <fieldset className="m-0 grid gap-1.5 border-0 p-0">
                <legend className="mb-1 p-0 text-[12px] font-semibold text-ink">Email for this business</legend>
                <div role="radiogroup" aria-label="Email for this business" className="grid gap-1.5">{([[false, "Use my email", principal.email], [true, "Use a different email", "This business gets its own contact email"]] as const).map(([value, label, detail]) => { const on = ownEmail === value; return (
                  <button key={label} type="button" role="radio" aria-checked={on} onClick={() => setOwnEmail(value)} className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 text-left text-[12.5px] transition-colors ${on ? "border-[#cfd6d2] bg-[#f4f6f5]" : "border-line bg-white hover:border-[#c3ccc7]"}`}><span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border ${on ? "border-brand-600" : "border-[#c9d1cd]"}`}>{on && <span className="size-2 rounded-full bg-brand-600" />}</span><span className="min-w-0 leading-4"><strong className="block font-semibold text-ink">{label}</strong><span className="block truncate text-[11.5px] text-muted">{detail}</span></span></button>
                ); })}</div>
                {ownEmail && <input name="contactEmail" type="email" required maxLength={254} autoComplete="off" placeholder="accounts@yourbusiness.com.au" aria-label="Email for this business" className="workspace-field" />}
              </fieldset>
              <p className="m-0 text-[11.5px] leading-4 text-muted">It starts empty, with you as its owner, and is linked to your other businesses through your sign-in. You still sign in once, with {principal.email}.</p>
              <div className="flex justify-end gap-2"><button type="button" className="secondary-button min-h-9!" onClick={() => setAdding(false)}>Cancel</button><button className="primary-button min-h-9!" disabled={create.isPending}>{create.isPending ? "Creating…" : "Create business"}</button></div>
            </form>
          ) : (
            <button type="button" role="menuitem" onClick={() => { setProblem(""); setOwnEmail(false); setAdding(true); }} className="flex w-full items-center gap-3 border-0 border-t border-line bg-transparent px-4 py-3 text-left text-[13.5px] font-medium text-ink transition-colors hover:bg-[#f4f6f5]"><span className="grid size-8 place-items-center rounded-lg border border-dashed border-[#cfd6d2]"><Plus className="size-4" /></span>Add another business</button>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
