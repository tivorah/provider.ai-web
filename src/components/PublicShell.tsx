import { ArrowUpRight, BookOpen, BriefcaseBusiness, ChevronDown, LayoutGrid, Menu, ShieldCheck, Sparkles, X, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LEGAL } from "../pages/legal/content";

export type PublicDestination = "home" | "about" | "ndis" | "ai" | "sage" | "security" | "contact" | "privacy" | "terms";
export const marketingWidth = "mx-auto w-full max-w-[1240px] px-4 sm:px-10";
export const marketingAction = "inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-brand-600 px-6 text-sm font-semibold text-white transition-[transform,background-color] duration-200 hover:-translate-y-0.5 hover:bg-brand-700 active:scale-[.98]";
export const marketingHeading = "text-[clamp(32px,4vw,48px)] font-medium leading-[1.12] tracking-[-.045em] text-ink";

export function Brand({ onClick }: { onClick?: () => void }) {
  return <button onClick={onClick} className="inline-flex min-h-11 shrink-0 items-center gap-2 text-[21px] font-semibold tracking-[-.06em] text-ink" aria-label="VivaWorkbench home"><img src="/brand/vivaworkbench-mark-black-256.png" alt="" className="size-8 object-contain" />VivaWorkbench</button>;
}

/** One entry in a header menu: a public page, or the jobs board (which has its own address). */
interface MenuLink { label: string; hint: string; icon: LucideIcon; to: PublicDestination | "jobs" }
type MenuId = "product" | "company";
const menus: { id: MenuId; label: string; links: MenuLink[] }[] = [
  { id: "product", label: "Product", links: [
    { label: "Product tour", hint: "Every part of the workspace, one by one.", icon: LayoutGrid, to: "ai" },
    { label: "Sage AI", hint: "Your AI teammate for rosters and notes.", icon: Sparkles, to: "sage" },
    { label: "Security", hint: "How participant and staff data is kept safe.", icon: ShieldCheck, to: "security" },
  ] },
  { id: "company", label: "Company", links: [
    { label: "Our story", hint: "Why we built VivaWorkbench.", icon: BookOpen, to: "about" },
    { label: "Jobs", hint: "Support work roles at providers near you.", icon: BriefcaseBusiness, to: "jobs" },
  ] },
];

/** A header menu: opens on hover or click, closes on Escape, a click elsewhere, or moving away. */
function HeaderMenu({ menu, page, open, onOpen, onClose, onPick }: {
  menu: (typeof menus)[number]; page: PublicDestination; open: boolean; onOpen: () => void; onClose: () => void; onPick: (link: MenuLink) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const leave = useRef<number>(undefined);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) onClose(); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { onClose(); root.current?.querySelector("button")?.focus(); } };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", escape); };
  }, [open, onClose]);
  useEffect(() => () => window.clearTimeout(leave.current), []);
  const current = menu.links.some((link) => link.to === page);
  const panel = `header-menu-${menu.id}`;
  return <div ref={root} className="relative" onPointerEnter={(event) => { if (event.pointerType === "mouse") { window.clearTimeout(leave.current); onOpen(); } }} onPointerLeave={(event) => { if (event.pointerType === "mouse") leave.current = window.setTimeout(onClose, 160); }}>
    <button aria-expanded={open} aria-controls={panel} onClick={() => (open ? onClose() : onOpen())} className={`inline-flex min-h-11 items-center gap-1 text-sm transition-colors hover:text-ink ${current || open ? "text-ink" : "text-muted"}`}>
      {menu.label}<ChevronDown size={15} aria-hidden className={`transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
    </button>
    {open && <div id={panel} className="absolute left-1/2 top-full z-50 -translate-x-1/2 pt-2">
      <ul className="grid w-[372px] gap-1 rounded-2xl border border-line bg-white p-2 shadow-float animate-[pop-in_180ms_ease-out] motion-reduce:animate-none">
        {menu.links.map((link) => {
          const Icon = link.icon;
          const here = link.to === page;
          return <li key={link.label}><button onClick={() => onPick(link)} aria-current={here ? "page" : undefined} className={`group flex w-full items-start gap-3 rounded-xl p-3 text-left transition-colors hover:bg-canvas focus-visible:bg-canvas ${here ? "bg-canvas" : ""}`}>
            <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-white text-ink transition-colors group-hover:border-brand-200 group-hover:text-brand-600"><Icon size={17} aria-hidden /></span>
            <span className="grid gap-0.5"><span className="text-sm font-medium text-ink">{link.label}</span><span className="text-[13px] leading-snug text-muted">{link.hint}</span></span>
          </button></li>;
        })}
      </ul>
    </div>}
  </div>;
}

export function PublicShell({ children, page = "home", onNavigate, onGetStarted, onSignIn }: {
  children: ReactNode; page?: PublicDestination; onNavigate: (page: PublicDestination) => void; onGetStarted: () => void; onSignIn: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState<MenuId | null>(null);
  const go = (destination: PublicDestination) => { setOpen(false); setMenu(null); onNavigate(destination); };
  const pick = (link: MenuLink) => { if (link.to === "jobs") { setOpen(false); setMenu(null); window.location.hash = "#/jobs"; } else go(link.to); };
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
        <HeaderMenu menu={menus[0]} page={page} open={menu === "product"} onOpen={() => setMenu("product")} onClose={() => setMenu((was) => (was === "product" ? null : was))} onPick={pick} />
        <button aria-current={page === "ndis" ? "page" : undefined} onClick={() => go("ndis")} className={`min-h-11 text-sm transition-colors hover:text-ink ${page === "ndis" ? "text-ink" : "text-muted"}`}>For NDIS providers</button>
        <button onClick={pricing} className="min-h-11 text-sm text-muted transition-colors hover:text-ink">Pricing</button>
        <HeaderMenu menu={menus[1]} page={page} open={menu === "company"} onOpen={() => setMenu("company")} onClose={() => setMenu((was) => (was === "company" ? null : was))} onPick={pick} />
      </nav>
      <div className="hidden items-center gap-5 lg:flex"><button onClick={onSignIn} className="min-h-11 text-sm">Sign in</button><button onClick={onGetStarted} className={marketingAction}>Get started <ArrowUpRight size={16} /></button></div>
      <button className="grid size-11 place-items-center rounded-full border border-line lg:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="public-menu" onClick={() => setOpen(!open)}>{open ? <X size={20} /> : <Menu size={20} />}</button>
    </div>{open && <nav id="public-menu" aria-label="Mobile navigation" className="absolute inset-x-6 top-[76px] grid max-h-[calc(100dvh-96px)] gap-1 overflow-auto rounded-xl border border-line bg-white p-5 shadow-float lg:hidden">
      <button onClick={() => go("ndis")} className="min-h-11 px-3 text-left text-sm">For NDIS providers</button>
      <button onClick={pricing} className="min-h-11 px-3 text-left text-sm">Pricing</button>
      {menus.map((group) => <div key={group.id} className="mt-2 grid gap-1 border-t border-line pt-3">
        <p className="m-0 px-3 pb-1 text-[12px] font-semibold uppercase tracking-[.12em] text-muted">{group.label}</p>
        {group.links.map((link) => <button key={link.label} onClick={() => pick(link)} className="min-h-11 px-3 text-left text-sm">{link.label}</button>)}
      </div>)}
      <div className="mt-2 grid gap-1 border-t border-line pt-3"><button onClick={onSignIn} className="min-h-11 px-3 text-left text-sm">Sign in</button><button onClick={onGetStarted} className={`${marketingAction} mt-2`}>Get started <ArrowUpRight size={16} /></button></div>
    </nav>}</div></header>
    <div className="scroll-progress" aria-hidden />
    <main id="main-content">{children}</main>
    <footer className="site-footer relative isolate mt-10 overflow-hidden text-[#fff]">
      <div className={`${marketingWidth} grid gap-10 pb-14 pt-20 sm:grid-cols-[2fr_1fr_1fr]`}>
        <div><button onClick={() => go("home")} className="inline-flex items-center gap-2 border-0 bg-transparent text-[22px] font-semibold tracking-[-.05em] text-[#fff]" aria-label="VivaWorkbench home"><span className="grid size-9 place-items-center rounded-xl bg-[#fff]"><img src="/brand/vivaworkbench-mark-black-256.png" alt="" className="size-6 object-contain" /></span>VivaWorkbench</button><p className="mt-5 max-w-[300px] text-[15px] leading-7 text-[#fff]/60">One workspace to run your NDIS business.<br />Built for small and medium providers.</p></div>
        <div className="grid content-start text-[15px]"><h2 className="mb-3 text-[13px] font-semibold uppercase tracking-[.14em] [color:#fff]!">The product</h2><button onClick={() => go("ai")} className="min-h-10 border-0 bg-transparent text-left text-[#fff]/60 transition-colors hover:text-[#fff]">What’s included</button><button onClick={() => go("ndis")} className="min-h-10 border-0 bg-transparent text-left text-[#fff]/60 transition-colors hover:text-[#fff]">For NDIS providers</button><button onClick={pricing} className="min-h-10 border-0 bg-transparent text-left text-[#fff]/60 transition-colors hover:text-[#fff]">Pricing</button><a href="#/jobs" className="flex min-h-10 items-center text-[#fff]/60 no-underline transition-colors hover:text-[#fff]">Job board</a><button onClick={onSignIn} className="min-h-10 border-0 bg-transparent text-left text-[#fff]/60 transition-colors hover:text-[#fff]">Sign in</button></div>
        <div className="grid content-start text-[15px]"><h2 className="mb-3 text-[13px] font-semibold uppercase tracking-[.14em] [color:#fff]!">VivaWorkbench</h2><button onClick={() => go("about")} className="min-h-10 border-0 bg-transparent text-left text-[#fff]/60 transition-colors hover:text-[#fff]">Our story</button><button onClick={() => go("security")} className="min-h-10 border-0 bg-transparent text-left text-[#fff]/60 transition-colors hover:text-[#fff]">Trust &amp; security</button><button onClick={() => go("contact")} className="min-h-10 border-0 bg-transparent text-left text-[#fff]/60 transition-colors hover:text-[#fff]">Contact</button><a href={`mailto:${LEGAL.contact}`} className="flex min-h-10 items-center text-[#fff]/60 no-underline transition-colors hover:text-[#fff]">{LEGAL.contact}</a><a href={`mailto:${LEGAL.support}`} className="flex min-h-10 items-center text-[#fff]/60 no-underline transition-colors hover:text-[#fff]">{LEGAL.support}</a></div>
      </div>
      <div className={`${marketingWidth} flex flex-wrap justify-between gap-4 border-t border-[#fff]/10 py-6 text-[13px] text-[#fff]/50`}><p className="m-0">© {new Date().getFullYear()} Tivorah Software Pty Ltd</p><p className="m-0 flex gap-5"><button onClick={() => go("privacy")} className="border-0 bg-transparent p-0 text-[#fff]/50 transition-colors hover:text-[#fff]">Privacy policy</button><button onClick={() => go("terms")} className="border-0 bg-transparent p-0 text-[#fff]/50 transition-colors hover:text-[#fff]">Terms of service</button></p><p className="m-0">Built around Australian care.</p></div>
      <p aria-hidden className="pointer-events-none m-0 -mb-[.22em] select-none whitespace-nowrap text-center text-[clamp(72px,17vw,280px)] font-semibold leading-none tracking-[-.06em] text-[#fff]/[.06]">VivaWorkbench</p>
    </footer>
  </div>;
}
