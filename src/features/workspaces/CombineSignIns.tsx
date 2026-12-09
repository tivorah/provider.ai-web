import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, CircleAlert, Combine, MailCheck } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { ApiError, signInMergeApi, type MergePreview } from "../../liveApi";
import type { Principal } from "../../types";
import { Modal } from "../access/live/shared";

const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
const problemText = (cause: unknown, fallback: string) => (cause instanceof ApiError ? (cause.status === 429 && !cause.message ? "Too many tries. Wait a while and try again." : cause.message) : fallback);
const timeOnly = new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit" });
const alertBox = "m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] font-medium text-danger";

type Step = { at: "who" } | { at: "code"; id: string; email: string; resendAt: number } | { at: "check"; id: string; preview: MergePreview } | { at: "done"; preview: MergePreview };

/**
 * Combine sign-ins: fold a second sign-in (another email) into this one. Its password, then a code emailed to it,
 * prove it is theirs; they see every business that moves and confirm. The other sign-in then stops working.
 */
export function CombineSignIns({ principal, onClose }: { principal: Principal; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<Step>({ at: "who" });
  const [fault, setFault] = useState("");
  const [code, setCode] = useState("");
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (step.at !== "code") return; const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, [step.at]);
  const fail = (fallback: string) => (cause: unknown) => {
    if (cause instanceof ApiError && cause.code === "MERGE_EXPIRED") { setStep({ at: "who" }); setCode(""); }
    setFault(problemText(cause, fallback));
  };

  const start = useMutation({ mutationFn: signInMergeApi.start, onSuccess: (started) => { setFault(""); setStep({ at: "code", id: started.id, email: started.email, resendAt: Date.now() + started.resendAfter * 1000 }); }, onError: fail("That did not work. Try again.") });
  const resend = useMutation({ mutationFn: (id: string) => signInMergeApi.resend(id), onSuccess: (next) => { setFault(""); if (step.at === "code") setStep({ ...step, resendAt: Date.now() + next.resendAfter * 1000 }); notify("A new code is on its way."); }, onError: fail("A new code could not be sent.") });
  const verify = useMutation({ mutationFn: ({ id, value }: { id: string; value: string }) => signInMergeApi.verify(id, value), onSuccess: (preview, input) => { setFault(""); setStep({ at: "check", id: input.id, preview }); }, onError: fail("That did not work. Try again.") });
  const confirm = useMutation({
    mutationFn: (id: string) => signInMergeApi.confirm(id),
    onSuccess: () => {
      if (step.at !== "check") return;
      setFault(""); setStep({ at: "done", preview: step.preview });
      void queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      void queryClient.invalidateQueries({ queryKey: ["me"] });
    },
    onError: fail("The sign-ins could not be combined. Nothing was changed."),
  });
  const busy = start.isPending || resend.isPending || verify.isPending || confirm.isPending;

  const submitWho = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setFault("");
    const form = new FormData(event.currentTarget);
    const email = form.get("email")?.toString().trim() ?? "";
    const password = form.get("password")?.toString() ?? "";
    if (!/^\S+@\S+\.\S+$/.test(email) || !password) { setFault("Enter the other sign-in's email and password."); return; }
    if (email.toLowerCase() === principal.email.toLowerCase()) { setFault("That is the sign-in you are using now. Enter the other one."); return; }
    start.mutate({ email, password });
  };
  const submitCode = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setFault("");
    if (step.at !== "code") return;
    const value = code.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(value)) { setFault("Enter the 6-digit code from the email."); return; }
    verify.mutate({ id: step.id, value });
  };

  if (step.at === "done") {
    const moved = step.preview.businesses.filter((item) => item.outcome === "moves");
    return (
      <Modal title="Sign-ins combined" icon={Check} onClose={onClose} footer={<button type="button" className="primary-button max-sm:min-h-11" onClick={onClose}>Done</button>}>
        <div className="grid gap-3 text-[13.5px] leading-5 text-copy">
          <p className="m-0">{step.preview.other.email} is now part of this sign-in. From now on, sign in with <strong className="font-semibold text-ink">{principal.email}</strong>. The other email and its password no longer work.</p>
          {moved.length > 0 && <p className="m-0">{moved.map((item) => item.name).join(", ")} {moved.length === 1 ? "is" : "are"} now in your list of businesses.</p>}
          <p className="m-0 text-[12.5px] text-muted">We emailed both addresses to say this happened.</p>
        </div>
      </Modal>
    );
  }

  if (step.at === "check") {
    const { preview } = step;
    const blocked = preview.blocks.length > 0;
    return (
      <Modal title={blocked ? "These sign-ins can't be combined yet" : "Check what moves"} icon={Combine} busy={busy} onClose={onClose} width="max-w-[600px]"
        description={blocked ? undefined : `Everything on ${preview.other.email} moves to ${principal.email}. Confirm by ${timeOnly.format(new Date(preview.confirmBy))}.`}
        footer={blocked ? <button type="button" className="primary-button max-sm:min-h-11" onClick={onClose}>Close</button>
          : <><button type="button" className="secondary-button max-sm:min-h-11" onClick={onClose} disabled={busy}>Cancel</button><button type="button" className="primary-button max-sm:min-h-11" disabled={busy} onClick={() => { setFault(""); confirm.mutate(step.id); }}><Combine className="size-4" />{confirm.isPending ? "Combining…" : "Combine sign-ins"}</button></>}>
        <div className="grid gap-4 text-[13.5px] leading-5 text-copy">
          {blocked ? preview.blocks.map((block) => <p key={block.code} className="m-0 flex gap-2 rounded-xl border border-[#f0d9a8] bg-[#fdf7e9] p-3 text-[13px] text-[#6b5110]"><CircleAlert className="mt-0.5 size-4 shrink-0" />{block.message}</p>) : (
            <>
              <ul className="m-0 grid list-none gap-1.5 p-0">
                {preview.businesses.map((business) => (
                  <li key={business.id} className="grid gap-x-3 gap-y-0.5 rounded-xl border border-line px-3 py-2.5 sm:grid-cols-[1fr_auto]">
                    <div className="min-w-0 leading-5"><strong className="block truncate text-[13.5px] font-semibold text-ink">{business.name}</strong>
                      <span className="block text-[12px] text-muted">{business.outcome === "moves" ? `Added to this sign-in as ${business.role}` : `Already on both: you keep ${business.role}`}{business.switchedOff ? ". This business has switched your access off, and it stays off" : ""}</span></div>
                    <span className="inline-flex items-center gap-1 self-center text-[12px] font-semibold text-ink">{business.outcome === "moves" ? <><ArrowRight size={13} />Moves</> : <><Check size={13} />Kept</>}</span>
                  </li>
                ))}
              </ul>
              <p className="m-0 rounded-xl bg-canvas p-3 text-[13px]">Shifts, notes, timesheets, pay and tasks go with them{preview.records ? `, and ${preview.records === 1 ? "your Workforce record is" : `your ${preview.records} Workforce records are`} tied to this sign-in` : ""}. Nothing is deleted.</p>
              <p className="m-0 text-[12.5px] text-muted">After this, {preview.other.email} and its password stop working. This can't be undone.</p>
            </>
          )}
          {fault && <p role="alert" className={alertBox}>{fault}</p>}
        </div>
      </Modal>
    );
  }

  if (step.at === "code") {
    const wait = Math.max(0, Math.ceil((step.resendAt - now) / 1000));
    return (
      <Modal title="Enter the code" icon={MailCheck} busy={busy} onClose={onClose} onSubmit={submitCode} description={`We emailed a 6-digit code to ${step.email}. It works for 10 minutes.`}
        footer={<><button type="button" className="secondary-button max-sm:min-h-11" onClick={onClose} disabled={busy}>Cancel</button><button type="submit" className="primary-button max-sm:min-h-11" disabled={busy}>{verify.isPending ? "Checking…" : "Continue"}</button></>}>
        <div className="grid gap-3">
          <input value={code} onChange={(event) => { setCode(event.target.value.replace(/[^\d\s]/g, "").slice(0, 7)); setFault(""); }} inputMode="numeric" autoComplete="one-time-code" autoFocus placeholder="123 456" aria-label="Code from the email" className="workspace-field max-w-[200px] font-mono text-[18px] tracking-[.2em]" />
          <button type="button" className="w-fit border-0 bg-transparent p-0 text-[12.5px] font-semibold text-ink hover:underline disabled:text-muted disabled:no-underline" disabled={wait > 0 || busy} onClick={() => resend.mutate(step.id)}>{wait > 0 ? `Send a new code in ${wait}s` : resend.isPending ? "Sending…" : "Send a new code"}</button>
          {fault && <p role="alert" className={alertBox}>{fault}</p>}
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="Combine sign-ins" icon={Combine} busy={busy} onClose={onClose} onSubmit={submitWho}
      description={`Have a second sign-in with another email? Move its businesses into ${principal.email} so one sign-in opens them all.`}
      footer={<><button type="button" className="secondary-button max-sm:min-h-11" onClick={onClose} disabled={busy}>Cancel</button><button type="submit" className="primary-button max-sm:min-h-11" disabled={busy}>{start.isPending ? "Checking…" : "Continue"}</button></>}>
      <div className="grid gap-4">
        <label className="grid gap-1.5 text-[13px] font-semibold text-ink">The other sign-in's email<input name="email" type="email" required maxLength={254} autoFocus autoComplete="off" className="workspace-field" /></label>
        <label className="grid gap-1.5 text-[13px] font-semibold text-ink">Its password<input name="password" type="password" required maxLength={128} autoComplete="off" className="workspace-field" /></label>
        <p className="m-0 rounded-xl bg-canvas p-3 text-[13px] leading-5 text-copy">We'll email a code to that address to check it is yours. Then you'll see what moves before anything changes. You keep signing in with <strong className="font-semibold text-ink">{principal.email}</strong>.</p>
        {fault && <p role="alert" className={alertBox}>{fault}</p>}
      </div>
    </Modal>
  );
}
