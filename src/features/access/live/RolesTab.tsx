import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AssistedTextarea } from "../../../components/AssistedTextarea";
import { Check, Copy, KeyRound, Lock, Pencil, Plus, ShieldPlus, Trash2, UsersRound, X } from "lucide-react";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { CountUp } from "../../../components/CountUp";
import { Select } from "../../../components/Select";
import { liveApi, type CustomRoleInput } from "../../../liveApi";
import type { AccessCatalogue, CustomRole, PermissionMap, PermissionResource, Role } from "../../../types";
import { ACCESS_KEYS, accessProblem, builtInName, dangerButton, fieldLabel, formatShortDate, Modal, notify, permissionCount, PermissionChips, ProblemBanner, Tag, useDialog, type AccessProblem } from "./shared";

/** Common titles offered when naming a role. A title is only a name: what the role can do is set by its permissions below. */
const OTHER_TITLE = "__other";
const ROLE_TITLES: { group: string; title: string; description: string }[] = [
  { group: "Care and operations", title: "Team leader", description: "Leads a team of support workers and reviews their shifts and notes." },
  { group: "Care and operations", title: "Roster coordinator", description: "Builds and publishes the roster and fills open shifts." },
  { group: "Care and operations", title: "Support coordinator", description: "Manages participant records, plans and service agreements." },
  { group: "Care and operations", title: "Quality and compliance officer", description: "Reviews incidents, credentials, documents and audit activity." },
  { group: "Business and finance", title: "Finance officer", description: "Reviews timesheets, invoices, claims and payroll." },
  { group: "Business and finance", title: "HR and recruitment officer", description: "Manages job ads, candidates, onboarding and worker records." },
  { group: "Business analysis", title: "Business analyst", description: "Reads operational and financial data to report on performance and recommend improvements." },
  { group: "Business analysis", title: "Senior business analyst", description: "Leads analysis across services, workforce and finance, and owns reporting." },
  { group: "Business analysis", title: "Operations analyst", description: "Tracks roster coverage, service delivery and workforce utilisation." },
  { group: "Business analysis", title: "Data and reporting analyst", description: "Prepares reports and dashboards from workspace data." },
  { group: "IT", title: "IT administrator", description: "Looks after workspace settings, integrations, and who has access." },
  { group: "IT", title: "IT support officer", description: "Helps staff with sign-in, devices and day-to-day use of the workspace." },
  { group: "IT", title: "Systems administrator", description: "Manages integrations, security settings and connected systems." },
  { group: "IT", title: "Systems analyst", description: "Reviews how the workspace is set up and used, and plans improvements." },
];

/** What the editor starts from: an existing custom role, a duplicated built-in role, or a blank role. */
export type RoleDraft = { mode: "create"; name: string; description: string; baseRole?: Role; permissions: PermissionMap } | { mode: "edit"; role: CustomRole };

export function RolesTab({ catalogue, roles, myCustomRoleId, canManage, onEdit }: { catalogue: AccessCatalogue; roles: CustomRole[]; myCustomRoleId?: string | null; canManage: boolean; onEdit: (draft: RoleDraft) => void }) {
  const queryClient = useQueryClient();
  const [deleting, setDeleting] = useState<CustomRole | null>(null);
  const [problem, setProblem] = useState<AccessProblem | null>(null);
  const remove = useMutation({
    mutationFn: (role: CustomRole) => liveApi.deleteCustomRole(role.id),
    onSuccess: (_result, role) => {
      queryClient.setQueryData<CustomRole[]>(ACCESS_KEYS.roles, (current) => current?.filter((item) => item.id !== role.id));
      queryClient.invalidateQueries({ queryKey: ACCESS_KEYS.roles });
      notify(`“${role.name}” deleted.`);
      setDeleting(null);
    },
    onError: (error) => setProblem(accessProblem(error)),
  });

  const duplicate = (builtIn: AccessCatalogue["builtInRoles"][number]) => {
    const allowed = catalogue.customBaseRoles.some((base) => base.role === builtIn.role);
    onEdit({ mode: "create", name: `${builtIn.name} (custom)`, description: builtIn.description, baseRole: allowed ? builtIn.role : undefined, permissions: structuredClone(builtIn.permissions) });
  };

  return (
    <div className="grid gap-7">
      <section aria-labelledby="custom-roles-heading">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div><h2 id="custom-roles-heading" className="m-0 text-[16px]! font-semibold!">Custom roles</h2><p className="m-0 mt-1 text-[13px] text-muted">Tailored permission sets for your organisation, each built on a base role that decides which records they see.</p></div>
          {canManage && <button className="primary-button max-sm:min-h-11" onClick={() => onEdit({ mode: "create", name: "", description: "", permissions: {} })}><Plus />New role</button>}
        </div>
        {roles.length === 0 ? (
          <div className="grid place-items-center gap-2 rounded-2xl border border-dashed border-[#dfe4e1] bg-[#f4f6f5]/40 px-6 py-12 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-white text-ink shadow-sm"><ShieldPlus className="size-5" /></span>
            <strong className="text-sm font-semibold text-ink">No custom roles yet</strong>
            <p className="m-0 max-w-[48ch] text-[13px] leading-5 text-muted">Start from scratch, or duplicate a built-in role below and adjust its permissions — for example a “Team leader” who reviews shift notes.</p>
            {canManage && <button className="secondary-button mt-2" onClick={() => onEdit({ mode: "create", name: "", description: "", permissions: {} })}><Plus />Create a role</button>}
          </div>
        ) : (
          <div className="stagger grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {roles.map((role) => {
              const held = role.id === myCustomRoleId;
              return (
                <article key={role.id} className="group flex min-w-0 flex-col rounded-2xl border border-line bg-white p-5 transition-[transform,box-shadow,border-color] duration-300 hover:-translate-y-0.5 hover:border-[#dfe4e1] hover:shadow-[0_14px_28px_-16px_rgba(124,47,18,.25)]">
                  <div className="flex items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-600 text-white"><KeyRound size={18} /></span>
                    <div className="min-w-0 flex-1">
                      <h3 className="m-0 truncate text-[15px]! font-semibold!">{role.name}</h3>
                      <p className="m-0 mt-0.5 text-[12px] text-muted">Based on {builtInName(catalogue, role.baseRole)}{held && " · your role"}</p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#f1f5f3] px-2 py-1 text-[11.5px] font-semibold text-copy" title="Members with this role"><UsersRound className="size-3" /><CountUp value={String(role.memberCount)} /></span>
                  </div>
                  {role.description && <p className="m-0 mt-3 line-clamp-2 text-[13px] leading-5 text-copy">{role.description}</p>}
                  <div className="mt-3"><PermissionChips catalogue={catalogue} permissions={role.permissions} limit={5} /></div>
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                    <span className="mr-auto text-[11.5px] text-muted">Updated {formatShortDate(role.updatedAt)}</span>
                    {canManage && (held
                      ? <span className="text-[11.5px] text-muted" title="Another admin must change the role you hold.">You hold this role</span>
                      : <>
                        <button className="secondary-button max-sm:min-h-11" onClick={() => onEdit({ mode: "edit", role })}><Pencil />Edit</button>
                        <button className="icon-button max-sm:size-11! hover:border-danger/30! hover:text-danger!" aria-label={`Delete ${role.name}`} onClick={() => { setProblem(null); setDeleting(role); }}><Trash2 /></button>
                      </>)}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="builtin-roles-heading">
        <div className="mb-3"><h2 id="builtin-roles-heading" className="m-0 text-[16px]! font-semibold!">Built-in roles</h2><p className="m-0 mt-1 text-[13px] text-muted">Read-only templates. Duplicate one to make a custom role you can adjust.</p></div>
        <div className="stagger grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
          {catalogue.builtInRoles.map((role) => (
            <article key={role.role} className="flex min-w-0 flex-col rounded-2xl border border-line bg-[#fcfdfc] p-5">
              <div className="flex items-start gap-2.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#f1f5f3] text-muted"><Lock size={15} /></span>
                <div className="min-w-0"><h3 className="m-0 text-[14.5px]! font-semibold!">{role.name}</h3><p className="m-0 mt-0.5 text-[12.5px] leading-5 text-muted">{role.description}</p></div>
              </div>
              <div className="mt-3"><PermissionChips catalogue={catalogue} permissions={role.permissions} limit={4} /></div>
              {canManage && <div className="mt-auto pt-4"><button className="secondary-button w-full max-sm:min-h-11" onClick={() => duplicate(role)}><Copy />Duplicate as custom role</button></div>}
            </article>
          ))}
        </div>
      </section>

      {deleting && (
        <Modal title={`Delete “${deleting.name}”?`} description="Deleting a role can’t be undone. Members must be moved to another role first." icon={Trash2} tone="danger" busy={remove.isPending} onClose={() => setDeleting(null)}
          footer={<><button type="button" className="secondary-button max-sm:min-h-11" onClick={() => setDeleting(null)} disabled={remove.isPending}>Cancel</button><button type="button" className={dangerButton} disabled={remove.isPending || deleting.memberCount > 0} onClick={() => remove.mutate(deleting)}>{remove.isPending ? "Deleting…" : "Delete role"}</button></>}>
          {problem ? <ProblemBanner problem={problem} /> : deleting.memberCount > 0
            ? <ProblemBanner problem={{ title: "This role is still in use", message: `${deleting.memberCount} ${deleting.memberCount === 1 ? "member has" : "members have"} this role. Change their role on the Members tab first.`, fields: {} }} />
            : <p className="m-0 text-[13px] text-copy">No members hold this role. Any pending invitations for it must be revoked first.</p>}
        </Modal>
      )}
    </div>
  );
}

/** Side drawer to create or edit a custom role, with the permission matrix. */
export function RoleEditor({ draft, catalogue, onClose }: { draft: RoleDraft; catalogue: AccessCatalogue; onClose: () => void }) {
  const queryClient = useQueryClient();
  const initial = draft.mode === "edit" ? draft.role : draft;
  const [name, setName] = useState(initial.name);
  // Quick picker for common job titles; "Other" leaves the title for the person to type.
  const [title, setTitle] = useState(() => (!name ? "" : ROLE_TITLES.some((item) => item.title === name) ? name : OTHER_TITLE));
  const nameInput = useRef<HTMLInputElement>(null);
  const pickTitle = (value: string) => {
    setTitle(value);
    if (value === OTHER_TITLE) { setName(""); window.setTimeout(() => nameInput.current?.focus(), 0); return; }
    const preset = ROLE_TITLES.find((item) => item.title === value);
    if (!preset) return;
    setName(preset.title);
    // Fill the description only if the person has not written their own.
    setDescription((current) => (!current.trim() || ROLE_TITLES.some((item) => item.description === current) ? preset.description : current));
  };
  const [description, setDescription] = useState(initial.description ?? "");
  const [baseRole, setBaseRole] = useState<Role | "">(draft.mode === "edit" ? draft.role.baseRole : draft.baseRole ?? "");
  const [permissions, setPermissions] = useState<PermissionMap>(() => structuredClone(initial.permissions));
  const [problem, setProblem] = useState<AccessProblem | null>(null);
  const save = useMutation({
    mutationFn: (input: CustomRoleInput) => (draft.mode === "edit" ? liveApi.updateCustomRole(draft.role.id, input) : liveApi.createCustomRole(input)),
    onSuccess: (role) => {
      queryClient.setQueryData<CustomRole[]>(ACCESS_KEYS.roles, (current) => (draft.mode === "edit" ? current?.map((item) => (item.id === role.id ? role : item)) : [...(current ?? []), role]));
      queryClient.invalidateQueries({ queryKey: ACCESS_KEYS.roles });
      queryClient.invalidateQueries({ queryKey: ACCESS_KEYS.members });
      queryClient.invalidateQueries({ queryKey: ACCESS_KEYS.invitations });
      notify(draft.mode === "edit" ? `“${role.name}” saved.` : `“${role.name}” created.`);
      onClose();
    },
    onError: (error) => setProblem(accessProblem(error)),
  });
  const ref = useDialog(onClose, save.isPending);
  const base = catalogue.customBaseRoles.find((item) => item.role === baseRole);
  const total = permissionCount(permissions);
  const totalPossible = useMemo(() => catalogue.resources.reduce((sum, resource) => sum + resource.actions.length, 0), [catalogue]);

  const toggle = (resource: PermissionResource, action: string) => setPermissions((current) => {
    const actions = new Set(current[resource] ?? []);
    if (actions.has(action)) actions.delete(action); else actions.add(action);
    const next = { ...current };
    if (actions.size) next[resource] = [...actions]; else delete next[resource];
    return next;
  });
  const setRow = (resource: PermissionResource, actions: string[]) => setPermissions((current) => { const next = { ...current }; if (actions.length) next[resource] = actions; else delete next[resource]; return next; });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setProblem(null);
    if (!name.trim()) return setProblem({ title: "Name the role", message: "Give the role a name people will recognise.", fields: { name: "Required" } });
    if (!baseRole) return setProblem({ title: "Choose a base role", message: "The base role decides which records this role can see.", fields: { baseRole: "Required" } });
    save.mutate({ name: name.trim(), description: description.trim() || undefined, baseRole, permissions });
  };

  return (
    <div className="app-backdrop fixed inset-0 z-[130] flex justify-end" onMouseDown={(event) => { if (event.target === event.currentTarget && !save.isPending) onClose(); }}>
      <aside ref={ref as React.Ref<HTMLElement>} tabIndex={-1} role="dialog" aria-modal="true" aria-label={draft.mode === "edit" ? `Edit ${draft.role.name}` : "New custom role"} className="flex h-full w-full max-w-[720px] flex-col bg-white shadow-2xl outline-none">
        <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-600 text-white"><KeyRound size={18} /></span>
            <div className="min-w-0"><h2 className="m-0 truncate text-[18px]! font-semibold!">{draft.mode === "edit" ? `Edit ${draft.role.name}` : "New custom role"}</h2><p className="m-0 mt-0.5 text-[12.5px] text-muted">{total} of {totalPossible} permissions selected</p></div>
          </div>
          <button type="button" className="icon-button max-sm:size-11!" aria-label="Close" onClick={onClose} disabled={save.isPending}><X /></button>
        </header>
        <form id="role-editor" onSubmit={submit} className="grid flex-1 content-start gap-5 overflow-y-auto px-6 py-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className={`${fieldLabel} sm:col-span-2`}>Role title
              <Select ariaLabel="Role title" value={title} placeholder="Choose a title, or pick Other to write your own" searchable searchPlaceholder="Search titles…" onChange={pickTitle} options={[...ROLE_TITLES.map((item) => ({ value: item.title, label: item.title, detail: item.description, group: item.group })), { value: OTHER_TITLE, label: "Other (write your own title)", detail: "Type any title your organisation uses", group: "Other" }]} />
            </div>
            <label className={fieldLabel}>{title === OTHER_TITLE ? "Your role title" : "Role name"}<input ref={nameInput} className="workspace-field max-sm:min-h-11" value={name} onChange={(event) => { setName(event.target.value); if (title && title !== OTHER_TITLE && event.target.value !== title) setTitle(OTHER_TITLE); }} maxLength={60} required placeholder={title === OTHER_TITLE ? "Write the role title" : "e.g. Team leader"} aria-invalid={Boolean(problem?.fields.name)} />{problem?.fields.name && <span className="text-[12px] font-medium text-danger">{problem.fields.name}</span>}</label>
            <div className={fieldLabel}>Base role
              <Select ariaLabel="Base role" value={baseRole} placeholder="Choose a base role" onChange={(value) => setBaseRole(value as Role)} options={catalogue.customBaseRoles.map((item) => ({ value: item.role, label: item.name, detail: item.scope }))} />
              <span className={`text-[12px] font-normal ${problem?.fields.baseRole ? "text-danger" : "text-muted"}`}>{base ? <>Record scope: <strong className="font-semibold text-copy">{base.scope}</strong></> : problem?.fields.baseRole ?? "Decides which records this role can see."}</span>
            </div>
          </div>
          <label className={fieldLabel}>Description <span className="sr-only">(optional)</span><AssistedTextarea kind="general" className="workspace-field min-h-20 py-2.5" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={300} placeholder="Optional — what this role is for" /></label>

          <fieldset className="m-0 min-w-0 border-0 p-0">
            <legend className="mb-2 flex w-full items-center justify-between gap-3 text-[13px] font-semibold text-ink">Permissions
              <span className="flex gap-1.5"><button type="button" className="min-h-9 rounded-lg px-2.5 text-[12px] font-semibold text-ink hover:bg-[#f4f6f5]" onClick={() => setPermissions(Object.fromEntries(catalogue.resources.map((resource) => [resource.key, resource.actions.map((action) => action.key)])))}>Select all</button><button type="button" className="min-h-9 rounded-lg px-2.5 text-[12px] font-semibold text-muted hover:bg-[#f1f5f3]" onClick={() => setPermissions({})}>Clear</button></span>
            </legend>
            <div className="overflow-hidden rounded-xl border border-line">
              {catalogue.resources.map((resource, index) => {
                const granted = permissions[resource.key] ?? [];
                const all = granted.length === resource.actions.length;
                return (
                  <div key={resource.key} className={`grid gap-3 px-4 py-3.5 transition-colors sm:grid-cols-[minmax(200px,1fr)_auto] sm:items-center ${index ? "border-t border-[#ecf0ed]" : ""} ${granted.length ? "bg-[#fffaf5]" : "bg-white"}`}>
                    <div className="min-w-0">
                      <strong className="block text-[13.5px] font-semibold text-ink">{resource.label}</strong>
                      <span className="block text-[12px] leading-5 text-muted">{resource.description}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                      {resource.actions.map((action) => {
                        const on = granted.includes(action.key);
                        return <button key={action.key} type="button" aria-pressed={on} aria-label={`${resource.label}: ${action.label}`} onClick={() => toggle(resource.key, action.key)}
                          className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-semibold transition-all duration-200 max-sm:min-h-11 ${on ? "border-brand-600 bg-brand-600 text-white shadow-[0_4px_12px_-6px_rgba(45,52,65,.8)]" : "border-[#d5dcd8] bg-white text-copy hover:border-[#cfd6d2] hover:text-ink"}`}>
                          <span className={`grid size-3.5 place-items-center rounded-full transition-transform ${on ? "scale-100 bg-white/25" : "scale-90 border border-[#c3ccc7]"}`}>{on && <Check className="size-2.5" strokeWidth={3} />}</span>{action.label}
                        </button>;
                      })}
                      <button type="button" className="min-h-9 rounded-lg px-2 text-[11.5px] font-semibold text-muted hover:bg-[#f1f5f3] hover:text-ink max-sm:min-h-11" onClick={() => setRow(resource.key, all ? [] : resource.actions.map((action) => action.key))} aria-label={`${all ? "Clear" : "Select all"} ${resource.label} permissions`}>{all ? "None" : "All"}</button>
                    </div>
                  </div>
                );
              })}
            </div>
          </fieldset>
          {draft.mode === "edit" && draft.role.memberCount > 0 && <p className="m-0 flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted"><Tag tone="warning">{draft.role.memberCount} {draft.role.memberCount === 1 ? "member" : "members"}</Tag>Changes apply to everyone with this role straight away.</p>}
          <ProblemBanner problem={problem && !(Object.keys(problem.fields).length && problem.title === "Check the form") ? problem : problem ? { ...problem, message: Object.entries(problem.fields).map(([field, message]) => `${field}: ${message}`).join(" · ") } : null} />
        </form>
        <footer className="flex flex-wrap justify-end gap-2 border-t border-line bg-[#fbfcfb] px-6 py-4">
          <button type="button" className="secondary-button max-sm:min-h-11" onClick={onClose} disabled={save.isPending}>Cancel</button>
          <button form="role-editor" className="primary-button max-sm:min-h-11" disabled={save.isPending}>{save.isPending ? "Saving…" : draft.mode === "edit" ? "Save role" : "Create role"}</button>
        </footer>
      </aside>
    </div>
  );
}
