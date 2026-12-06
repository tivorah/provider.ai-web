import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Building2, Check, Clock3, Eye, EyeOff, LinkIcon, ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Brand } from "../components/PublicShell";
import { Skeleton } from "../components/Skeleton";
import { ApiError, liveApi } from "../liveApi";
import type { Principal } from "../types";

const dateFormat = new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });

/** Public page behind an invitation link (#/invite?token=…): confirm the workspace and role, then set a name and password. */
export function AcceptInvitation({ token, signedInAs, onHome }: { token: string; signedInAs?: Principal | null; onHome: () => void }) {
  const queryClient = useQueryClient();
  const invitation = useQuery({ queryKey: ["invitation", token], queryFn: () => liveApi.invitation(token), enabled: Boolean(token), retry: false, staleTime: Infinity });
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const accept = useMutation({
    mutationFn: (input: { firstName: string; lastName: string; password: string }) => liveApi.acceptInvitation({ token, ...input }),
    onSuccess: (principal) => {
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
      queryClient.setQueryData(["me"], principal);
      void queryClient.invalidateQueries({ queryKey: ["me"] });
      history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/`);
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    },
    onError: (problem) => {
      if (problem instanceof ApiError && problem.code === "INVITATION_UNAVAILABLE") { void invitation.refetch(); return; }
      if (problem instanceof ApiError && problem.fields) setFieldErrors(Object.fromEntries(Object.entries(problem.fields).map(([key, messages]) => [key, messages.join(" ")])));
      setError(problem instanceof ApiError ? (problem.code === "EMAIL_EXISTS" ? "An account with this email already exists. Sign in instead, or ask your administrator." : problem.status === 429 ? "Too many attempts. Wait a minute and try again." : problem.message) : "We couldn’t create your account. Please try again.");
    },
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(""); setFieldErrors({});
    const data = Object.fromEntries(new FormData(event.currentTarget).entries()) as Record<string, string>;
    const problems: Record<string, string> = {};
    if (!data.firstName.trim()) problems.firstName = "Enter your first name.";
    if (!data.lastName.trim()) problems.lastName = "Enter your last name.";
    if (data.password.length < 12) problems.password = "Use at least 12 characters.";
    else if (data.password.length > 128) problems.password = "Use 128 characters or fewer.";
    if (data.password !== data.confirm) problems.confirm = "The passwords don’t match.";
    if (Object.keys(problems).length) return setFieldErrors(problems);
    accept.mutate({ firstName: data.firstName.trim(), lastName: data.lastName.trim(), password: data.password });
  };

  const unavailable = !token || (invitation.error instanceof ApiError && (invitation.error.status === 404 || invitation.error.code === "INVITATION_UNAVAILABLE"));
  const field = "workspace-field min-h-12!";
  const labelStyle = "grid gap-2 text-sm font-medium text-ink";
  const fieldError = (name: string) => fieldErrors[name] && <span role="alert" className="text-[12.5px] font-medium text-danger">{fieldErrors[name]}</span>;

  return <main className="grid min-h-dvh gap-4 bg-canvas p-4 lg:grid-cols-[minmax(360px,.62fr)_1fr]">
    <aside className="sage-dark relative isolate hidden flex-col justify-between overflow-hidden rounded-[22px] p-8 text-[#fff] lg:flex">
      <span className="grid size-11 place-items-center rounded-xl bg-[#fff]"><img src="/brand/vivaworkbench-mark-black-256.png" alt="" className="size-7 object-contain" /></span>
      <div>
        <p className="m-0 mb-4 inline-flex items-center gap-2 rounded-full bg-[#fff]/10 px-3 py-1 text-[12.5px] text-[#fff]/80"><span className="live-dot size-1.5 bg-accent-400" />You’ve been invited</p>
        <h2 className="max-w-[13ch] text-[clamp(30px,3vw,44px)]! font-semibold! leading-[1.05]! tracking-[-.04em]! [color:#fff]!">Join your team on VivaWorkbench.</h2>
        <ul className="m-0 mt-6 grid list-none gap-2.5 p-0 text-[14px] text-[#fff]/75">{["Your shifts and notes in one place", "Access set by your organisation", "Secure sign-in with your own password"].map((item) => <li className="flex items-center gap-2.5" key={item}><span className="grid size-5 place-items-center rounded-full bg-brand-500 text-[#fff]"><Check size={12} /></span>{item}</li>)}</ul>
      </div>
      <p className="m-0 border-t border-[#fff]/10 pt-5 text-[12px] text-[#fff]/45">© {new Date().getFullYear()} VivaWorkbench · Built around Australian care</p>
    </aside>
    <section className="flex flex-col rounded-[22px] border border-line bg-white">
      <header className="flex items-center justify-between border-b border-line px-6 py-4 sm:px-8"><Brand onClick={onHome} /></header>
      <div className="mx-auto my-auto w-full max-w-[440px] px-5 py-10 sm:px-6">
        {invitation.isLoading && token ? (
          <div role="status" aria-label="Checking your invitation" className="grid gap-4"><Skeleton className="h-9 w-64" /><Skeleton className="h-4 w-72" /><Skeleton className="mt-3 h-28 rounded-2xl" /><Skeleton className="h-12 rounded-lg" /><Skeleton className="h-12 rounded-lg" /><Skeleton className="h-12 rounded-lg" /></div>
        ) : unavailable ? (
          <div className="grid justify-items-center text-center">
            <span className="grid size-16 place-items-center rounded-full bg-[#fbf3d9] text-[#8a6a12]"><LinkIcon className="size-7" /></span>
            <h1 className="mt-5 text-[26px]! font-semibold! tracking-[-.03em]!">This invitation link can’t be used</h1>
            <p className="mt-3 text-[15px] leading-6 text-muted">It may have expired, already been accepted, or been revoked. Ask the person who invited you for a new link. If you already accepted it, just sign in.</p>
            <div className="mt-7 flex flex-wrap justify-center gap-2"><a className="primary-button min-h-12! px-5! no-underline" href="#/auth?mode=login">Sign in<ArrowRight size={16} /></a><button type="button" className="secondary-button min-h-12!" onClick={onHome}>Go to home page</button></div>
          </div>
        ) : invitation.isError || !invitation.data ? (
          <div role="alert" className="grid justify-items-center text-center"><h1 className="text-[24px]! font-semibold!">We couldn’t check your invitation</h1><p className="mt-3 text-muted">Check your connection and try again.</p><button className="primary-button mt-6 min-h-12!" onClick={() => invitation.refetch()}>Try again</button></div>
        ) : (
          <>
            <h1 className="text-[30px]! font-semibold! leading-tight! tracking-[-.035em]! text-ink">Join {invitation.data.organisationName}</h1>
            <p className="mb-6 mt-2 text-[15px] leading-6 text-muted">Set up your account to accept the invitation.</p>
            <dl className="stagger m-0 mb-6 grid gap-2 rounded-2xl border border-[#dfe4e1] bg-[#f4f6f5] p-4">
              <div className="flex items-center gap-3"><Building2 className="size-4 shrink-0 text-ink" /><dt className="sr-only">Organisation</dt><dd className="m-0 truncate text-[14px] font-semibold text-ink">{invitation.data.organisationName}</dd></div>
              <div className="flex items-center gap-3"><ShieldCheck className="size-4 shrink-0 text-ink" /><dt className="text-[13px] text-muted">Role</dt><dd className="m-0 rounded-full bg-brand-600 px-2.5 py-0.5 text-[12px] font-semibold text-white">{invitation.data.roleName}</dd></div>
              <div className="flex items-center gap-3"><Clock3 className="size-4 shrink-0 text-ink" /><dt className="text-[13px] text-muted">Expires</dt><dd className="m-0 text-[13px] text-copy">{dateFormat.format(new Date(invitation.data.expiresAt))}</dd></div>
            </dl>
            {signedInAs && <p className="mb-5 rounded-lg border border-line bg-[#f7f9f8] p-3 text-[13px] text-copy">You’re currently signed in as <strong className="font-semibold">{signedInAs.email}</strong>. Accepting signs you in as the invited account instead.</p>}
            <form onSubmit={submit} className="grid gap-4" noValidate>
              <label className={labelStyle}>Email<input className={`${field} bg-canvas! text-muted!`} value={invitation.data.email} readOnly aria-readonly="true" autoComplete="username" /></label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={labelStyle}>First name<input className={field} name="firstName" required maxLength={80} autoComplete="given-name" autoFocus aria-invalid={Boolean(fieldErrors.firstName)} />{fieldError("firstName")}</label>
                <label className={labelStyle}>Last name<input className={field} name="lastName" required maxLength={80} autoComplete="family-name" aria-invalid={Boolean(fieldErrors.lastName)} />{fieldError("lastName")}</label>
              </div>
              <label className={labelStyle}>Password<span className="relative"><input className={`${field} pr-14`} name="password" type={show ? "text" : "password"} required minLength={12} maxLength={128} autoComplete="new-password" placeholder="At least 12 characters" aria-invalid={Boolean(fieldErrors.password)} /><button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg border-0 bg-transparent text-muted hover:text-ink">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></span>{fieldError("password")}</label>
              <label className={labelStyle}>Confirm password<input className={field} name="confirm" type={show ? "text" : "password"} required autoComplete="new-password" aria-invalid={Boolean(fieldErrors.confirm)} />{fieldError("confirm")}</label>
              {error && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-sm text-danger">{error}</p>}
              <button type="submit" disabled={accept.isPending} className="primary-button mt-1 min-h-12! text-[15px]!">{accept.isPending ? "Creating your account…" : "Accept and join"}<ArrowRight size={17} /></button>
            </form>
          </>
        )}
      </div>
    </section>
  </main>;
}
