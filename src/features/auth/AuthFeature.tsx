import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Bell, Check, Eye, EyeOff, KeyRound, Mail, Navigation, ShieldCheck, Zap } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api } from "../../api";
import { isTwoStep, passwordApi, type TwoStepChallenge } from "../../liveApi";
import type { Principal } from "../../types";
import { TwoStepForm } from "./TwoStepForm";

export function Auth({ onBack, initialMode = "register" }: { onBack?: () => void; initialMode?: "register" | "login" }) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<"register" | "login">(initialMode);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [challenge, setChallenge] = useState<TwoStepChallenge | null>(null);
  /** Forgot password: null when signing in as usual; "asking" for the email box; the email once a link is on its way. */
  const [forgot, setForgot] = useState<null | "asking" | { sentTo: string }>(null);
  const askReset = useMutation({
    mutationFn: (email: string) => passwordApi.forgot(email),
    onSuccess: (_result, email) => setForgot({ sentTo: email }),
    onError: (problem) => setError(problem instanceof Error ? problem.message : "That did not work. Try again."),
  });
  const signedIn = (principal: Principal) => queryClient.setQueryData(["me"], principal);
  const mutation = useMutation({
    mutationFn: (values: Record<string, string>) =>
      mode === "register"
        ? api.register({
            organisationName: values.organisationName,
            firstName: values.firstName,
            lastName: values.lastName,
            email: values.email,
            password: values.password,
          })
        : api.login({ email: values.email, password: values.password }),
    onSuccess: (result) => { if (isTwoStep(result)) setChallenge(result.twoStep); else signedIn(result as Principal); },
    onError: (problem) =>
      setError(
        problem instanceof Error
          ? problem.message
          : "Unable to continue. Please try again.",
      ),
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const data = Object.fromEntries(
      new FormData(event.currentTarget).entries(),
    ) as Record<string, string>;
    mutation.mutate(data);
  };
  const signIn = mode === "login";
  const switchMode = () => { setMode(signIn ? "register" : "login"); setError(""); };
  const field = "workspace-field min-h-12! rounded-lg! text-[15px]!";
  return <main className="grid min-h-dvh bg-white lg:grid-cols-2">
    <section className="flex min-h-dvh flex-col px-6 py-6 sm:px-10">
      <header className="flex min-h-10 items-center">
        {onBack && <button type="button" onClick={onBack} className="inline-flex min-h-10 items-center gap-2 border-0 bg-transparent text-sm text-muted hover:text-ink"><ArrowLeft size={16} />Back to home</button>}
      </header>
      <div className="mx-auto my-auto w-full max-w-[400px] py-10">
        <div className="step-in flex flex-col items-center text-center">
          <img src="/brand/vivaworkbench-mark.png" alt="VivaWorkbench" className="size-12 object-contain" />
          {forgot ? <>
            <h1 className="mt-5 text-[32px]! font-medium! leading-tight! tracking-[-.035em]! text-ink">{forgot === "asking" ? "Reset your password" : "Check your email"}</h1>
            <p className="mb-0 mt-2 text-[15px] leading-6 text-copy">{forgot === "asking" ? "Enter the email you sign in with. We'll send a link to choose a new password." : `If ${forgot.sentTo} has a VivaWorkbench sign-in, a reset link is on its way. It works once, for an hour.`}</p>
          </> : challenge ? <>
            <h1 className="mt-5 text-[32px]! font-medium! leading-tight! tracking-[-.035em]! text-ink">Check your email</h1>
            <p className="mb-0 mt-2 text-[15px] leading-6 text-copy">Your account uses two-step sign-in. Enter the code we just sent.</p>
          </> : <>
            <h1 className="mt-5 text-[32px]! font-medium! leading-tight! tracking-[-.035em]! text-ink">{signIn ? "Welcome back" : "Welcome to VivaWorkbench"}</h1>
            <p className="mb-0 mt-2 text-[15px] leading-6 text-copy">{signIn ? "Sign in to your VivaWorkbench workspace." : "Run your NDIS business from one workspace."}</p>
          </>}
        </div>
        <div className="mt-9">
          {forgot === "asking" ? <form onSubmit={(event) => { event.preventDefault(); setError(""); const email = new FormData(event.currentTarget).get("email")?.toString().trim() ?? ""; if (!/^\S+@\S+\.\S+$/.test(email)) { setError("Enter the email you sign in with."); return; } askReset.mutate(email); }} className="grid gap-4">
            <label className="grid gap-1.5 text-[13px] font-medium text-ink">Work email<input className={field} name="email" type="email" required autoFocus autoComplete="email" placeholder="name@yourprovider.com.au" /></label>
            {error && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-sm text-danger">{error}</p>}
            <button type="submit" disabled={askReset.isPending} className="primary-button mt-1 min-h-12! w-full justify-center rounded-lg! text-[15px]!">{askReset.isPending ? "Sending…" : "Send reset link"}<ArrowRight size={17} /></button>
          </form> : forgot ? <div className="grid gap-3 text-center text-[14px] leading-6 text-copy">
            <p className="m-0 rounded-lg bg-canvas p-4">Not there after a few minutes? Check your junk folder, or <button type="button" className="border-0 bg-transparent p-0 font-semibold text-ink hover:underline" onClick={() => { setError(""); setForgot("asking"); }}>send it again</button>.</p>
          </div> : challenge ? <TwoStepForm challenge={challenge} onSignedIn={signedIn} onRestart={() => { setChallenge(null); setError(""); setMode("login"); }} /> : <>
          <form key={mode} onSubmit={submit} className="grid gap-4">
            {!signIn && <><label className="grid gap-1.5 text-[13px] font-medium text-ink">Organisation name<input className={field} name="organisationName" required minLength={2} autoComplete="organization" placeholder="Your organisation" /></label><div className="grid grid-cols-2 gap-3"><label className="grid gap-1.5 text-[13px] font-medium text-ink">First name<input className={field} name="firstName" required autoComplete="given-name" /></label><label className="grid gap-1.5 text-[13px] font-medium text-ink">Last name<input className={field} name="lastName" required autoComplete="family-name" /></label></div></>}
            <label className="grid gap-1.5 text-[13px] font-medium text-ink">Work email<input className={field} name="email" type="email" required autoComplete="email" placeholder="name@yourprovider.com.au" /></label>
            <label className="grid gap-1.5 text-[13px] font-medium text-ink">Password<span className="relative"><input className={`${field} pr-14`} name="password" type={showPassword ? "text" : "password"} required minLength={signIn ? 1 : 12} autoComplete={signIn ? "current-password" : "new-password"} placeholder={signIn ? "Enter your password" : "At least 12 characters"} /><button type="button" className="absolute right-1 top-0.5 grid size-11 place-items-center rounded-lg border-0 bg-transparent text-muted" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></label>
            {signIn && <button type="button" className="-mt-2 justify-self-end border-0 bg-transparent p-0 text-[13px] font-medium text-copy hover:text-ink hover:underline" onClick={() => { setError(""); setForgot("asking"); }}>Forgot your password?</button>}
            {error && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-sm text-danger">{error}</p>}
            <button type="submit" disabled={mutation.isPending} className="primary-button mt-1 min-h-12! w-full justify-center rounded-lg! text-[15px]!">{mutation.isPending ? "Please wait…" : signIn ? "Continue" : "Create workspace"}<ArrowRight size={17} /></button>
            {!signIn && <p className="m-0 text-center text-[12.5px] leading-5 text-muted">By creating a workspace you agree to our <a href="#/terms" target="_blank" rel="noopener" className="font-semibold text-ink">Terms of service</a> and <a href="#/privacy" target="_blank" rel="noopener" className="font-semibold text-ink">Privacy policy</a>.</p>}
          </form>
          {signIn && <>
            <div className="my-6 flex items-center gap-3 text-[13px] text-muted"><span className="h-px flex-1 bg-line" />Or<span className="h-px flex-1 bg-line" /></div>
            <a href="#/join" className="flex items-center gap-3 rounded-lg border border-line bg-white px-4 py-3 text-[13.5px] text-copy no-underline transition-colors hover:bg-[#f4f6f5]"><KeyRound size={18} className="shrink-0 text-ink" /><span className="min-w-0 flex-1"><strong className="block font-semibold text-ink">Have an access code from your employer?</strong>Set up your sign-in, or add another business.</span><ArrowRight size={16} className="shrink-0 text-ink" /></a>
          </>}
          </>}
        </div>
      </div>
      {forgot ? <p className="m-0 pb-2 text-center text-sm text-copy">Remembered it? <button type="button" onClick={() => { setForgot(null); setError(""); setMode("login"); }} className="border-0 bg-transparent font-semibold text-brand-700 hover:underline">Back to sign in</button></p> : <p className="m-0 pb-2 text-center text-sm text-copy">{signIn ? "New to VivaWorkbench?" : "Already have a workspace?"} <button type="button" disabled={mutation.isPending} onClick={challenge ? () => { setChallenge(null); setError(""); setMode("login"); } : switchMode} className="border-0 bg-transparent font-semibold text-brand-700 hover:underline">{challenge ? "Start again" : signIn ? "Create a workspace" : "Log in"}</button></p>}
    </section>
    <AuthShowcase />
  </main>;
}

/** The illustrated half of the sign-in screen: the workbench at the centre, with the work it gathers circling it. Decorative only. */
function AuthShowcase() {
  return <aside aria-hidden="true" className="auth-showcase relative isolate hidden min-h-dvh items-center justify-center overflow-hidden lg:flex">
    <span className="auth-glow auth-glow--a" /><span className="auth-glow auth-glow--b" />
    <div className="relative size-[min(560px,40vw)] min-w-[440px]">
      <span className="auth-ring inset-0" /><span className="auth-ring auth-ring--spin inset-[14%]"><i className="auth-ring-dot left-1/2 top-[-4px]" /><i className="auth-ring-dot auth-ring-dot--soft bottom-[12%] right-[6%]" /></span><span className="auth-ring inset-[30%]" />
      <span className="absolute left-1/2 top-1/2 grid size-[84px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/80 shadow-[0_18px_40px_-22px_rgba(31,37,50,.45)] backdrop-blur"><img src="/brand/vivaworkbench-mark.png" alt="" className="size-11" /></span>

      {/* Roster card, top */}
      <div className="float-card absolute left-[20%] top-[-3%] w-[44%] rounded-2xl bg-white/70 p-2.5 shadow-[0_24px_50px_-28px_rgba(31,37,50,.55)] backdrop-blur">
        <span className="absolute -top-4 left-[56%] grid size-9 place-items-center rounded-full bg-[#fff3e8] text-accent-600 shadow-sm"><Bell size={16} className="bell-swing" /></span>
        <div className="rounded-xl bg-white p-3">
          <p className="m-0 mb-2 text-[10px] font-semibold uppercase tracking-[.08em] text-muted">Roster · this week</p>
          <div className="grid grid-cols-4 gap-px overflow-hidden rounded-md bg-line text-[9px] text-muted">
            {["Mon", "Tue", "Wed", "Thu"].map(day => <span key={day} className="bg-white px-1.5 py-1">{day}</span>)}
            {[0, 1, 2, 3, 4, 5, 6, 7].map(cell => <span key={cell} className="h-7 bg-white px-1 py-1.5">{cell === 0 && <i className="block h-1.5 w-[80%] rounded-full bg-[#9bd8b0]" />}{cell === 3 && <i className="block h-1.5 w-[86%] rounded-full bg-accent-500" />}{cell === 5 && <i className="block h-1.5 w-[70%] rounded-full bg-[#b9c3d6]" />}{cell === 6 && <i className="block h-1.5 w-[60%] rounded-full bg-[#9bd8b0]" />}</span>)}
          </div>
        </div>
      </div>

      {/* People */}
      <span className="float-card float-card--b absolute right-[2%] top-[8%] grid size-[76px] place-items-center rounded-[22px] border-4 border-white bg-[linear-gradient(140deg,#ffd1ad,#fb7318)] text-[22px] font-semibold text-white shadow-[0_20px_40px_-20px_rgba(31,37,50,.6)]">OW</span>
      <Navigation size={26} className="absolute right-[19%] top-[22%] -rotate-[100deg] fill-accent-600 text-accent-600" />
      <span className="float-card float-card--c absolute left-[-6%] top-[44%] grid size-[72px] place-items-center rounded-full border-4 border-white bg-[linear-gradient(140deg,#d7e7df,#5f8f78)] text-[20px] font-semibold text-white shadow-[0_20px_40px_-20px_rgba(31,37,50,.6)]">JT</span>
      <Navigation size={24} className="absolute left-[13%] top-[62%] rotate-[150deg] fill-[#5f8f78] text-[#5f8f78]" />
      <span className="float-card absolute bottom-[22%] right-[-5%] grid size-[86px] place-items-center rounded-[24px] border-4 border-white bg-[linear-gradient(140deg,#e3e8f4,#4b5874)] text-[24px] font-semibold text-white shadow-[0_20px_40px_-20px_rgba(31,37,50,.6)]">SK</span>
      <Navigation size={26} className="absolute bottom-[38%] right-[10%] -rotate-[30deg] fill-ink text-ink" />

      {/* Little signals */}
      <span className="float-card float-card--b absolute left-[14%] top-[28%] grid size-9 place-items-center rounded-xl bg-white text-accent-600 shadow-sm"><Zap size={16} className="fill-current" /></span>
      <span className="float-card float-card--c absolute right-[14%] top-[40%] grid size-11 place-items-center rounded-xl bg-white/80 text-muted shadow-sm backdrop-blur"><Mail size={18} /></span>
      <span className="float-card absolute bottom-[14%] right-[22%] grid size-9 place-items-center rounded-xl bg-white text-[#16815e] shadow-sm"><ShieldCheck size={17} /></span>

      {/* Hours delivered, bottom left */}
      <div className="float-card float-card--b absolute bottom-[-4%] left-[2%] w-[44%] rounded-2xl bg-white/70 p-2.5 shadow-[0_24px_50px_-28px_rgba(31,37,50,.55)] backdrop-blur">
        <div className="rounded-xl bg-white p-3">
          <p className="m-0 text-[10px] font-semibold uppercase tracking-[.08em] text-muted">Support hours delivered</p>
          <div className="mt-2 flex h-20 items-end gap-2 border-b border-line">
            {[78, 62, 70, 54, 86, 66].map((height, index) => <span key={index} className={`bar-rise flex-1 origin-bottom rounded-t-[3px] ${index === 4 ? "bg-accent-500" : "bg-[#c9d2e3]"}`} style={{ height: `${height}%`, animationDelay: `${index * 70}ms` }} />)}
          </div>
        </div>
      </div>

      {/* Done, bottom right */}
      <div className="float-card float-card--c absolute bottom-[4%] right-[24%] flex items-center gap-2 rounded-full bg-white py-1.5 pl-1.5 pr-3.5 text-[11.5px] font-medium text-ink shadow-[0_16px_32px_-18px_rgba(31,37,50,.55)]"><span className="grid size-6 place-items-center rounded-full bg-[#e3f5ec] text-[#16815e]"><Check size={13} /></span>Incident report filed</div>
    </div>
    <p className="absolute bottom-8 left-0 right-0 m-0 text-center text-[13px] text-muted">Rosters, people, incidents and compliance, on one workbench.</p>
  </aside>;
}
