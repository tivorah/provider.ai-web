import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, Eye, EyeOff, KeyRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Brand } from "../components/PublicShell";
import { ApiError, passwordApi } from "../liveApi";

/**
 * Public page (#/reset-password?token=…): the link from a "Forgot your password?" email. Choose a new password; every
 * other session for that sign-in ends, and the person signs in again with it.
 */
export function ResetPassword({ token, onHome }: { token: string; onHome: () => void }) {
  const queryClient = useQueryClient();
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [expired, setExpired] = useState(!token);
  const reset = useMutation({
    mutationFn: (password: string) => passwordApi.reset(token, password),
    // The session this browser had (if any) was ended with the others.
    onSuccess: () => { queryClient.setQueryData(["me"], null); },
    onError: (cause) => {
      if (cause instanceof ApiError && cause.code === "RESET_LINK_EXPIRED") setExpired(true);
      setError(cause instanceof ApiError ? (cause.status === 429 ? "Too many tries. Wait a few minutes and try again." : cause.message) : "That did not work. Check your connection and try again.");
    },
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    const form = new FormData(event.currentTarget);
    const password = form.get("password")?.toString() ?? "";
    if (password.length < 12) { setError("Use at least 12 characters."); return; }
    if (password !== form.get("confirm")?.toString()) { setError("The passwords don't match."); return; }
    reset.mutate(password);
  };
  const field = "workspace-field min-h-12! rounded-lg! text-[15px]!";
  const signIn = () => { history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/auth?mode=login`); window.dispatchEvent(new HashChangeEvent("hashchange")); };

  return <main className="grid min-h-dvh place-items-center bg-canvas p-4">
    <section className="w-full max-w-[440px] overflow-hidden rounded-2xl border border-line bg-white shadow-[0_24px_60px_-40px_rgba(31,37,50,.5)]">
      <header className="flex items-center border-b border-line px-6 py-4"><Brand onClick={onHome} /></header>
      <div className="grid gap-5 px-6 py-8 sm:px-8">
        <div className="grid justify-items-center gap-2 text-center">
          <span className="grid size-12 place-items-center rounded-xl bg-[#f4f6f5] text-ink">{reset.isSuccess ? <Check size={22} /> : <KeyRound size={22} />}</span>
          <h1 className="m-0 text-[26px]! font-medium! tracking-[-.03em]! text-ink">{reset.isSuccess ? "Password changed" : expired ? "This link has expired" : "Choose a new password"}</h1>
          <p className="m-0 text-[14.5px] leading-6 text-copy">{reset.isSuccess ? "You've been signed out on your other devices. Sign in with your new password." : expired ? "Reset links work once, for an hour. Ask for a new one from the sign-in page." : "At least 12 characters. A short sentence you'll remember works well."}</p>
        </div>
        {reset.isSuccess || expired ? (
          <button type="button" className="primary-button min-h-12! w-full justify-center rounded-lg! text-[15px]!" onClick={signIn}>{expired && !reset.isSuccess ? "Go to sign in" : "Sign in"}<ArrowRight size={17} /></button>
        ) : (
          <form onSubmit={submit} className="grid gap-4">
            <label className="grid gap-1.5 text-[13px] font-medium text-ink">New password<span className="relative"><input className={`${field} pr-14`} name="password" type={show ? "text" : "password"} required minLength={12} maxLength={128} autoFocus autoComplete="new-password" placeholder="At least 12 characters" /><button type="button" className="absolute right-1 top-0.5 grid size-11 place-items-center rounded-lg border-0 bg-transparent text-muted" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow(!show)}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></label>
            <label className="grid gap-1.5 text-[13px] font-medium text-ink">Type it again<input className={field} name="confirm" type={show ? "text" : "password"} required maxLength={128} autoComplete="new-password" /></label>
            {error && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-sm text-danger">{error}</p>}
            <button type="submit" disabled={reset.isPending} className="primary-button mt-1 min-h-12! w-full justify-center rounded-lg! text-[15px]!">{reset.isPending ? "Saving…" : "Save new password"}<ArrowRight size={17} /></button>
          </form>
        )}
        {expired && !reset.isSuccess && error && <p className="m-0 text-center text-[12.5px] text-muted">{error}</p>}
      </div>
    </section>
  </main>;
}
