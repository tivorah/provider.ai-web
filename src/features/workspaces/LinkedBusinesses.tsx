import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Combine, Copy, Globe, KeyRound, Link2, LogOut, MailCheck, MailWarning, Plus, X } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Skeleton } from "../../components/Skeleton";
import { can } from "../../config/product";
import { accessCodeApi, ApiError, liveApi, linkCodesApi, type IssuedLinkCode, type LinkCode, type LinkCodeDays } from "../../liveApi";
import type { Principal, Role } from "../../types";
import { Modal } from "../access/live/shared";
import { CombineSignIns } from "./CombineSignIns";
import { LeaveBusiness, WorkerLinkCode } from "./WorkerLink";

const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
const problemText = (cause: unknown, fallback: string) => (cause instanceof ApiError ? (cause.status === 429 ? "Too many tries. Wait a minute and try again." : cause.message) : fallback);
const dayOnlyFormat = new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "long" });
const dayWithYear = new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const shortDayFormat = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short" });
const shortWithYear = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric" });
const thisYear = (date: Date) => date.getFullYear() === new Date().getFullYear();
/** "9 Dec", or "9 Dec 2027" when it is not this year. */
const dayOnly = { format: (date: Date) => (thisYear(date) ? dayOnlyFormat : dayWithYear).format(date) };
const shortDay = { format: (date: Date) => (thisYear(date) ? shortDayFormat : shortWithYear).format(date) };
const initials = (name: string) => name.split(" ").slice(0, 2).map((word) => word[0]).join("").toUpperCase();
const shapeCode = (value: string) => { const raw = value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10); return [raw.slice(0, 4), raw.slice(4, 8), raw.slice(8)].filter(Boolean).join("-"); };
const joinLink = () => `${window.location.origin}${window.location.pathname}#/join`;

/** Roles a link code can give. Support workers get the shift app from Workforce instead. */
const roleChoices: Array<{ role: Role; label: string; detail: string }> = [
  { role: "owner", label: "Owner", detail: "Full control, including other owners" },
  { role: "administrator", label: "Administrator", detail: "Runs the business day to day" },
  { role: "roster_coordinator", label: "Roster coordinator", detail: "Participants, roster and leads" },
  { role: "finance_officer", label: "Finance officer", detail: "Invoices, claims and payroll" },
  { role: "hr_manager", label: "HR manager", detail: "Workforce and recruitment" },
  { role: "compliance_manager", label: "Compliance manager", detail: "Quality, incidents and records" },
  { role: "auditor", label: "Auditor", detail: "Read-only across the business" },
];
const stateLook: Record<LinkCode["state"], { label: string; colour: string }> = {
  waiting: { label: "Waiting", colour: "var(--color-ink)" }, used: { label: "Joined", colour: "#16815e" }, cancelled: { label: "Cancelled", colour: "#7b857f" }, expired: { label: "Expired", colour: "#7b857f" },
};

function Section({ title, hint, action, children }: { title: string; hint?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-2.5 border-t border-[#ecf0ed] pt-4 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-end justify-between gap-2"><div><h3 className="m-0 text-[13px]! font-semibold! text-ink">{title}</h3>{hint && <p className="m-0 mt-0.5 text-[12.5px] text-muted">{hint}</p>}</div>{action}</div>
      {children}
    </section>
  );
}

/** The code, big, with copy, and what the person does with it. Shown once: only a hash is kept. */
function LinkCodeShown({ issued, organisation }: { issued: IssuedLinkCode; organisation: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(issued.code); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { notify(`Link code: ${issued.code}`); } };
  const emailLine = { sent: { icon: MailCheck, tone: "text-[#16815e]", text: `Emailed to ${issued.sentTo ?? issued.email}.` }, skipped: { icon: MailWarning, tone: "text-muted", text: "Not emailed. Give it to them yourself." }, not_set_up: { icon: MailWarning, tone: "text-[#8a6a12]", text: "Email is not set up for your workspace yet, so it was not sent. Give it to them yourself." }, failed: { icon: MailWarning, tone: "text-[#c44d63]", text: "The email could not be sent. Give it to them yourself." } }[issued.emailed];
  return (
    <div className="grid gap-4">
      <div className="pop-in grid justify-items-center gap-2 rounded-2xl border border-[#dfe4e1] bg-[#fafbfa] px-4 py-6 text-center">
        <span className="text-[12px] font-semibold uppercase tracking-[.08em] text-ink">{issued.roleName} access to {organisation}</span>
        <strong className="select-all font-mono text-[30px] font-bold tracking-[.08em] text-ink">{issued.code}</strong>
        <button type="button" onClick={copy} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#dfe4e1] bg-white px-3 text-[12.5px] font-semibold text-ink transition-colors hover:bg-[#f4f6f5]">{copied ? <><Check className="size-4" />Copied</> : <><Copy className="size-4" />Copy code</>}</button>
        <span className="text-[12px] text-muted">Works once, only for {issued.email}, {issued.expiresAt ? `until ${dayOnly.format(new Date(issued.expiresAt))}` : "with no end date"}</span>
      </div>
      <p className={`m-0 flex items-start gap-2 text-[13px] leading-5 ${emailLine.tone}`}><emailLine.icon className="mt-0.5 size-4 shrink-0" />{emailLine.text}</p>
      <div className="grid gap-2 rounded-xl bg-canvas p-3.5 text-[13px] leading-5 text-copy">
        <strong className="text-[12px] font-semibold uppercase tracking-[.05em] text-muted">How they use it</strong>
        <p className="m-0 flex gap-2"><KeyRound className="mt-0.5 size-4 shrink-0 text-ink" /><span>Signed in to VivaWorkbench: open the business menu at the top of the sidebar, choose <strong className="font-semibold text-ink">Add a business with an access code</strong> and enter it. Or enter it in <strong className="font-semibold text-ink">Settings → Linked businesses</strong>.</span></p>
        <p className="m-0 flex gap-2"><Globe className="mt-0.5 size-4 shrink-0 text-ink" /><span>New to VivaWorkbench? At <span className="break-all font-mono text-[12px] text-ink">{joinLink()}</span> they enter the code and choose a password.</span></p>
      </div>
    </div>
  );
}

/** Make a link code: who it is for and what they can do here. */
const lifetimes: Array<{ days: LinkCodeDays; label: string }> = [{ days: 7, label: "7 days" }, { days: 30, label: "30 days" }, { days: 90, label: "90 days" }, { days: 365, label: "1 year" }, { days: null, label: "No end date" }];

function GiveAccess({ principal, emailReady, onClose }: { principal: Principal; emailReady: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const owner = principal.role === "owner" && !principal.customRoleId;
  const admin = !principal.customRoleId && (principal.role === "owner" || principal.role === "administrator");
  const choices = roleChoices.filter((choice) => (choice.role === "owner" ? owner : choice.role === "administrator" ? admin : true));
  const custom = useQuery({ queryKey: ["access", "roles"], queryFn: liveApi.customRoles, staleTime: 60_000, retry: false });
  const [pick, setPick] = useState<string>(choices.find((choice) => choice.role === "administrator")?.role ?? choices[0]?.role ?? "auditor");
  const [sendEmail, setSendEmail] = useState(true);
  const [days, setDays] = useState<LinkCodeDays>(7);
  const [issued, setIssued] = useState<IssuedLinkCode | null>(null);
  const [fault, setFault] = useState("");
  const create = useMutation({
    mutationFn: linkCodesApi.create,
    onSuccess: (next) => { setIssued(next); void queryClient.invalidateQueries({ queryKey: ["link-codes"] }); },
    onError: (cause) => setFault(problemText(cause, "The code could not be made. Try again.")),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setFault("");
    const form = new FormData(event.currentTarget);
    const email = form.get("email")?.toString().trim() ?? "";
    const note = form.get("note")?.toString().trim() || undefined;
    if (!/^\S+@\S+\.\S+$/.test(email)) { setFault("Enter the email they sign in with."); return; }
    const role: { role: Role } | { customRoleId: string } = pick.startsWith("custom:") ? { customRoleId: pick.slice(7) } : { role: pick as Role };
    create.mutate({ ...role, email, note, sendEmail, days });
  };
  return (
    <Modal title={issued ? "Link code ready" : `Give someone access to ${principal.organisation.name}`} icon={KeyRound} busy={create.isPending} onClose={onClose} onSubmit={issued ? undefined : submit}
      description={issued ? undefined : "For someone who already uses VivaWorkbench, such as the owner or a manager of your other business. They add this business to their sign-in and switch between the two."}
      footer={issued ? <button type="button" className="primary-button max-sm:min-h-11" onClick={onClose}>Done</button>
        : <><button type="button" className="secondary-button max-sm:min-h-11" onClick={onClose} disabled={create.isPending}>Cancel</button><button type="submit" className="primary-button max-sm:min-h-11" disabled={create.isPending}><KeyRound className="size-4" />{create.isPending ? "Making the code…" : "Make code"}</button></>}>
      {issued ? <LinkCodeShown issued={issued} organisation={principal.organisation.name} /> : (
        <div className="grid gap-4">
          <label className="grid gap-1.5 text-[13px] font-semibold text-ink">Their email<input name="email" type="email" required maxLength={254} autoFocus autoComplete="off" placeholder="The email they sign in to VivaWorkbench with" className="workspace-field" /><span className="text-[12px] font-normal text-muted">Only a sign-in with this email can use the code.</span></label>
          <fieldset className="m-0 grid gap-1.5 border-0 p-0">
            <legend className="mb-1.5 p-0 text-[13px] font-semibold text-ink">What they can do here</legend>
            <div role="radiogroup" aria-label="Role" className="grid gap-1.5 sm:grid-cols-2">
              {[...choices.map((choice) => ({ key: choice.role as string, label: choice.label, detail: choice.detail })), ...(custom.data ?? []).map((role) => ({ key: `custom:${role.id}`, label: role.name, detail: role.description || "A role your business made" }))].map((option) => { const on = pick === option.key; return (
                <button key={option.key} type="button" role="radio" aria-checked={on} onClick={() => setPick(option.key)} className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${on ? "border-brand-600 bg-[#f4f6f5]" : "border-line bg-white hover:border-[#c3ccc7]"}`}>
                  <span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border ${on ? "border-brand-600" : "border-[#c9d1cd]"}`}>{on && <span className="size-2 rounded-full bg-brand-600" />}</span>
                  <span className="min-w-0 leading-4"><strong className="block text-[13px] font-semibold text-ink">{option.label}</strong><span className="block truncate text-[11.5px] text-muted">{option.detail}</span></span>
                </button>
              ); })}
            </div>
            <span className="text-[12px] text-muted">Support workers get the shift app from their Workforce profile instead.</span>
          </fieldset>
          <fieldset className="m-0 grid gap-1.5 border-0 p-0">
            <legend className="mb-1.5 p-0 text-[13px] font-semibold text-ink">Code works for</legend>
            <div role="radiogroup" aria-label="Code works for" className="flex flex-wrap gap-1.5">
              {lifetimes.map((option) => { const on = days === option.days; return (
                <button key={option.label} type="button" role="radio" aria-checked={on} onClick={() => setDays(option.days)} className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${on ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white text-ink hover:border-[#c3ccc7]"}`}>{option.label}</button>
              ); })}
            </div>
            <span className="text-[12px] text-muted">{days === null ? "The code lasts until it is used or you cancel it." : "After that it stops working and you can make a new one."}</span>
          </fieldset>
          <label className="grid gap-1.5 text-[13px] font-semibold text-ink"><span>Note <span className="font-normal text-muted">(optional)</span></span><input name="note" maxLength={120} placeholder="e.g. Our Penrith office" className="workspace-field" /></label>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3.5"><input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-brand-600)]" checked={sendEmail} onChange={(event) => setSendEmail(event.target.checked)} /><span className="text-[13.5px] leading-5 text-copy"><strong className="block font-semibold text-ink">Email the code to them</strong>{emailReady ? "With how to use it." : "Email is not set up for your workspace yet; you'll see the code to pass on yourself."}</span></label>
          <p className="m-0 text-[12.5px] text-muted">The code works once. A new code for the same email replaces the last one.</p>
          {fault && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] font-medium text-danger">{fault}</p>}
        </div>
      )}
    </Modal>
  );
}

/**
 * Settings → Linked businesses. Every business on this sign-in, with a switch; a box to add one with a code from it; and,
 * for people who manage access, link codes that add this business to someone else's sign-in.
 */
export function LinkedBusinesses({ principal, Card }: { principal: Principal; Card: (props: { id: string; icon: typeof Link2; title: string; description: string; action?: ReactNode; children: ReactNode }) => ReactNode }) {
  const queryClient = useQueryClient();
  const manage = can(principal, "access", "manage");
  const list = useQuery({ queryKey: ["workspaces"], queryFn: liveApi.workspaces, staleTime: 60_000 });
  const codes = useQuery({ queryKey: ["link-codes"], queryFn: linkCodesApi.list, enabled: can(principal, "access", "read"), retry: false });
  const [code, setCode] = useState("");
  const [fault, setFault] = useState("");
  const [giving, setGiving] = useState(false);
  const [allCodes, setAllCodes] = useState(false);
  const [leaving, setLeaving] = useState<{ id: string; name: string } | null>(null);
  const [combining, setCombining] = useState(false);
  const enter = (next: Principal, message: string) => { void queryClient.cancelQueries(); queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" }); queryClient.setQueryData(["me"], next); notify(message); };
  const change = useMutation({ mutationFn: liveApi.switchWorkspace, onSuccess: (next) => enter(next, `You are now in ${next.organisation.name}.`) });
  const redeem = useMutation({
    mutationFn: (value: string) => accessCodeApi.redeem(value),
    onSuccess: (next) => { setCode(""); enter(next, next.alreadyMember ? `You already had access to ${next.organisation.name}. You are now in it.` : `${next.organisation.name} is linked to your sign-in. You are now in it.`); },
    onError: (cause) => setFault(problemText(cause, "That did not work. Try again.")),
  });
  const cancel = useMutation({ mutationFn: linkCodesApi.cancel, onSuccess: () => { notify("Code cancelled. It no longer works."); void queryClient.invalidateQueries({ queryKey: ["link-codes"] }); }, onError: (cause) => notify(problemText(cause, "The code could not be cancelled.")) });
  const businesses = list.data?.workspaces ?? [];
  const signIn = list.data?.linkedThrough ?? principal.email;
  const recent = codes.data?.data ?? [];

  return (
    <Card id="businesses" icon={Link2} title="Linked businesses" description={`Businesses you open with one sign-in (${signIn}). Their records are kept separate.`}
      action={manage && !codes.isError ? <button className="secondary-button" onClick={() => setGiving(true)}><Plus size={15} />Give access</button> : undefined}>
      <div className="grid gap-4">
        <Section title="Your businesses">
          {list.isLoading ? <Skeleton className="h-16 rounded-xl" /> : (
            <ul className="m-0 grid list-none gap-2 p-0">{businesses.map((business) => { const current = business.id === principal.organisation.id; return (
              <li key={business.id} className={`grid items-center gap-3 rounded-xl border p-3 sm:grid-cols-[auto_1fr_auto] ${current ? "border-[#dfe4e1] bg-[#f4f6f5]" : "border-line bg-white"}`}>
                <span className="grid size-10 place-items-center rounded-lg bg-pine-900 text-[12px] font-semibold text-[#fff]">{initials(business.name)}</span>
                <div className="min-w-0 leading-5"><strong className="block truncate text-[14px] font-semibold text-ink">{business.name}</strong><span className="block truncate text-[12.5px] text-muted">{business.roleName ?? business.role.replace(/_/g, " ").replace(/^\w/, (letter) => letter.toUpperCase())}{business.contactEmail ? ` · ${business.contactEmail}` : ""}</span></div>
                <div className="flex flex-wrap items-center gap-2">
                  {current ? <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink"><Check size={14} />You are here</span> : <button className="secondary-button min-h-9!" disabled={change.isPending} onClick={() => change.mutate(business.id)}>{change.isPending && change.variables === business.id ? "Opening…" : "Open"}</button>}
                  {businesses.length > 1 && <button type="button" className="secondary-button min-h-9! px-2.5! text-[12.5px]! text-muted" title={`Leave ${business.name}`} onClick={() => setLeaving({ id: business.id, name: business.name })}><LogOut size={14} />Leave</button>}
                </div>
              </li>
            ); })}</ul>
          )}
        </Section>

        <Section title="Your link code" hint="Work for another business that uses VivaWorkbench? Give them your code and they add you, so one sign-in opens both.">
          <WorkerLinkCode />
        </Section>

        <Section title="Add a business with a code" hint="Got a code from another business? It is added to your sign-in and opened.">
          <form className="flex flex-wrap items-start gap-2" onSubmit={(event) => { event.preventDefault(); setFault(""); if (code.replace(/-/g, "").length < 10) { setFault("Codes have 10 letters and numbers, like 7KQ4-M9XP-2H."); return; } redeem.mutate(code); }}>
            <input value={code} onChange={(event) => { setCode(shapeCode(event.target.value)); setFault(""); }} placeholder="XXXX-XXXX-XX" autoComplete="one-time-code" spellCheck={false} aria-label="Access code from the business" className="workspace-field min-w-0 flex-1 font-mono tracking-[.1em] uppercase sm:max-w-[240px]" />
            <button className="primary-button" disabled={redeem.isPending}>{redeem.isPending ? "Adding…" : "Add business"}</button>
          </form>
          {fault && <p role="alert" className="m-0 text-[12.5px] font-medium text-danger">{fault}</p>}
        </Section>

        <Section title="Combine sign-ins" hint="Ended up with two sign-ins, such as a different email for each business? Fold the other one into this one."
          action={<button type="button" className="secondary-button min-h-9!" onClick={() => setCombining(true)}><Combine size={15} />Combine sign-ins</button>}>
          {null}
        </Section>

        {codes.isSuccess && (
          <Section title={`Access to ${principal.organisation.name}`} hint={recent.length ? "Codes made in the last 30 days. Each works once, for the email it was made for." : "Link this business to someone else's sign-in, such as the owner of your other business."}
            action={manage && !recent.length ? <button type="button" className="secondary-button min-h-9!" onClick={() => setGiving(true)}><KeyRound size={15} />Make a link code</button> : undefined}>
            {recent.length > 0 && (
              <ul className="m-0 grid list-none gap-1.5 p-0">{(allCodes ? recent : recent.slice(0, 5)).map((item) => { const look = stateLook[item.state]; return (
                <li key={item.id} className="grid items-center gap-x-3 gap-y-1 rounded-xl border border-line px-3 py-2.5 sm:grid-cols-[1fr_auto_auto]">
                  <div className="min-w-0 leading-5"><strong className="block truncate text-[13.5px] font-semibold text-ink">{item.email}</strong><span className="block truncate text-[12px] text-muted">{item.roleName}{item.note ? ` · ${item.note}` : ""} · {item.state === "used" && item.usedAt ? `joined ${shortDay.format(new Date(item.usedAt))}` : item.state === "waiting" ? (item.expiresAt ? `works until ${shortDay.format(new Date(item.expiresAt))}` : "no end date") : `made ${shortDay.format(new Date(item.createdAt))}`}{item.madeBy ? ` · made by ${item.madeBy}` : ""}</span></div>
                  <span className="text-[12px] font-semibold" style={{ color: look.colour }}>{look.label}</span>
                  {manage && item.state === "waiting" ? <button type="button" className="secondary-button min-h-8! px-2.5! text-[12.5px]!" disabled={cancel.isPending} onClick={() => cancel.mutate(item.id)}><X size={14} />Cancel</button> : <span className="max-sm:hidden" />}
                </li>
              ); })}</ul>
            )}
            {recent.length > 5 && <button type="button" className="w-fit border-0 bg-transparent p-0 text-[12.5px] font-semibold text-ink hover:underline" onClick={() => setAllCodes(!allCodes)}>{allCodes ? "Show fewer" : `Show all ${recent.length}`}</button>}
          </Section>
        )}
      </div>
      {leaving && <LeaveBusiness business={leaving} current={leaving.id === principal.organisation.id} onClose={() => setLeaving(null)}
        onLeft={(next) => { if (next) enter(next, `You left ${leaving.name}. You are now in ${next.organisation.name}.`); else { notify(`You left ${leaving.name}.`); void queryClient.invalidateQueries({ queryKey: ["workspaces"] }); } }} />}
      {combining && <CombineSignIns principal={principal} onClose={() => setCombining(false)} />}
      {giving && <GiveAccess principal={principal} emailReady={codes.data?.meta.emailReady ?? false} onClose={() => setGiving(false)} />}
    </Card>
  );
}
