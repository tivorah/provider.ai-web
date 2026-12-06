import { ArrowUpRight, Menu, X } from "lucide-react";
import { useState, type ReactNode } from "react";

export type PublicDestination = "home" | "about" | "ndis" | "ai" | "sage" | "security" | "contact";
export const marketingWidth = "mx-auto w-full max-w-[1240px] px-6 sm:px-10";
export const marketingAction = "inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-brand-600 px-6 text-sm font-semibold text-white transition-[transform,background-color] duration-200 hover:-translate-y-0.5 hover:bg-brand-700 active:scale-[.98]";
export const marketingHeading = "text-[clamp(32px,4vw,48px)] font-medium leading-[1.12] tracking-[-.045em] text-ink";

export function Brand({ onClick }: { onClick?: () => void }) {
  return <button onClick={onClick} className="inline-flex min-h-11 shrink-0 items-center gap-2 text-[21px] font-semibold tracking-[-.06em] text-ink" aria-label="VivaWorkbench home"><img src="/brand/vivaworkbench-mark-black-256.png" alt="" className="size-8 object-contain" />VivaWorkbench</button>;
}

export function PublicShell({ children, page = "home", onNavigate, onGetStarted, onSignIn }: {
  children: ReactNode; page?: PublicDestination; onNavigate: (page: PublicDestination) => void; onGetStarted: () => void; onSignIn: () => void;
}) {
  const [open, setOpen] = useState(false);
  const go = (destination: PublicDestination) => { setOpen(false); onNavigate(destination); };
  /** Pricing lives on the home page: scroll to it there, or go home first and scroll once it has appeared. */
  const pricing = () => {
    setOpen(false);
    const scroll = () => { const target = document.getElementById("pricing"); target?.scrollIntoView({ behavior: "smooth", block: "start" }); return Boolean(target); };
    if (scroll()) return;
    onNavigate("home");
    let tries = 0;
    const wait = window.setInterval(() => { tries += 1; if (scroll() || tries > 30) window.clearInterval(wait); }, 100);
  };
  return <div className="min-h-screen bg-canvas font-sans text-ink selection:bg-[#e3e6e4]">
    <a href="#main-content" className="sr-only fixed left-4 top-4 z-[100] rounded-lg bg-white p-4 focus:not-sr-only">Skip to content</a>
    <header className="sticky top-0 z-40 border-b border-transparent bg-canvas/80 backdrop-blur-xl"><div className={`${marketingWidth} relative`}><div className="flex h-[76px] items-center justify-between gap-5">
      <Brand onClick={() => go("home")} />
      <nav aria-label="Main navigation" className="hidden items-center gap-7 lg:flex">
        {([["Product", "ai"], ["Sage AI", "sage"], ["For NDIS providers", "ndis"], ["Our story", "about"], ["Security", "security"]] as const).map(([label, destination]) => <button key={destination} aria-current={page === destination ? "page" : undefined} onClick={() => go(destination)} className={`min-h-11 text-sm transition-colors hover:text-ink ${page === destination ? "text-ink" : "text-muted"}`}>{label}</button>)}
      <button onClick={pricing} className="min-h-11 text-sm text-muted transition-colors hover:text-ink">Pricing</button><a href="#/jobs" className="inline-flex min-h-11 items-center text-sm text-muted no-underline transition-colors hover:text-ink">Jobs</a></nav>
      <div className="hidden items-center gap-5 lg:flex"><button onClick={onSignIn} className="min-h-11 text-sm">Sign in</button><button onClick={onGetStarted} className={marketingAction}>Explore VivaWorkbench <ArrowUpRight size={16} /></button></div>
      <button className="grid size-11 place-items-center rounded-full border border-line lg:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="public-menu" onClick={() => setOpen(!open)}>{open ? <X size={20} /> : <Menu size={20} />}</button>
    </div>{open && <nav id="public-menu" aria-label="Mobile navigation" className="absolute inset-x-6 top-[76px] grid gap-1 rounded-xl border border-line bg-white p-5 shadow-float lg:hidden">{([["Product", "ai"], ["Sage AI", "sage"], ["For NDIS providers", "ndis"], ["Our story", "about"], ["Security", "security"]] as const).map(([label, destination]) => <button onClick={() => go(destination)} key={destination} className="min-h-11 px-3 text-left text-sm">{label}</button>)}<button onClick={pricing} className="min-h-11 px-3 text-left text-sm">Pricing</button><a href="#/jobs" onClick={() => setOpen(false)} className="flex min-h-11 items-center px-3 text-sm text-ink no-underline">Jobs</a><button onClick={onSignIn} className="min-h-11 px-3 text-left text-sm">Sign in</button><button onClick={onGetStarted} className={`${marketingAction} mt-2`}>Explore VivaWorkbench <ArrowUpRight size={16} /></button></nav>}</div></header>
    <div className="scroll-progress" aria-hidden />
    <main id="main-content">{children}</main>
    <footer className="site-footer relative isolate mt-10 overflow-hidden text-[#fff]">
      <div className={`${marketingWidth} grid gap-10 pb-14 pt-20 sm:grid-cols-[2fr_1fr_1fr]`}>
        <div><button onClick={() => go("home")} className="inline-flex items-center gap-2 border-0 bg-transparent text-[22px] font-semibold tracking-[-.05em] text-[#fff]" aria-label="VivaWorkbench home"><span className="grid size-9 place-items-center rounded-xl bg-[#fff]"><img src="/brand/vivaworkbench-mark-black-256.png" alt="" className="size-6 object-contain" /></span>VivaWorkbench</button><p className="mt-5 max-w-[300px] text-[15px] leading-7 text-[#fff]/60">One workspace to run your NDIS business.<br />Built for small and medium providers.</p></div>
        <div className="grid content-start text-[15px]"><h2 className="mb-3 text-[13px] font-semibold uppercase tracking-[.14em] [color:#fff]!">The product</h2><button onClick={() => go("ai")} className="min-h-10 border-0 bg-transparent text-left text-[#fff]/60 transition-colors hover:text-[#fff]">What’s included</button><button onClick={() => go("ndis")} className="min-h-10 border-0 bg-transparent text-left text-[#fff]/60 transition-colors hover:text-[#fff]">For NDIS providers</button><button onClick={pricing} className="min-h-10 border-0 bg-transparent text-left text-[#fff]/60 transition-colors hover:text-[#fff]">Pricing</button><a href="#/jobs" className="flex min-h-10 items-center text-[#fff]/60 no-underline transition-colors hover:text-[#fff]">Job board</a><button onClick={onSignIn} className="min-h-10 border-0 bg-transparent text-left text-[#fff]/60 transition-colors hover:text-[#fff]">Sign in</button></div>
        <div className="grid content-start text-[15px]"><h2 className="mb-3 text-[13px] font-semibold uppercase tracking-[.14em] [color:#fff]!">VivaWorkbench</h2><button onClick={() => go("about")} className="min-h-10 border-0 bg-transparent text-left text-[#fff]/60 transition-colors hover:text-[#fff]">Our story</button><button onClick={() => go("security")} className="min-h-10 border-0 bg-transparent text-left text-[#fff]/60 transition-colors hover:text-[#fff]">Trust &amp; security</button><button onClick={() => go("contact")} className="min-h-10 border-0 bg-transparent text-left text-[#fff]/60 transition-colors hover:text-[#fff]">Contact</button></div>
      </div>
      <div className={`${marketingWidth} flex flex-wrap justify-between gap-4 border-t border-[#fff]/10 py-6 text-[13px] text-[#fff]/50`}><p className="m-0">© {new Date().getFullYear()} VivaWorkbench</p><p className="m-0">Built around Australian care.</p></div>
      <p aria-hidden className="pointer-events-none m-0 -mb-[.22em] select-none whitespace-nowrap text-center text-[clamp(72px,17vw,280px)] font-semibold leading-none tracking-[-.06em] text-[#fff]/[.06]">VivaWorkbench</p>
    </footer>
  </div>;
}
