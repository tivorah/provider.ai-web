import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, MailCheck, RotateCw } from "lucide-react";
import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { liveApi, type TwoStepChallenge } from "../../liveApi";
import type { Principal } from "../../types";

const LENGTH = 6;

/** Second step of sign-in: the six-digit code emailed after the password. */
export function TwoStepForm({ challenge, onSignedIn, onRestart }: { challenge: TwoStepChallenge; onSignedIn: (principal: Principal) => void; onRestart: () => void }) {
  const [digits, setDigits] = useState<string[]>(() => Array(LENGTH).fill(""));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [wait, setWait] = useState(challenge.resendAfter);
  const [expired, setExpired] = useState(false);
  const boxes = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => { boxes.current[0]?.focus(); }, []);
  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  const verify = useMutation({
    mutationFn: (code: string) => liveApi.verifyLoginCode({ challengeId: challenge.challengeId, code }),
    onSuccess: onSignedIn,
    onError: (problem: Error & { code?: string; status?: number }) => {
      setError(problem.message);
      if (problem.code === "CODE_EXPIRED" || problem.code === "CODE_LOCKED") setExpired(true);
      setDigits(Array(LENGTH).fill(""));
      window.setTimeout(() => boxes.current[0]?.focus(), 0);
    },
  });
  const resend = useMutation({
    mutationFn: () => liveApi.resendLoginCode(challenge.challengeId),
    onSuccess: (result) => { setError(""); setNotice(`A new code is on its way to ${challenge.email}.`); setWait(result.resendAfter); setDigits(Array(LENGTH).fill("")); boxes.current[0]?.focus(); },
    onError: (problem: Error & { code?: string }) => { setNotice(""); setError(problem.message); if (problem.code === "CODE_EXPIRED" || problem.code === "RESEND_LIMIT") setExpired(true); },
  });

  const submit = (next: string[]) => {
    const code = next.join("");
    if (code.length === LENGTH && !verify.isPending) { setError(""); setNotice(""); verify.mutate(code); }
  };
  const fill = (start: number, text: string) => {
    const incoming = text.replace(/\D/g, "").slice(0, LENGTH - start).split("");
    if (!incoming.length) return;
    const next = [...digits];
    incoming.forEach((digit, offset) => { next[start + offset] = digit; });
    setDigits(next);
    boxes.current[Math.min(LENGTH - 1, start + incoming.length)]?.focus();
    submit(next);
  };
  const onKey = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace" && !digits[index] && index > 0) { event.preventDefault(); const next = [...digits]; next[index - 1] = ""; setDigits(next); boxes.current[index - 1]?.focus(); }
    if (event.key === "ArrowLeft" && index > 0) boxes.current[index - 1]?.focus();
    if (event.key === "ArrowRight" && index < LENGTH - 1) boxes.current[index + 1]?.focus();
  };
  const onPaste = (index: number, event: ClipboardEvent<HTMLInputElement>) => { event.preventDefault(); fill(index, event.clipboardData.getData("text")); };

  return (
    <div className="grid gap-6">
      <div className="flex items-start gap-3 rounded-2xl border border-[#dfe4e1] bg-[#fafbfa] p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-ink shadow-[0_1px_2px_rgba(20,22,26,.08)]"><MailCheck size={19} /></span>
        <p className="m-0 text-[13.5px] leading-5 text-copy">We emailed a 6-digit code to <strong className="font-semibold text-ink">{challenge.email}</strong>. It works for 10 minutes.</p>
      </div>
      <form onSubmit={(event) => { event.preventDefault(); submit(digits); }} className="grid gap-5">
        <fieldset disabled={expired || verify.isPending} className="m-0 border-0 p-0">
          <legend className="mb-2 text-sm font-medium text-ink">Sign-in code</legend>
          <div className="grid grid-cols-6 gap-2">
            {digits.map((digit, index) => (
              <input
                key={index}
                ref={(element) => { boxes.current[index] = element; }}
                value={digit}
                inputMode="numeric"
                autoComplete={index === 0 ? "one-time-code" : "off"}
                aria-label={`Digit ${index + 1} of ${LENGTH}`}
                maxLength={LENGTH}
                onChange={(event) => { const value = event.target.value.replace(/\D/g, ""); if (value.length > 1) return fill(index, value); const next = [...digits]; next[index] = value; setDigits(next); if (value && index < LENGTH - 1) boxes.current[index + 1]?.focus(); submit(next); }}
                onKeyDown={(event) => onKey(index, event)}
                onPaste={(event) => onPaste(index, event)}
                onFocus={(event) => event.target.select()}
                className={`workspace-field aspect-square! min-h-0! w-full p-0! text-center text-[24px]! font-semibold tabular-nums transition-colors ${digit ? "border-[#aab3ae]! bg-[#fafbfa]!" : ""}`}
              />
            ))}
          </div>
        </fieldset>
        {error && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-sm text-danger">{error}</p>}
        {notice && !error && <p role="status" className="m-0 rounded-lg border border-[#16815e]/20 bg-[#e3f5ec] p-3 text-sm text-[#16815e]">{notice}</p>}
        {expired
          ? <button type="button" onClick={onRestart} className="primary-button min-h-12! text-[15px]!">Sign in again<ArrowRight size={17} /></button>
          : <button type="submit" disabled={verify.isPending || digits.join("").length < LENGTH} className="primary-button min-h-12! text-[15px]!">{verify.isPending ? "Checking…" : "Verify and sign in"}<ArrowRight size={17} /></button>}
      </form>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <button type="button" onClick={onRestart} className="inline-flex items-center gap-1.5 border-0 bg-transparent p-0 text-muted hover:text-ink"><ArrowLeft size={15} />Use a different account</button>
        {!expired && (
          <button type="button" disabled={wait > 0 || resend.isPending} onClick={() => resend.mutate()} className="inline-flex items-center gap-1.5 border-0 bg-transparent p-0 font-semibold text-ink disabled:font-normal disabled:text-muted">
            <RotateCw size={14} className={resend.isPending ? "animate-spin" : ""} />{wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}
          </button>
        )}
      </div>
    </div>
  );
}
