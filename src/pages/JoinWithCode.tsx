import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Building2, Check, Eye, EyeOff, KeyRound, LogIn, Smartphone, UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Brand } from "../components/PublicShell";
import { ApiError, accessCodeApi, type AccessCodePreview } from "../liveApi";
import type { Principal } from "../types";

const dayOnly = new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "long" });
/** "7kq4m9xp2h" → "7KQ4-M9XP-2H" as it is typed. */
const shape = (value: string) => { const code = value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10); return [code.slice(0, 4), code.slice(4, 8), code.slice(8)].filter(Boolean).join("-"); };
const message = (cause: unknown, fallback: string) => cause instanceof ApiError ? (cause.status === 429 ? "Too many tries. Wait a minute and try again." : cause.message) : fallback;

/**
 * Public page (#/join): a team member enters the access code their employer gave them. New to VivaWorkbench: choose a
 * password. Already using it for another business: sign in (or, if signed in here, just add it). Either way they land in
 * the workspace with that business selected.
 */
export function JoinWithCode({ signedInAs, onHome }: { signedInAs?: Principal | null; onHome: () => void }) {
  const queryClient = useQueryClient();
  const [code, setCode] = useState(() => shape(new URLSearchParams(window.location.hash.split("?")[1] ?? "").get("code") ?? ""));
  const [preview, setPreview] = useState<AccessCodePreview | null>(null);
  const [mode, setMode] = useState<"new" | "existing" | "current">("new");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});

  const land = (principal: Principal) => {
    queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
    queryClient.setQueryData(["me"], principal);
    void queryClient.invalidateQueries({ queryKey: ["me"] });
    history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    window.dispatchEvent(new CustomEvent("provider-notice", { detail: `Welcome to ${principal.organisation.name}.` }));
  };
  const check = useMutation({
    mutationFn: () => accessCodeApi.check(code),
    onMutate: () => setError(""),
    onSuccess: (found) => { setPreview(found); setFields({}); setMode(signedInAs ? "current" : found.accountExists ? "existing" : "new"); },
    onError: (cause) => setError(message(cause, "We couldn't check that code. Check your connection and try again.")),
  });
  const activate = useMutation({ mutationFn: accessCodeApi.activate, onSuccess: land, onError: (cause) => { if (cause instanceof ApiError && cause.code === "EMAIL_EXISTS") setMode("existing"); setError(message(cause, "Your sign-in could not be set up. Try again.")); } });
  const signIn = useMutation({ mutationFn: accessCodeApi.signIn, onSuccess: land, onError: (cause) => setError(message(cause, "That did not work. Try again.")) });
  const redeem = useMutation({ mutationFn: () => accessCodeApi.redeem(code), onSuccess: land, onError: (cause) => setError(message(cause, "That did not work. Try again.")) });
  const busy = check.isPending || activate.isPending || signIn.isPending || redeem.isPending;

  const submitCode = (event: FormEvent) => { event.preventDefault(); if (code.replace(/-/g, "").length < 10) { setError("Access codes have 10 letters and numbers, like 7KQ4-M9XP-2H."); return; } check.mutate(); };
  const submitNew = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    const data = Object.fromEntries(new FormData(event.currentTarget).entries()) as Record<string, string>;
    const problems: Record<string, string> = {};
    if (!data.firstName?.trim()) problems.firstName = "Enter your first name.";
    if (!data.lastName?.trim()) problems.lastName = "Enter your last name.";
    if ((data.password ?? "").length < 12) problems.password = "Use at least 12 characters.";
    if (data.password !== data.confirm) problems.confirm = "The passwords don't match.";
    setFields(problems);
    if (Object.keys(problems).length) return;
    activate.mutate({ code, firstName: data.firstName.trim(), lastName: data.lastName.trim(), password: data.password });
  };
  const submitExisting = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError("");
    const data = Object.fromEntries(new FormData(event.currentTarget).entries()) as Record<string, string>;
    if (!data.email?.trim() || !data.password) { setError("Enter your email and password."); return; }
    signIn.mutate({ code, email: data.email.trim(), password: data.password });
  };

  const field = "workspace-field min-h-12!";
  const labelStyle = "grid gap-2 text-sm font-medium text-ink";
  const fieldError = (name: string) => fields[name] && <span role="alert" className="text-[12.5px] font-medium text-danger">{fields[name]}</span>;
  const password = (name: string, label: string, autoComplete: string, placeholder?: string) => (
    <label className={labelStyle}>{label}<span className="relative"><input className={`${field} pr-14`} name={name} type={show ? "text" : "password"} autoComplete={autoComplete} placeholder={placeholder} aria-invalid={Boolean(fields[name])} />
      <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg border-0 bg-transparent text-muted hover:text-ink">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></span>{fieldError(name)}</label>
  );

  return <main className="grid min-h-dvh gap-4 bg-canvas p-4 lg:grid-cols-[minmax(360px,.62fr)_1fr]">
    <aside className="sage-dark relative isolate hidden flex-col justify-between overflow-hidden rounded-[22px] p-8 text-[#fff] lg:flex">
      <span className="grid size-11 place-items-center rounded-xl bg-[#fff]"><img src="/brand/vivaworkbench-mark-black-256.png" alt="" className="size-7 object-contain" /></span>
      <div>
        <p className="m-0 mb-4 inline-flex items-center gap-2 rounded-full bg-[#fff]/10 px-3 py-1 text-[12.5px] text-[#fff]/80"><span className="live-dot size-1.5 bg-accent-400" />Your employer set you up</p>
        <h2 className="max-w-[14ch] text-[clamp(30px,3vw,44px)]! font-semibold! leading-[1.05]! tracking-[-.04em]! [color:#fff]!">Your shifts, notes and pay in one place.</h2>
        <ul className="m-0 mt-6 grid list-none gap-2.5 p-0 text-[14px] text-[#fff]/75">{["See and clock in to your shifts", "Write notes and report incidents", "Timesheets and payslips", "One sign-in for up to 4 employers"].map((item) => <li className="flex items-center gap-2.5" key={item}><span className="grid size-5 place-items-center rounded-full bg-brand-500 text-[#fff]"><Check size={12} /></span>{item}</li>)}</ul>
      </div>
      <p className="m-0 flex items-center gap-2 border-t border-[#fff]/10 pt-5 text-[12.5px] text-[#fff]/55"><Smartphone className="size-4" />The same code works in the VivaWorkbench shift app.</p>
    </aside>
    <section className="flex flex-col rounded-[22px] border border-line bg-white">
      <header className="flex items-center justify-between border-b border-line px-6 py-4 sm:px-8"><Brand onClick={onHome} /><a href="#/auth?mode=login" className="inline-flex min-h-10 items-center gap-2 text-sm text-muted no-underline hover:text-ink"><LogIn size={16} />Sign in</a></header>
      <div className="mx-auto my-auto w-full max-w-[440px] px-5 py-10 sm:px-6">
        {!preview ? (
          <form onSubmit={submitCode} className="grid gap-5" noValidate>
            <span className="grid size-14 place-items-center rounded-2xl bg-[#f4f6f5] text-ink"><KeyRound className="size-6" /></span>
            <div><h1 className="text-[30px]! font-semibold! leading-tight! tracking-[-.035em]! text-ink">Enter your access code</h1>
              <p className="mt-2 text-[15px] leading-6 text-muted">Your employer gave you a code, by email or in person. It has 10 letters and numbers.</p></div>
            <label className={labelStyle}>Access code<input className={`${field} text-center font-mono text-[22px]! tracking-[.12em] uppercase`} value={code} onChange={(event) => { setCode(shape(event.target.value)); setError(""); }} placeholder="XXXX-XXXX-XX" autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} autoFocus aria-label="Access code" /></label>
            {error && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-sm text-danger">{error}</p>}
            <button type="submit" disabled={busy} className="primary-button min-h-12! text-[15px]!">{check.isPending ? "Checking…" : "Continue"}<ArrowRight size={17} /></button>
          </form>
        ) : (
          <div className="grid gap-5">
            <button type="button" onClick={() => { setPreview(null); setError(""); }} className="inline-flex w-fit items-center gap-1.5 border-0 bg-transparent p-0 text-[13px] font-semibold text-muted hover:text-ink"><ArrowLeft size={15} />Different code</button>
            <div><h1 className="text-[28px]! font-semibold! leading-tight! tracking-[-.035em]! text-ink">{preview.firstName ? `Hi ${preview.firstName}, join ${preview.organisationName}` : `Join ${preview.organisationName}`}</h1>
              <p className="mt-2 text-[15px] leading-6 text-muted">{mode === "new" ? "Choose a password to finish setting up your sign-in." : mode === "existing" ? "You already use VivaWorkbench. Sign in and this business is added to your account." : "Add this business to the account you're signed in with."}</p></div>
            <dl className="pop-in m-0 grid gap-2 rounded-2xl border border-[#dfe4e1] bg-[#f4f6f5] p-4">
              <div className="flex items-center gap-3"><Building2 className="size-4 shrink-0 text-ink" /><dt className="sr-only">Business</dt><dd className="m-0 truncate text-[14px] font-semibold text-ink">{preview.organisationName}</dd></div>
              {preview.kind === "member" && preview.roleName && <div className="flex items-center gap-3"><Check className="size-4 shrink-0 text-ink" /><dt className="text-[13px] text-muted">Your access</dt><dd className="m-0 truncate text-[13px] font-semibold text-ink">{preview.roleName}</dd></div>}
              <div className="flex items-center gap-3"><UserRound className="size-4 shrink-0 text-ink" /><dt className="text-[13px] text-muted">{preview.kind === "member" ? "Code is for" : "Email on file"}</dt><dd className="m-0 truncate text-[13px] text-copy">{preview.email}</dd></div>
              <div className="flex items-center gap-3"><KeyRound className="size-4 shrink-0 text-ink" /><dt className="text-[13px] text-muted">Code works until</dt><dd className="m-0 text-[13px] text-copy">{preview.expiresAt ? dayOnly.format(new Date(preview.expiresAt)) : "It is used or cancelled"}</dd></div>
            </dl>
            {mode === "current" && signedInAs ? (
              <div className="grid gap-3">
                <p className="m-0 rounded-lg border border-line bg-canvas p-3 text-[13px] text-copy">Signed in as <strong className="font-semibold text-ink">{signedInAs.email}</strong>. {preview.kind === "member" ? `${preview.organisationName} is added to this sign-in, beside your other businesses.` : `${preview.organisationName} will use this sign-in for your shifts.`}</p>
                {error && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-sm text-danger">{error}</p>}
                <button type="button" className="primary-button min-h-12! text-[15px]!" disabled={busy} onClick={() => { setError(""); redeem.mutate(); }}>{redeem.isPending ? "Adding…" : `Add ${preview.organisationName}`}<ArrowRight size={17} /></button>
                <button type="button" className="secondary-button min-h-11!" onClick={() => { setError(""); setMode(preview.accountExists ? "existing" : "new"); }}>Use a different sign-in</button>
              </div>
            ) : mode === "new" ? (
              <form onSubmit={submitNew} className="grid gap-4" noValidate>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className={labelStyle}>First name<input className={field} name="firstName" defaultValue={preview.firstName} maxLength={80} autoComplete="given-name" aria-invalid={Boolean(fields.firstName)} />{fieldError("firstName")}</label>
                  <label className={labelStyle}>Last name<input className={field} name="lastName" defaultValue={preview.lastName} maxLength={80} autoComplete="family-name" aria-invalid={Boolean(fields.lastName)} />{fieldError("lastName")}</label>
                </div>
                {password("password", "Choose a password", "new-password", "At least 12 characters")}
                {password("confirm", "Confirm password", "new-password")}
                {error && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-sm text-danger">{error}</p>}
                <button type="submit" disabled={busy} className="primary-button mt-1 min-h-12! text-[15px]!">{activate.isPending ? "Setting up…" : preview.kind === "member" ? `Set up and open ${preview.organisationName}` : "Set up and open my shifts"}<ArrowRight size={17} /></button>
                <p className="m-0 text-center text-[13px] text-muted">Already use VivaWorkbench for another business? <button type="button" className="border-0 bg-transparent p-0 font-semibold text-ink hover:underline" onClick={() => { setError(""); setMode("existing"); }}>Sign in instead</button></p>
              </form>
            ) : (
              <form onSubmit={submitExisting} className="grid gap-4" noValidate>
                <label className={labelStyle}>Email<input className={field} name="email" type="email" autoComplete="username" placeholder="The email you sign in with" /></label>
                {password("password", "Password", "current-password")}
                {error && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-sm text-danger">{error}</p>}
                <button type="submit" disabled={busy} className="primary-button mt-1 min-h-12! text-[15px]!">{signIn.isPending ? "Signing in…" : `Sign in and add ${preview.organisationName}`}<ArrowRight size={17} /></button>
                {!preview.accountExists && <p className="m-0 text-center text-[13px] text-muted">New to VivaWorkbench? <button type="button" className="border-0 bg-transparent p-0 font-semibold text-ink hover:underline" onClick={() => { setError(""); setMode("new"); }}>Set up a sign-in</button></p>}
              </form>
            )}
          </div>
        )}
      </div>
    </section>
  </main>;
}
