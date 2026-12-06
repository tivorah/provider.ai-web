import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Info, Lock, LockOpen, Search, UsersRound, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Pagination, usePagination } from "../../../components/Pagination";
import { Select } from "../../../components/Select";
import { liveApi } from "../../../liveApi";
import type { AccessCatalogue, AccessMember, CustomRole } from "../../../types";
import { ACCESS_KEYS, accessProblem, choiceInput, choiceOf, dangerButton, formatDayTime, formatShortDate, initialsOf, memberName, Modal, notify, ProblemBanner, RoleBadge, roleOptions, StatusBadge, type AccessProblem } from "./shared";

const filters = [["all", "Everyone"], ["active", "Active"], ["suspended", "Suspended"]] as const;
type Filter = (typeof filters)[number][0];

export function MembersTab({ members, catalogue, roles, meId, canManage }: { members: AccessMember[]; catalogue?: AccessCatalogue; roles?: CustomRole[]; meId: string; canManage: boolean }) {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [problem, setProblem] = useState<AccessProblem | null>(null);
  const [confirm, setConfirm] = useState<{ member: AccessMember; action: "suspend" | "reactivate" } | null>(null);
  const [confirmProblem, setConfirmProblem] = useState<AccessProblem | null>(null);
  const options = useMemo(() => roleOptions(catalogue, roles), [catalogue, roles]);

  const counts = { all: members.length, active: members.filter((member) => member.status === "active").length, suspended: members.filter((member) => member.status === "suspended").length };
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return members
      .filter((member) => filter === "all" || member.status === filter)
      .filter((member) => !term || `${memberName(member)} ${member.email} ${member.customRole?.name ?? ""} ${member.role.replaceAll("_", " ")}`.toLowerCase().includes(term))
      .sort((a, b) => (a.userId === meId ? -1 : b.userId === meId ? 1 : memberName(a).localeCompare(memberName(b))));
  }, [members, query, filter, meId]);
  const { pageItems, pagination } = usePagination(visible);

  // Optimistic: the badge changes at once; a refused change puts it back and explains why.
  const changeRole = useMutation({
    mutationFn: ({ member, choice }: { member: AccessMember; choice: string }) => liveApi.setMemberAccess(member.userId, choiceInput(choice)),
    onMutate: async ({ member, choice }) => {
      setProblem(null);
      await queryClient.cancelQueries({ queryKey: ACCESS_KEYS.members });
      const previous = queryClient.getQueryData<AccessMember[]>(ACCESS_KEYS.members);
      const input = choiceInput(choice);
      const custom = "customRoleId" in input ? roles?.find((role) => role.id === input.customRoleId) : undefined;
      queryClient.setQueryData<AccessMember[]>(ACCESS_KEYS.members, (current) => current?.map((item) => item.userId !== member.userId ? item : custom ? { ...item, role: custom.baseRole, customRole: { id: custom.id, name: custom.name } } : { ...item, role: (input as { role: AccessMember["role"] }).role, customRole: undefined }));
      return { previous };
    },
    onError: (error, _input, context) => { if (context?.previous) queryClient.setQueryData(ACCESS_KEYS.members, context.previous); setProblem(accessProblem(error)); },
    onSuccess: (member) => notify(`${memberName(member)} is now ${member.customRole?.name ?? options.find((option) => option.value === choiceOf(member))?.label ?? "updated"}.`),
    onSettled: () => { queryClient.invalidateQueries({ queryKey: ACCESS_KEYS.members }); queryClient.invalidateQueries({ queryKey: ACCESS_KEYS.roles }); },
  });
  const setStatus = useMutation({
    mutationFn: ({ member, action }: { member: AccessMember; action: "suspend" | "reactivate" }) => (action === "suspend" ? liveApi.suspendMember(member.userId) : liveApi.reactivateMember(member.userId)),
    onSuccess: (member) => {
      queryClient.setQueryData<AccessMember[]>(ACCESS_KEYS.members, (current) => current?.map((item) => (item.userId === member.userId ? member : item)));
      queryClient.invalidateQueries({ queryKey: ACCESS_KEYS.members });
      notify(member.status === "suspended" ? `${memberName(member)} is suspended and signed out.` : `${memberName(member)} can sign in again.`);
      setConfirm(null);
    },
    onError: (error) => setConfirmProblem(accessProblem(error)),
  });

  const columns = canManage ? "grid-cols-[minmax(220px,1.7fr)_minmax(200px,1.3fr)_110px_120px_minmax(140px,.9fr)]" : "grid-cols-[minmax(220px,1.7fr)_minmax(150px,1fr)_110px_120px_minmax(130px,.9fr)]";
  return (
    <div>
      <ProblemBanner problem={problem} onDismiss={() => setProblem(null)} />
      <article className="overflow-hidden rounded-2xl border border-line bg-white">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-3">
          <div role="tablist" aria-label="Filter members by status" className="workspace-tabs mb-0!">
            {filters.map(([id, name]) => <button key={id} role="tab" aria-selected={filter === id} className={filter === id ? "active" : ""} onClick={() => setFilter(id)}>{name}<span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${filter === id ? "bg-[#f4f6f5] text-ink" : "bg-white/70 text-muted"}`}>{counts[id]}</span></button>)}
          </div>
          <label className="ml-auto flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border border-[#d5dcd8] bg-white px-2.5 sm:min-w-[220px] sm:max-w-[320px]">
            <Search className="size-4 shrink-0 text-muted" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, email or role…" aria-label="Search members" className="min-w-0 flex-1 border-0 bg-transparent text-[13px] outline-0" />
            {query && <button className="grid size-8 place-items-center border-0 bg-transparent text-muted" aria-label="Clear search" onClick={() => setQuery("")}><X className="size-3.5" /></button>}
          </label>
        </div>

        {visible.length === 0 ? (
          <div className="grid place-items-center gap-2 px-6 py-16 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-[#f4f7f5] text-muted"><UsersRound className="size-5" /></span>
            <strong className="text-sm font-semibold text-ink">{members.length ? "No one matches that search" : "No members yet"}</strong>
            {members.length > 0 && <button className="secondary-button mt-2" onClick={() => { setQuery(""); setFilter("all"); }}>Clear filters</button>}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <div role="table" aria-label="Team members" className="min-w-[860px]">
              <div role="row" className={`grid ${columns} items-center gap-4 bg-[#fbfcfb] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[.04em] text-muted`}>
                <span role="columnheader">Member</span><span role="columnheader">Role</span><span role="columnheader">Status</span><span role="columnheader">Joined</span><span role="columnheader">{canManage ? "Access" : "Last sign-in"}</span>
              </div>
              {pageItems.map((member) => {
                const self = member.userId === meId;
                const busy = changeRole.isPending && changeRole.variables?.member.userId === member.userId;
                return (
                  <div role="row" key={member.userId} className={`data-row grid ${columns} items-center gap-4 border-0 border-t border-[#ecf0ed] px-5 py-3 transition-colors hover:bg-[#fffaf5] ${member.status === "suspended" ? "bg-[#fdfafa]" : "bg-white"}`}>
                    <span role="cell" className="flex min-w-0 items-center gap-3">
                      <span className={`grid size-10 shrink-0 place-items-center rounded-full text-[12px] font-semibold ${member.status === "suspended" ? "bg-[#f1f5f3] text-muted" : self ? "bg-brand-600 text-white" : "bg-[#f4f6f5] text-ink"}`}>{initialsOf(memberName(member))}</span>
                      <span className="min-w-0">
                        <strong className="flex items-center gap-1.5 truncate text-[13.5px] font-semibold text-ink">{memberName(member)}{self && <span className="rounded-full bg-[#eceeed] px-1.5 py-0.5 text-[10.5px] font-bold text-ink">You</span>}</strong>
                        <span className="block truncate text-[12px] text-muted">{member.email}</span>
                      </span>
                    </span>
                    <span role="cell" className="min-w-0">
                      {canManage && !self
                        ? <Select size="sm" ariaLabel={`Role for ${memberName(member)}`} value={choiceOf(member)} disabled={busy || member.status === "suspended"} options={options} onChange={(choice) => { if (choice !== choiceOf(member)) changeRole.mutate({ member, choice }); }} />
                        : <RoleBadge holder={member} catalogue={catalogue} />}
                    </span>
                    <span role="cell"><StatusBadge status={member.status} /></span>
                    <span role="cell" className="text-[12.5px] text-copy">{formatShortDate(member.joinedAt)}</span>
                    <span role="cell" className="min-w-0">
                      {!canManage ? <span className="text-[12.5px] text-muted">{member.lastLoginAt ? formatDayTime(member.lastLoginAt) : "Never"}</span>
                        : self ? <span className="flex items-start gap-1.5 text-[12px] leading-4 text-muted" title="Ask another owner or administrator to change your own access."><Info className="mt-px size-3.5 shrink-0" />Your own access is changed by another admin</span>
                        : member.status === "active"
                          ? <button className="secondary-button max-sm:min-h-11 hover:border-danger/30! hover:bg-danger/5! hover:text-danger!" onClick={() => { setConfirmProblem(null); setConfirm({ member, action: "suspend" }); }}><Lock />Suspend</button>
                          : <button className="secondary-button max-sm:min-h-11" onClick={() => { setConfirmProblem(null); setConfirm({ member, action: "reactivate" }); }}><LockOpen />Reactivate</button>}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        <Pagination {...pagination} label="members" />
      </article>
      {!canManage && <p className="m-0 mt-3 flex items-center gap-1.5 text-xs text-muted"><Info className="size-3.5" />You can view team access. Changing roles or suspending members needs the “Manage access” permission.</p>}

      {confirm && (
        <Modal
          title={confirm.action === "suspend" ? `Suspend ${memberName(confirm.member)}?` : `Reactivate ${memberName(confirm.member)}?`}
          description={confirm.action === "suspend" ? "They are signed out everywhere and cannot sign in until reactivated. Their records and history stay intact." : "They can sign in again with their existing password and role."}
          icon={confirm.action === "suspend" ? Lock : LockOpen}
          tone={confirm.action === "suspend" ? "danger" : "brand"}
          busy={setStatus.isPending}
          onClose={() => setConfirm(null)}
          footer={<>
            <button type="button" className="secondary-button max-sm:min-h-11" onClick={() => setConfirm(null)} disabled={setStatus.isPending}>Cancel</button>
            <button type="button" className={confirm.action === "suspend" ? dangerButton : "primary-button max-sm:min-h-11"} disabled={setStatus.isPending} onClick={() => setStatus.mutate(confirm)}>{setStatus.isPending ? (confirm.action === "suspend" ? "Suspending…" : "Reactivating…") : confirm.action === "suspend" ? "Suspend member" : "Reactivate member"}</button>
          </>}
        >
          {confirmProblem ? <ProblemBanner problem={confirmProblem} /> : <div className="flex items-center gap-3 rounded-xl bg-[#f4f7f5] px-4 py-3"><RoleBadge holder={confirm.member} catalogue={catalogue} /><span className="truncate text-[13px] text-copy">{confirm.member.email}</span></div>}
        </Modal>
      )}
    </div>
  );
}
