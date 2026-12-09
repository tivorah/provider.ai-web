import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, KeyRound, LogOut, RefreshCw, UsersRound, X } from "lucide-react";
import { useState } from "react";
import { Skeleton } from "../../components/Skeleton";
import { ApiError, workerLinksApi } from "../../liveApi";
import type { Principal } from "../../types";
import { dangerButton, Modal } from "../access/live/shared";

const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
const problemText = (cause: unknown, fallback: string) => (cause instanceof ApiError ? (cause.status === 429 ? "Too many tries. Wait a while and try again." : cause.message) : fallback);
const day = new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "long" });
const shortDay = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short" });

/**
 * Your link code: for someone who works for another business that uses VivaWorkbench. They give the business this code;
 * the business enters it in Workforce and confirms who they are, and then it opens with this sign-in.
 */
export function WorkerLinkCode() {
  const queryClient = useQueryClient();
  const mine = useQuery({ queryKey: ["worker-link-code"], queryFn: workerLinksApi.mine, retry: false });
  const [shown, setShown] = useState<{ code: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const make = useMutation({
    mutationFn: workerLinksApi.make,
    onSuccess: (next) => { setShown(next); setCopied(false); void queryClient.invalidateQueries({ queryKey: ["worker-link-code"] }); },
    onError: (cause) => notify(problemText(cause, "The code could not be made. Try again.")),
  });
  const cancel = useMutation({
    mutationFn: workerLinksApi.cancel,
    onSuccess: () => { setShown(null); notify("Code cancelled. It no longer works."); void queryClient.invalidateQueries({ queryKey: ["worker-link-code"] }); },
    onError: (cause) => notify(problemText(cause, "The code could not be cancelled.")),
  });
  const copy = async () => { if (!shown) return; try { await navigator.clipboard.writeText(shown.code); setCopied(true); window.setTimeout(() => setCopied(false), 1800); } catch { notify(`Your link code: ${shown.code}`); } };

  if (mine.isLoading) return <Skeleton className="h-14 rounded-xl" />;
  if (mine.isError) return <p className="m-0 text-[12.5px] text-muted">{problemText(mine.error, "Link codes are not available right now.")}</p>;
  const waiting = mine.data?.waiting;
  const days = mine.data?.days ?? 7;

  return (
    <div className="grid gap-3">
      {shown ? (
        <div className="pop-in grid justify-items-center gap-2 rounded-2xl border border-[#dfe4e1] bg-[#fafbfa] px-4 py-5 text-center">
          <span className="text-[12px] font-semibold uppercase tracking-[.08em] text-ink">Your link code</span>
          <strong className="select-all font-mono text-[28px] font-bold tracking-[.08em] text-ink">{shown.code}</strong>
          <button type="button" onClick={copy} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#dfe4e1] bg-white px-3 text-[12.5px] font-semibold text-ink transition-colors hover:bg-[#f4f6f5]">{copied ? <><Check className="size-4" />Copied</> : <><Copy className="size-4" />Copy code</>}</button>
          <span className="text-[12px] text-muted">Works once, until {day.format(new Date(shown.expiresAt))}. You won't see it again after you leave this page.</span>
        </div>
      ) : waiting ? (
        <p className="m-0 rounded-xl border border-line px-3 py-2.5 text-[13px] leading-5 text-copy">A code you made on {shortDay.format(new Date(waiting.createdAt))} is waiting to be used. It works until {shortDay.format(new Date(waiting.expiresAt))}. Lost it? Make a new one: the old one stops working.</p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={shown || waiting ? "secondary-button" : "primary-button"} disabled={make.isPending} onClick={() => make.mutate()}>
          {shown || waiting ? <RefreshCw size={15} /> : <KeyRound size={15} />}{make.isPending ? "Making…" : shown || waiting ? "New code" : "Get my link code"}
        </button>
        {(shown || waiting) && <button type="button" className="secondary-button" disabled={cancel.isPending} onClick={() => cancel.mutate()}><X size={15} />{cancel.isPending ? "Cancelling…" : "Cancel code"}</button>}
      </div>
      <ol className="m-0 grid gap-1 pl-5 text-[12.5px] leading-5 text-muted">
        <li>Give the code to the other business, by message or in person.</li>
        <li>They enter it in <strong className="font-semibold text-ink">Workforce → Add a worker by code</strong>, see your name and a hidden version of your email, and confirm who you are.</li>
        <li>Their business then opens with this sign-in. Each code works once, for {days} days. Each business sees only its own records.</li>
      </ol>
    </div>
  );
}

/** Ask before leaving a business: access there ends, its records stay, and the business is told. */
export function LeaveBusiness({ business, current, onClose, onLeft }: { business: { id: string; name: string }; current: boolean; onClose: () => void; onLeft: (next?: Principal) => void }) {
  const [fault, setFault] = useState("");
  const leave = useMutation({
    mutationFn: () => workerLinksApi.leave(business.id),
    onSuccess: (result) => { onLeft(result.next); onClose(); },
    onError: (cause) => setFault(problemText(cause, "That did not work. Try again.")),
  });
  return (
    <Modal title={`Leave ${business.name}?`} icon={LogOut} tone="danger" busy={leave.isPending} onClose={onClose}
      footer={<><button type="button" className="secondary-button max-sm:min-h-11" onClick={onClose} disabled={leave.isPending}>Stay</button><button type="button" className={dangerButton} disabled={leave.isPending} onClick={() => { setFault(""); leave.mutate(); }}><LogOut className="size-4" />{leave.isPending ? "Leaving…" : "Leave business"}</button></>}>
      <div className="grid gap-3 text-[13.5px] leading-5 text-copy">
        <p className="m-0">You will no longer see {business.name}'s shifts, notes or pay with this sign-in. Shift offers waiting on you there are withdrawn.</p>
        <p className="m-0 flex gap-2 rounded-xl bg-canvas p-3 text-[13px]"><UsersRound className="mt-0.5 size-4 shrink-0 text-ink" /><span>{business.name} keeps your record, past shifts, notes and pay, and its owners are told you left. To come back, they can give you a new code.</span></p>
        {current && <p className="m-0 text-[12.5px] text-muted">You're in {business.name} now, so your next business opens instead.</p>}
        {fault && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] font-medium text-danger">{fault}</p>}
      </div>
    </Modal>
  );
}
