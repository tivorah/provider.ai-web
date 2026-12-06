import { useQuery } from "@tanstack/react-query";
import { Eye, KeyRound, Lock, MailPlus, Plus, Send, UsersRound, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { CountUp } from "../components/CountUp";
import { PageHeader } from "../components/PageHeader";
import { HeaderSkeleton, Skeleton, TableSkeleton } from "../components/Skeleton";
import { can } from "../config/product";
import { InvitationsTab, InviteModal } from "../features/access/live/InvitationsTab";
import { MembersTab } from "../features/access/live/MembersTab";
import { RoleEditor, RolesTab, type RoleDraft } from "../features/access/live/RolesTab";
import { ACCESS_KEYS } from "../features/access/live/shared";
import { liveApi } from "../liveApi";
import type { Principal } from "../types";

type Tab = "members" | "roles" | "invitations";
const readTab = (): Tab => { const tab = new URLSearchParams(window.location.hash.split("?")[1] ?? "").get("tab"); return tab === "roles" || tab === "invitations" ? tab : "members"; };

/** Team & access: members and their roles, custom roles with a permission matrix, and invitation links. */
export function LiveAccess({ principal }: { principal: Principal }) {
  const canManage = can(principal, "access", "manage");
  const catalogue = useQuery({ queryKey: ACCESS_KEYS.catalogue, queryFn: liveApi.accessCatalogue, staleTime: 10 * 60_000 });
  const members = useQuery({ queryKey: ACCESS_KEYS.members, queryFn: liveApi.accessMembers });
  const roles = useQuery({ queryKey: ACCESS_KEYS.roles, queryFn: liveApi.customRoles });
  const invitations = useQuery({ queryKey: ACCESS_KEYS.invitations, queryFn: liveApi.invitations });
  const [tab, setTabState] = useState<Tab>(readTab);
  const [inviting, setInviting] = useState(false);
  const [editing, setEditing] = useState<RoleDraft | null>(null);
  const setTab = (next: Tab) => { setTabState(next); history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/access${next === "members" ? "" : `?tab=${next}`}`); };

  if (members.isLoading || catalogue.isLoading) {
    return <section className="pinned-workspace-page" role="status" aria-label="Loading team and access"><HeaderSkeleton /><div className="mb-5 grid overflow-hidden rounded-2xl border border-line bg-white sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <div key={index} className="grid gap-3 p-5"><Skeleton className="h-4 w-28" /><Skeleton className="h-8 w-16" /><Skeleton className="h-3 w-36" /></div>)}</div><Skeleton className="mb-5 h-10 w-80 rounded-[10px]" /><TableSkeleton rows={7} columns={5} label="Loading members" /></section>;
  }
  if (members.isError || catalogue.isError || !members.data || !catalogue.data) {
    return <section className="pinned-workspace-page"><PageHeader category="Administration" title="Team & access" description="Who can sign in to your workspace and what they can do." /><div role="alert" className="rounded-2xl border border-danger/20 bg-danger/5 p-6 text-sm text-danger">We couldn’t load your team. <button className="font-semibold underline" onClick={() => { void members.refetch(); void catalogue.refetch(); }}>Try again</button></div></section>;
  }

  const active = members.data.filter((member) => member.status === "active").length;
  const suspended = members.data.length - active;
  const pending = invitations.data?.length ?? 0;
  const customCount = roles.data?.length ?? 0;
  const stats: Array<{ icon: LucideIcon; tone: string; title: string; value: string; detail: string; tab: Tab }> = [
    { icon: UsersRound, tone: "bg-brand-600 text-white", title: "Active members", value: String(active), detail: `${members.data.length} ${members.data.length === 1 ? "account" : "accounts"} in total`, tab: "members" },
    { icon: Lock, tone: suspended ? "bg-[#fbe6ea] text-[#c44d63]" : "bg-[#f1f5f3] text-muted", title: "Suspended", value: String(suspended), detail: suspended ? "Cannot sign in until reactivated" : "Nobody is suspended", tab: "members" },
    { icon: KeyRound, tone: "bg-[#f4f6f5] text-ink", title: "Custom roles", value: String(customCount), detail: `Plus ${catalogue.data.builtInRoles.length} built-in roles`, tab: "roles" },
    { icon: Send, tone: pending ? "bg-[#fbf3d9] text-[#8a6a12]" : "bg-[#f1f5f3] text-muted", title: "Pending invitations", value: String(pending), detail: pending ? "Waiting to be accepted" : "No open invitations", tab: "invitations" },
  ];
  const tabs: Array<[Tab, string, number]> = [["members", "Members", members.data.length], ["roles", "Roles", customCount + catalogue.data.builtInRoles.length], ["invitations", "Invitations", pending]];

  return (
    <section className="pinned-workspace-page">
      <PageHeader category="Administration" title="Team & access" description="Who can sign in to your workspace, the role each person holds and exactly what that role allows.">
        {canManage && <button className="secondary-button max-sm:min-h-11" onClick={() => { setTab("roles"); setEditing({ mode: "create", name: "", description: "", permissions: {} }); }}><Plus size={15} />New role</button>}
        {canManage && <button className="primary-button max-sm:min-h-11" onClick={() => setInviting(true)}><MailPlus size={15} />Invite member</button>}
      </PageHeader>

      {!canManage && <div className="mb-4 flex items-center gap-3 rounded-xl border border-[#dfe4e1] bg-[#f4f6f5] px-4 py-3 text-[13px] text-ink"><Eye className="size-4 shrink-0" /><span><strong className="font-semibold">View only.</strong> Your role can see team access but not change it.</span></div>}

      <div className="stagger mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line xl:grid-cols-4">
        {stats.map((stat, index) => (
          <button key={stat.title} type="button" onClick={() => setTab(stat.tab)} className="group min-w-0 border-0 bg-white p-4 text-left transition-colors hover:bg-[#fffaf5] sm:p-5">
            <span className="flex items-center gap-2.5"><span className={`grid size-8 place-items-center rounded-lg transition-transform duration-300 group-hover:scale-110 ${stat.tone}`}><stat.icon size={16} strokeWidth={1.9} /></span><span className="min-w-0 text-[13px] font-medium leading-4 text-muted">{stat.title}</span></span>
            <strong className="mt-3 block text-[26px] font-semibold sm:mt-4 sm:text-[30px] leading-none tracking-[-.035em] text-ink tabular-nums"><CountUp value={stat.value} /></strong>
            <span className="mt-2 block text-xs leading-5 text-muted max-sm:line-clamp-2">{stat.detail}</span>
          </button>
        ))}
      </div>

      <div role="tablist" aria-label="Team and access sections" className="workspace-tabs">
        {tabs.map(([id, name, count]) => <button key={id} role="tab" id={`access-tab-${id}`} aria-selected={tab === id} aria-controls="access-panel" className={`max-sm:min-h-11 ${tab === id ? "active" : ""}`} onClick={() => setTab(id)}>{name}<span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${tab === id ? "bg-brand-600 text-white" : "bg-white/70 text-muted"}`}>{count}</span></button>)}
      </div>

      <div role="tabpanel" id="access-panel" aria-labelledby={`access-tab-${tab}`} key={tab} className="min-w-0 animate-[rise-in_.4s_var(--ease-out)_backwards] motion-reduce:animate-none">
        {tab === "members" && <MembersTab members={members.data} catalogue={catalogue.data} roles={roles.data} meId={principal.id} canManage={canManage} />}
        {tab === "roles" && (roles.isLoading ? <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3" role="status" aria-label="Loading roles">{Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="h-48 rounded-2xl" />)}</div>
          : roles.isError ? <div role="alert" className="rounded-2xl border border-danger/20 bg-danger/5 p-6 text-sm text-danger">We couldn’t load custom roles. <button className="font-semibold underline" onClick={() => roles.refetch()}>Try again</button></div>
          : <RolesTab catalogue={catalogue.data} roles={roles.data ?? []} myCustomRoleId={principal.customRoleId} canManage={canManage} onEdit={setEditing} />)}
        {tab === "invitations" && (invitations.isLoading ? <TableSkeleton rows={4} columns={4} label="Loading invitations" />
          : invitations.isError ? <div role="alert" className="rounded-2xl border border-danger/20 bg-danger/5 p-6 text-sm text-danger">We couldn’t load invitations. <button className="font-semibold underline" onClick={() => invitations.refetch()}>Try again</button></div>
          : <InvitationsTab invitations={invitations.data ?? []} catalogue={catalogue.data} canManage={canManage} onInvite={() => setInviting(true)} />)}
      </div>

      {inviting && <InviteModal catalogue={catalogue.data} roles={roles.data} onClose={() => setInviting(false)} />}
      {editing && <RoleEditor key={editing.mode === "edit" ? editing.role.id : "new"} draft={editing} catalogue={catalogue.data} onClose={() => setEditing(null)} />}
    </section>
  );
}
