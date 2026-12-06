import { Crown, Lock, ShieldCheck, Sparkles, type LucideIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { ApiError } from "../../../liveApi";
import type { AccessCatalogue, AccessMember, CustomRole, PermissionMap, PendingInvitation, Role } from "../../../types";
import type { SelectOption } from "../../../components/Select";

export const ACCESS_KEYS = {
  catalogue: ["access", "catalogue"] as const,
  members: ["access", "members"] as const,
  roles: ["access", "roles"] as const,
  invitations: ["access", "invitations"] as const,
};

export const notify = (message: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: message }));

const shortDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric" });
const dayTime = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
export const formatShortDate = (value?: string) => (value ? shortDate.format(new Date(value)) : "—");
export const formatDayTime = (value?: string) => (value ? dayTime.format(new Date(value)) : "—");
export const memberName = (member: Pick<AccessMember, "firstName" | "lastName" | "email">) => `${member.firstName} ${member.lastName}`.trim() || member.email;
export const initialsOf = (name: string) => name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

/** Relative time to a moment: "in 3 days", "2 hours ago". */
export function relative(value: string, now = Date.now()) {
  const diff = new Date(value).getTime() - now;
  const abs = Math.abs(diff);
  const format = new Intl.RelativeTimeFormat("en-AU", { numeric: "auto" });
  if (abs < 3_600_000) return format.format(Math.round(diff / 60_000), "minute");
  if (abs < 86_400_000) return format.format(Math.round(diff / 3_600_000), "hour");
  return format.format(Math.round(diff / 86_400_000), "day");
}

/* ── Role names and choices ───────────────────────────────────────────────── */
export function builtInName(catalogue: AccessCatalogue | undefined, role: Role) {
  return catalogue?.builtInRoles.find((item) => item.role === role)?.name ?? role.replaceAll("_", " ").replace(/^\w/, (letter) => letter.toUpperCase());
}

/** Select values: `role:<builtin>` or `custom:<id>`. */
export type RoleChoice = `role:${Role}` | `custom:${string}`;
export const choiceOf = (holder: { role: Role; customRole?: { id: string } }): RoleChoice => (holder.customRole ? `custom:${holder.customRole.id}` : `role:${holder.role}`);
export const choiceInput = (choice: string): { role: Role } | { customRoleId: string } => (choice.startsWith("custom:") ? { customRoleId: choice.slice(7) } : { role: choice.slice(5) as Role });

export function roleOptions(catalogue: AccessCatalogue | undefined, roles: CustomRole[] | undefined, { includeOwner = true } = {}): SelectOption[] {
  const builtIn = (catalogue?.builtInRoles ?? []).filter((item) => includeOwner || item.role !== "owner").map((item) => ({ value: `role:${item.role}`, label: item.name, detail: item.description, group: "Built-in roles" }));
  const custom = (roles ?? []).map((role) => ({ value: `custom:${role.id}`, label: role.name, detail: `Custom · based on ${builtInName(catalogue, role.baseRole)}`, group: "Custom roles" }));
  return [...builtIn, ...custom];
}

/* ── Badges ───────────────────────────────────────────────────────────────── */
const roleTone: Partial<Record<Role, string>> = {
  owner: "bg-brand-600 text-white",
  administrator: "bg-[#eceeed] text-ink",
  support_worker: "bg-[#e3f0fb] text-[#1a6fb0]",
  auditor: "bg-[#ebf0ed] text-copy",
};
export function RoleBadge({ holder, catalogue }: { holder: Pick<AccessMember | PendingInvitation, "role" | "customRole">; catalogue?: AccessCatalogue }) {
  if (holder.customRole) {
    return <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#dfe4e1] bg-[#f4f6f5] px-2.5 py-1 text-[11.5px] font-semibold text-ink" title={`Custom role based on ${builtInName(catalogue, holder.role)}`}><Sparkles className="size-3 shrink-0" /><span className="truncate">{holder.customRole.name}</span></span>;
  }
  const Icon = holder.role === "owner" ? Crown : holder.role === "administrator" ? ShieldCheck : null;
  return <span className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${roleTone[holder.role] ?? "bg-[#f1eafa] text-[#7a4bb5]"}`}>{Icon && <Icon className="size-3 shrink-0" />}<span className="truncate">{builtInName(catalogue, holder.role)}</span></span>;
}

export function StatusBadge({ status }: { status: AccessMember["status"] }) {
  return status === "active"
    ? <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e3f5ec] px-2.5 py-1 text-[11.5px] font-semibold text-[#16815e]"><i className="size-1.5 rounded-full bg-[#16815e]" />Active</span>
    : <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fbe6ea] px-2.5 py-1 text-[11.5px] font-semibold text-[#c44d63]"><Lock className="size-3" />Suspended</span>;
}

/** Each resource the map grants, with the action labels: "Participants · View, Manage". */
export function permissionLines(catalogue: AccessCatalogue | undefined, permissions: PermissionMap) {
  return (catalogue?.resources ?? []).flatMap((resource) => {
    const granted = permissions[resource.key] ?? [];
    if (!granted.length) return [];
    return [{ key: resource.key, label: resource.label, actions: resource.actions.filter((action) => granted.includes(action.key)).map((action) => action.label) }];
  });
}
export const permissionCount = (permissions: PermissionMap) => Object.values(permissions).reduce((sum, actions) => sum + (actions?.length ?? 0), 0);

export function PermissionChips({ catalogue, permissions, limit }: { catalogue?: AccessCatalogue; permissions: PermissionMap; limit?: number }) {
  const lines = permissionLines(catalogue, permissions);
  const shown = limit ? lines.slice(0, limit) : lines;
  if (!lines.length) return <p className="m-0 text-[12.5px] text-muted">No permissions granted.</p>;
  return <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
    {shown.map((line) => <li key={line.key} className="rounded-lg border border-line bg-[#fbfcfb] px-2 py-1 text-[11.5px] leading-4 text-copy"><strong className="font-semibold text-ink">{line.label}</strong> · {line.actions.join(", ")}</li>)}
    {limit && lines.length > limit && <li className="rounded-lg bg-[#f4f6f5] px-2 py-1 text-[11.5px] font-semibold text-ink">+{lines.length - limit} more</li>}
  </ul>;
}

/* ── Errors in plain words ────────────────────────────────────────────────── */
export interface AccessProblem { title: string; message: string; fields: Record<string, string> }
export function accessProblem(error: unknown, fallback = "That change could not be saved. Please try again."): AccessProblem {
  if (!(error instanceof ApiError)) return { title: "Something went wrong", message: fallback, fields: {} };
  const fields = Object.fromEntries(Object.entries(error.fields ?? {}).filter(([, messages]) => messages?.length).map(([field, messages]) => [field, messages.join(" ")]));
  switch (error.code) {
    case "SELF_CHANGE": return { title: "You can’t change your own access", message: "Your own role and status, and the role you hold, can only be changed by another owner or administrator.", fields };
    case "OWNER_REQUIRED": return { title: "Owner only", message: "Only a workspace owner can make this change (for example, granting or removing the Owner role).", fields };
    case "ADMIN_REQUIRED": return { title: "Administrator only", message: "Only an owner or administrator can make this change.", fields };
    case "PERMISSION_ESCALATION": return { title: "You can’t grant access you don’t have", message: error.message, fields };
    case "LAST_OWNER": return { title: "The workspace needs an owner", message: "This is the last active owner. Make someone else an owner first.", fields };
    case "ROLE_NAME_TAKEN": return { title: "That name is taken", message: "Another role already uses this name. Choose a different one.", fields: { ...fields, name: fields.name ?? "Another role already uses this name." } };
    case "ROLE_IN_USE": return { title: "This role is still in use", message: "Members or pending invitations still use this role. Change those members’ role on the Members tab and revoke its invitations, then delete it.", fields };
    case "EMAIL_EXISTS": return { title: "Already a member", message: "Someone with this email already has an account. Change their role from the Members tab instead.", fields: { ...fields, email: fields.email ?? "Already has an account." } };
    case "INVITATION_PENDING": return { title: "Invitation already pending", message: "This email already has a pending invitation. Revoke it from the Invitations tab to send a new one.", fields };
    case "VALIDATION_FAILED": return { title: "Check the form", message: Object.keys(fields).length ? "Some fields need attention." : error.message, fields };
    case "FORBIDDEN": return { title: "Not allowed", message: "Your role can view team access but not change it.", fields };
    case "NOT_FOUND": return { title: "No longer available", message: "This record changed or was removed. The list has been refreshed.", fields };
    default:
      if (error.status === 429) return { title: "Slow down", message: "That was a lot at once. Wait a moment and try again.", fields };
      return { title: "Something went wrong", message: error.message || fallback, fields };
  }
}

export function ProblemBanner({ problem, onDismiss }: { problem: AccessProblem | null; onDismiss?: () => void }) {
  if (!problem) return null;
  return <div role="alert" className="mb-4 flex items-start gap-3 rounded-xl border border-danger/25 bg-[#fdf2f4] px-4 py-3 text-[13px] text-danger">
    <span className="min-w-0 flex-1"><strong className="block font-semibold">{problem.title}</strong><span className="block leading-5 text-[#9b3a4e]">{problem.message}</span></span>
    {onDismiss && <button type="button" className="min-h-9 rounded-lg px-2 font-semibold text-danger hover:bg-danger/10" onClick={onDismiss}>Dismiss</button>}
  </div>;
}

/** Escape closes and focus moves into the dialog when it opens, then back to where it was on close. */
export function useDialog(onClose: () => void, busy = false) {
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const first = ref.current?.querySelector<HTMLElement>("[autofocus], input:not([type=hidden]), textarea, button:not([aria-label='Close'])");
    (first ?? ref.current)?.focus();
    return () => previous?.focus?.();
  }, []);
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === "Escape" && !busy && !event.defaultPrevented) onClose(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [busy, onClose]);
  return ref;
}

export function Tag({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "brand" | "warning" }) {
  const style = tone === "brand" ? "bg-[#f4f6f5] text-ink" : tone === "warning" ? "bg-[#fbf3d9] text-[#8a6a12]" : "bg-[#f1f5f3] text-muted";
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${style}`}>{children}</span>;
}

/** Centred dialog: icon and title, body, footer actions. Escape and the backdrop close it (unless busy). */
export function Modal({ title, description, icon: Icon, tone = "brand", busy = false, onClose, children, footer, width = "max-w-[560px]", onSubmit }: {
  title: string; description?: ReactNode; icon: LucideIcon; tone?: "brand" | "danger";
  busy?: boolean; onClose: () => void; children?: ReactNode; footer?: ReactNode; width?: string; onSubmit?: (event: React.FormEvent<HTMLFormElement>) => void;
}) {
  const ref = useDialog(onClose, busy);
  const body = <>
    <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
      <div className="flex min-w-0 items-center gap-3">
        <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tone === "danger" ? "bg-[#fbe6ea] text-[#c44d63]" : "bg-[#f4f6f5] text-ink"}`}><Icon size={18} /></span>
        <div className="min-w-0"><h2 className="m-0 text-[18px]! font-semibold!">{title}</h2>{description && <p className="m-0 mt-0.5 text-[12.5px] leading-5 text-muted">{description}</p>}</div>
      </div>
      <button type="button" className="icon-button shrink-0 max-sm:size-11!" aria-label="Close" onClick={onClose} disabled={busy}><span aria-hidden className="text-[15px] leading-none">✕</span></button>
    </header>
    {children && <div className="grid gap-4 px-6 py-5">{children}</div>}
    {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-line bg-[#fbfcfb] px-6 py-4">{footer}</footer>}
  </>;
  // The width is set directly, with the same priority as the stylesheet (which marks everything important): a class
  // built from a variable is only generated when that exact text appears somewhere in the code, so it cannot be relied on.
  const maxWidth = /max-w-\[(\d+)px\]/.exec(width)?.[1];
  useLayoutEffect(() => { if (maxWidth) ref.current?.style.setProperty("max-width", `${maxWidth}px`, "important"); }, [maxWidth, ref]);
  const shared = { ref: ref as React.Ref<never>, role: "dialog", "aria-modal": true, "aria-label": title, tabIndex: -1, className: `modal-card w-full ${width}! p-0! outline-none` } as const;
  return <div className="app-backdrop fixed inset-0 z-[130] grid place-items-center overflow-y-auto p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    {onSubmit ? <form {...shared} onSubmit={(event) => { event.preventDefault(); onSubmit(event); }}>{body}</form> : <section {...shared}>{body}</section>}
  </div>;
}

export const dangerButton = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border-0 bg-[#c44d63] px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#ab3f54] disabled:cursor-not-allowed disabled:opacity-60 max-sm:min-h-11";
export const fieldLabel = "grid gap-1.5 text-[12.5px] font-semibold text-ink";
