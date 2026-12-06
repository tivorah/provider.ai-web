import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Info, Link2, MailPlus, Send, Trash2 } from "lucide-react";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { Pagination, usePagination } from "../../../components/Pagination";
import { Select } from "../../../components/Select";
import { liveApi } from "../../../liveApi";
import type { AccessCatalogue, CreatedInvitation, CustomRole, PendingInvitation } from "../../../types";
import { ACCESS_KEYS, accessProblem, choiceInput, dangerButton, fieldLabel, formatShortDate, initialsOf, Modal, notify, ProblemBanner, relative, RoleBadge, roleOptions, type AccessProblem } from "./shared";

export function InvitationsTab({ invitations, catalogue, canManage, onInvite }: { invitations: PendingInvitation[]; catalogue?: AccessCatalogue; canManage: boolean; onInvite: () => void }) {
  const queryClient = useQueryClient();
  const [revoking, setRevoking] = useState<PendingInvitation | null>(null);
  const [problem, setProblem] = useState<AccessProblem | null>(null);
  const sorted = useMemo(() => [...invitations].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [invitations]);
  const { pageItems, pagination } = usePagination(sorted);
  const revoke = useMutation({
    mutationFn: (invitation: PendingInvitation) => liveApi.revokeInvitation(invitation.id),
    onSuccess: (_result, invitation) => {
      queryClient.setQueryData<PendingInvitation[]>(ACCESS_KEYS.invitations, (current) => current?.filter((item) => item.id !== invitation.id));
      queryClient.invalidateQueries({ queryKey: ACCESS_KEYS.invitations });
      queryClient.invalidateQueries({ queryKey: ACCESS_KEYS.roles });
      notify(`Invitation for ${invitation.email} revoked. The link no longer works.`);
      setRevoking(null);
    },
    onError: (error) => setProblem(accessProblem(error)),
  });
  const now = Date.now();
  const columns = canManage ? "grid-cols-[minmax(220px,1.6fr)_minmax(150px,1fr)_minmax(130px,.9fr)_minmax(130px,.9fr)_110px]" : "grid-cols-[minmax(220px,1.6fr)_minmax(150px,1fr)_minmax(130px,.9fr)_minmax(130px,.9fr)]";

  return (
    <div>
      <article className="overflow-hidden rounded-2xl border border-line bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
          <p className="m-0 flex items-center gap-2 text-[13px] text-muted"><Info className="size-4 shrink-0 text-brand-600" />Invitation links are shared by you — VivaWorkbench does not send emails.</p>
          {canManage && <button className="primary-button max-sm:min-h-11" onClick={onInvite}><MailPlus />Invite member</button>}
        </div>
        {sorted.length === 0 ? (
          <div className="grid place-items-center gap-2 px-6 py-14 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-[#f4f6f5] text-ink"><Send className="size-5" /></span>
            <strong className="text-sm font-semibold text-ink">No pending invitations</strong>
            <p className="m-0 max-w-[44ch] text-[13px] leading-5 text-muted">Invite a colleague and share the one-time link with them. It appears here until they accept it or it expires.</p>
            {canManage && <button className="secondary-button mt-2" onClick={onInvite}><MailPlus />Invite member</button>}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <div role="table" aria-label="Pending invitations" className="min-w-[760px]">
              <div role="row" className={`grid ${columns} items-center gap-4 bg-[#fbfcfb] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[.04em] text-muted`}>
                <span role="columnheader">Email</span><span role="columnheader">Role</span><span role="columnheader">Invited by</span><span role="columnheader">Expires</span>{canManage && <span role="columnheader" className="sr-only">Actions</span>}
              </div>
              {pageItems.map((invitation) => {
                const expiresIn = new Date(invitation.expiresAt).getTime() - now;
                const expired = expiresIn <= 0;
                return (
                  <div role="row" key={invitation.id} className={`data-row grid ${columns} items-center gap-4 border-0 border-t border-[#ecf0ed] bg-white px-5 py-3 hover:bg-[#fffaf5]`}>
                    <span role="cell" className="flex min-w-0 items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full border border-dashed border-[#cfd6d2] bg-[#f4f6f5] text-[12px] font-semibold text-ink">{initialsOf(invitation.email)}</span><span className="min-w-0"><strong className="block truncate text-[13.5px] font-semibold text-ink">{invitation.email}</strong><span className="block text-[12px] text-muted">Sent {formatShortDate(invitation.createdAt)}</span></span></span>
                    <span role="cell" className="min-w-0"><RoleBadge holder={invitation} catalogue={catalogue} /></span>
                    <span role="cell" className="truncate text-[13px] text-copy">{invitation.invitedBy ?? "—"}</span>
                    <span role="cell">{expired
                      ? <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fbe6ea] px-2.5 py-1 text-[11.5px] font-semibold text-[#c44d63]">Expired</span>
                      : <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${expiresIn < 86_400_000 ? "bg-[#fbf3d9] text-[#8a6a12]" : "bg-[#f4f6f5] text-ink"}`} title={formatShortDate(invitation.expiresAt)}><i className="live-dot size-1.5 bg-brand-500" />Pending · {relative(invitation.expiresAt, now).replace(/^in /, "")} left</span>}</span>
                    {canManage && <span role="cell" className="flex justify-end"><button className="secondary-button max-sm:min-h-11 hover:border-danger/30! hover:bg-danger/5! hover:text-danger!" onClick={() => { setProblem(null); setRevoking(invitation); }}><Trash2 />Revoke</button></span>}
                  </div>
                );
              })}
            </div>
          </div>
        )}
        <Pagination {...pagination} label="invitations" />
      </article>

      {revoking && (
        <Modal title="Revoke this invitation?" description={<>The link sent to <strong className="font-semibold text-ink">{revoking.email}</strong> stops working immediately. You can invite them again later.</>} icon={Trash2} tone="danger" busy={revoke.isPending} onClose={() => setRevoking(null)}
          footer={<><button type="button" className="secondary-button max-sm:min-h-11" onClick={() => setRevoking(null)} disabled={revoke.isPending}>Keep invitation</button><button type="button" className={dangerButton} disabled={revoke.isPending} onClick={() => revoke.mutate(revoking)}>{revoke.isPending ? "Revoking…" : "Revoke invitation"}</button></>}>
          {problem && <ProblemBanner problem={problem} />}
        </Modal>
      )}
    </div>
  );
}

export function InviteModal({ catalogue, roles, onClose }: { catalogue?: AccessCatalogue; roles?: CustomRole[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [choice, setChoice] = useState("role:support_worker");
  const [problem, setProblem] = useState<AccessProblem | null>(null);
  const [created, setCreated] = useState<CreatedInvitation | null>(null);
  const [copied, setCopied] = useState(false);
  const linkField = useRef<HTMLInputElement>(null);
  const options = useMemo(() => roleOptions(catalogue, roles, { includeOwner: false }), [catalogue, roles]);
  const invite = useMutation({
    mutationFn: () => liveApi.invite({ email: email.trim(), ...choiceInput(choice) } as Parameters<typeof liveApi.invite>[0]),
    onSuccess: (result) => {
      setCreated(result);
      queryClient.invalidateQueries({ queryKey: ACCESS_KEYS.invitations });
      queryClient.invalidateQueries({ queryKey: ACCESS_KEYS.roles });
    },
    onError: (error) => setProblem(accessProblem(error)),
  });
  const submit = (event: FormEvent) => { event.preventDefault(); setProblem(null); invite.mutate(); };
  const copy = async () => {
    if (!created) return;
    try { await navigator.clipboard.writeText(created.acceptUrl); }
    catch { linkField.current?.select(); document.execCommand?.("copy"); }
    setCopied(true);
    notify("Invitation link copied.");
    window.setTimeout(() => setCopied(false), 2400);
  };

  if (created) {
    return (
      <Modal title="Invitation ready to share" description={<>For <strong className="font-semibold text-ink">{created.email}</strong> as <strong className="font-semibold text-ink">{created.roleName}</strong> · expires {formatShortDate(created.expiresAt)}</>} icon={Link2} onClose={onClose}
        footer={<><button type="button" className="secondary-button max-sm:min-h-11" onClick={() => { setCreated(null); setEmail(""); setCopied(false); }}>Invite someone else</button><button type="button" className="primary-button max-sm:min-h-11" onClick={onClose}>Done</button></>}>
        <div className="flex items-center gap-3 rounded-xl bg-[#e3f5ec] px-4 py-3 text-[13px] text-[#16815e]">
          <svg viewBox="0 0 52 52" className="size-8 shrink-0" aria-hidden><circle className="tick-circle" cx="26" cy="26" r="24" fill="none" stroke="currentColor" strokeWidth="3" /><path className="tick-mark" d="M15 27l7 7 15-15" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span><strong className="block font-semibold">Invitation created</strong>Copy the link below and send it to them yourself.</span>
        </div>
        <label className={fieldLabel}>One-time invitation link
          <span className="flex gap-2">
            <input ref={linkField} readOnly value={created.acceptUrl} onFocus={(event) => event.currentTarget.select()} className="workspace-field min-w-0 flex-1 font-mono text-[12px]! max-sm:min-h-11" />
            <button type="button" className={`${copied ? "secondary-button" : "primary-button"} shrink-0 max-sm:min-h-11`} onClick={copy} autoFocus>{copied ? <><Check />Copied</> : <><Copy />Copy</>}</button>
          </span>
        </label>
        <p className="m-0 flex items-start gap-2 rounded-xl border border-[#dfe4e1] bg-[#f4f6f5] px-4 py-3 text-[12.5px] leading-5 text-ink"><Info className="mt-0.5 size-4 shrink-0" /><span><strong className="font-semibold">No email is sent.</strong> Share this link privately (for example by message). It is shown only once — if you lose it, revoke the invitation and create a new one.</span></p>
      </Modal>
    );
  }

  return (
    <Modal title="Invite a team member" description="They set their own name and password when they accept." icon={MailPlus} busy={invite.isPending} onClose={onClose} onSubmit={submit}
      footer={<><button type="button" className="secondary-button max-sm:min-h-11" onClick={onClose} disabled={invite.isPending}>Cancel</button><button className="primary-button max-sm:min-h-11" disabled={invite.isPending || !email.trim()}>{invite.isPending ? "Creating link…" : <><Link2 />Create invitation link</>}</button></>}>
      <label className={fieldLabel}>Work email<input className="workspace-field max-sm:min-h-11" type="email" required maxLength={254} autoFocus value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@yourprovider.com.au" aria-invalid={Boolean(problem?.fields.email)} />{problem?.fields.email && <span className="text-[12px] font-medium text-danger">{problem.fields.email}</span>}</label>
      <div className={fieldLabel}>Role<Select ariaLabel="Role" value={choice} onChange={setChoice} options={options} searchable={options.length > 7} /><span className="text-[12px] font-normal text-muted">{options.find((option) => option.value === choice)?.detail}</span></div>
      <ProblemBanner problem={problem} />
    </Modal>
  );
}
