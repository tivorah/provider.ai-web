import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Tip } from "../../components/Tip";
import { Check, Copy, Globe, KeyRound, MailCheck, MailWarning, Power, RefreshCw, Smartphone, X } from "lucide-react";
import { useState } from "react";
import { Skeleton } from "../../components/Skeleton";
import { ApiError, appAccessApi, type AppAccessState, type AppAccessStatus, type IssuedAccessCode } from "../../liveApi";
import { Modal } from "../access/live/shared";

const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
const problem = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);
const when = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const dayOnly = new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "long" });
export const joinLink = () => `${window.location.origin}${window.location.pathname}#/join`;

/** How each state reads, as coloured text. */
export const accessLook: Record<AppAccessState, { label: string; colour: string; means: string }> = {
  active: { label: "Signs in", colour: "#16815e", means: "They have set up their sign-in and can see their shifts, notes and pay in the app and on the web." },
  invited: { label: "Code sent", colour: "var(--color-ink)", means: "They have an access code but have not used it yet. Each code works once, for 7 days." },
  off: { label: "Switched off", colour: "#c44d63", means: "Their sign-in is switched off for your business. Other businesses they work for are not affected." },
  none: { label: "Not set up", colour: "#7b857f", means: "They cannot use the app yet. Give them app access from their profile." },
};

/** The small marker on the Workforce list. */
export function AppAccessBadge({ state }: { state?: AppAccessState }) {
  if (!state || state === "none") return null;
  const look = accessLook[state];
  return <Tip title={`App access: ${look.label.toLowerCase()}`} text={look.means}><span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold" style={{ color: look.colour }}><Smartphone className="size-3" />{state === "active" ? "App" : look.label}</span></Tip>;
}

/** The code, big, with copy, and what the person does with it. */
function CodeShown({ issued, name, email }: { issued: IssuedAccessCode; name: string; email: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(issued.code); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { notify(`Access code: ${issued.code}`); } };
  const emailLine = { sent: { icon: MailCheck, tone: "text-[#16815e]", text: `Emailed to ${issued.sentTo ?? email}.` }, skipped: { icon: MailWarning, tone: "text-muted", text: "Not emailed. Give it to them yourself." }, not_set_up: { icon: MailWarning, tone: "text-[#8a6a12]", text: "Email is not set up for your workspace yet, so it was not sent. Give it to them yourself." }, failed: { icon: MailWarning, tone: "text-[#c44d63]", text: "The email could not be sent. Give it to them yourself, or try a new code later." } }[issued.emailed];
  return (
    <div className="grid gap-4">
      <div className="pop-in grid justify-items-center gap-2 rounded-2xl border border-[#dfe4e1] bg-[#fafbfa] px-4 py-6 text-center">
        <span className="text-[12px] font-semibold uppercase tracking-[.08em] text-ink">Access code for {name}</span>
        <strong className="select-all font-mono text-[30px] font-bold tracking-[.08em] text-ink">{issued.code}</strong>
        <button type="button" onClick={copy} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#dfe4e1] bg-white px-3 text-[12.5px] font-semibold text-ink transition-colors hover:bg-[#f4f6f5]">{copied ? <><Check className="size-4" />Copied</> : <><Copy className="size-4" />Copy code</>}</button>
        <span className="text-[12px] text-muted">Works once, until {dayOnly.format(new Date(issued.expiresAt))}</span>
      </div>
      <p className={`m-0 flex items-start gap-2 text-[13px] leading-5 ${emailLine.tone}`}><emailLine.icon className="mt-0.5 size-4 shrink-0" />{emailLine.text}</p>
      <div className="grid gap-2 rounded-xl bg-canvas p-3.5 text-[13px] leading-5 text-copy">
        <strong className="text-[12px] font-semibold uppercase tracking-[.05em] text-muted">How they use it</strong>
        <p className="m-0 flex gap-2"><Smartphone className="mt-0.5 size-4 shrink-0 text-ink" /><span>In the VivaWorkbench shift app, tap <strong className="font-semibold text-ink">I have an access code</strong>, enter it and choose a password.</span></p>
        <p className="m-0 flex gap-2"><Globe className="mt-0.5 size-4 shrink-0 text-ink" /><span>Or on the web at <span className="break-all font-mono text-[12px] text-ink">{joinLink()}</span></span></p>
        <p className="m-0 text-[12.5px] text-muted">Already use VivaWorkbench for another business? They sign in as usual and add yours with the code. One sign-in works for up to 4 businesses.</p>
      </div>
    </div>
  );
}

/** "App access" on a person's profile: where they stand, and the buttons to change it. */
export function AppAccessCard({ employeeId }: { employeeId: string }) {
  const queryClient = useQueryClient();
  const status = useQuery({ queryKey: ["app-access", employeeId], queryFn: () => appAccessApi.status(employeeId), retry: false });
  const [issued, setIssued] = useState<IssuedAccessCode | null>(null);
  const [giving, setGiving] = useState(false);
  const [sendEmail, setSendEmail] = useState(true);
  const [fault, setFault] = useState("");
  const refresh = (next?: AppAccessStatus) => { if (next) queryClient.setQueryData(["app-access", employeeId], next); else void queryClient.invalidateQueries({ queryKey: ["app-access", employeeId] }); void queryClient.invalidateQueries({ queryKey: ["app-access-states"] }); };
  const issue = useMutation({ mutationFn: () => appAccessApi.issue(employeeId, sendEmail), onMutate: () => setFault(""), onSuccess: (result) => { setIssued(result); refresh(); }, onError: (cause) => setFault(problem(cause, "The code could not be created. Try again.")) });
  const cancel = useMutation({ mutationFn: () => appAccessApi.cancelCode(employeeId), onSuccess: () => { refresh(); notify("Code cancelled. It no longer works."); }, onError: (cause) => notify(problem(cause, "Could not cancel the code.")) });
  const toggle = useMutation({ mutationFn: (on: boolean) => appAccessApi.switchAccess(employeeId, on), onSuccess: (next, on) => { refresh(next); notify(on ? `${next.employee.firstName} can sign in again.` : `${next.employee.firstName}'s access is switched off for your business. Any other business they work for is not affected.`); }, onError: (cause) => notify(problem(cause, "That did not work. Try again.")) });
  const data = status.data;

  if (status.isLoading) return <section className="rounded-2xl border border-line p-4"><Skeleton className="h-5 w-32" /><Skeleton className="mt-3 h-4 w-2/3" /><Skeleton className="mt-4 h-9 w-40 rounded-lg" /></section>;
  if (status.isError || !data) {
    const code = status.error instanceof ApiError ? status.error.code : "";
    return <section className="rounded-2xl border border-line p-4 text-[13px] text-muted"><strong className="mb-1 flex items-center gap-2 text-[14px] font-semibold text-ink"><Smartphone className="size-4 text-ink" />App access</strong>{code === "DATABASE_UPDATE_NEEDED" ? "App access needs a database update first." : code === "FORBIDDEN" ? "You can't see app access." : problem(status.error, "App access could not be loaded.")}</section>;
  }
  const look = accessLook[data.state];
  const protectedReason = data.account?.protected;
  return (
    <section className="rounded-2xl border border-line p-4" aria-label="App access">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 flex items-center gap-2 text-[14px] font-semibold text-ink"><Smartphone className="size-4 text-ink" />App access</h3>
        <span className="text-[12.5px] font-semibold" style={{ color: look.colour }}>{look.label}</span>
      </div>
      <p className="m-0 mt-1.5 text-[13px] leading-5 text-copy">
        {data.state === "active" ? <>Signs in to the shift app and the web as <strong className="font-semibold text-ink">{data.account?.email}</strong>. {data.account?.lastLoginAt ? `Last signed in ${when.format(new Date(data.account.lastLoginAt))}.` : "Has not signed in yet."}</>
          : data.state === "invited" ? <>An access code was created {when.format(new Date(data.code!.createdAt))}. It works until {dayOnly.format(new Date(data.code!.expiresAt))}.</>
          : data.state === "off" ? <>Their sign-in is switched off for your business, so they can't see its shifts. Other businesses they work for are not affected.</>
          : <>They can't see their shifts, timesheets or payslips yet. Give them an access code and they set up their own password.</>}
      </p>
      {protectedReason && <p className="m-0 mt-2 rounded-lg bg-canvas px-3 py-2 text-[12.5px] text-muted">{protectedReason}</p>}
      {data.canManage && !protectedReason && (
        <div className="mt-3 flex flex-wrap gap-2">
          {(data.state === "none" || data.state === "invited") && <button type="button" className="primary-button" disabled={data.employee.status === "terminated"} onClick={() => { setIssued(null); setFault(""); setSendEmail(true); setGiving(true); }}>{data.state === "invited" ? <><RefreshCw className="size-4" />New code</> : <><KeyRound className="size-4" />Give app access</>}</button>}
          {data.state === "invited" && <button type="button" className="secondary-button" disabled={cancel.isPending} onClick={() => cancel.mutate()}><X className="size-4" />{cancel.isPending ? "Cancelling…" : "Cancel code"}</button>}
          {data.state === "active" && <button type="button" className="secondary-button text-danger" disabled={toggle.isPending} onClick={() => toggle.mutate(false)}><Power className="size-4" />{toggle.isPending ? "Switching off…" : "Switch off"}</button>}
          {data.state === "off" && <button type="button" className="secondary-button" disabled={toggle.isPending} onClick={() => toggle.mutate(true)}><Power className="size-4" />{toggle.isPending ? "Switching on…" : "Switch on"}</button>}
        </div>
      )}
      {data.employee.status === "terminated" && data.canManage && data.state !== "active" && <p className="m-0 mt-2 text-[12.5px] text-muted">They are marked as left. Bring them back first to give them access.</p>}

      {giving && (
        <Modal title={issued ? "Access code ready" : `Give ${data.employee.firstName} the shift app`} description={issued ? undefined : "They get a one-time code to set up their own sign-in. A new code replaces any earlier one."} icon={KeyRound} busy={issue.isPending} onClose={() => setGiving(false)}
          footer={issued ? <button type="button" className="primary-button max-sm:min-h-11" onClick={() => setGiving(false)}>Done</button>
            : <><button type="button" className="secondary-button max-sm:min-h-11" onClick={() => setGiving(false)} disabled={issue.isPending}>Cancel</button><button type="button" className="primary-button max-sm:min-h-11" disabled={issue.isPending} onClick={() => issue.mutate()}><KeyRound className="size-4" />{issue.isPending ? "Creating…" : "Create code"}</button></>}>
          {issued ? <CodeShown issued={issued} name={data.employee.firstName} email={data.employee.email} /> : <>
            <div className="grid gap-1 rounded-xl bg-canvas p-3.5 text-[13px] leading-5 text-copy">
              <span>Their sign-in will use <strong className="font-semibold text-ink">{data.employee.email}</strong>.</span>
              <span className="text-muted">They will see their shifts, write notes, report incidents, and see their timesheets and payslips. They will not see anyone else's.</span>
            </div>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3.5"><input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-brand-600)]" checked={sendEmail} onChange={(event) => setSendEmail(event.target.checked)} /><span className="text-[13.5px] leading-5 text-copy"><strong className="block font-semibold text-ink">Email the code to them</strong>{data.emailReady ? `Sent to ${data.employee.email}, with how to use it.` : "Email is not set up for your workspace yet; you'll see the code to pass on yourself."}</span></label>
            {fault && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] font-medium text-danger">{fault}</p>}
          </>}
        </Modal>
      )}
    </section>
  );
}
