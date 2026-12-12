import { PublicShell, marketingWidth as wrap, type PublicDestination } from "../../components/PublicShell";
import { LEGAL, privacyPolicy, termsOfService, type LegalDocument } from "./content";

/** Public pages #/privacy and #/terms: one layout, a contents list, and sections that can be linked to. */
export function LegalPage({ page, onNavigate, onGetStarted, onSignIn }: { page: "privacy" | "terms"; onNavigate: (page: PublicDestination) => void; onGetStarted: () => void; onSignIn: () => void }) {
  const document: LegalDocument = page === "privacy" ? privacyPolicy : termsOfService;
  const other = page === "privacy" ? { to: "terms" as const, label: "Terms of service" } : { to: "privacy" as const, label: "Privacy policy" };
  const jump = (id: string) => window.document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  return <PublicShell page={page} onNavigate={onNavigate} onGetStarted={onGetStarted} onSignIn={onSignIn}>
    <section className={`${wrap} pb-10 pt-16 sm:pt-20`}>
      <p className="mb-5 text-sm text-ink">Legal</p>
      <h1 className="text-[clamp(40px,5vw,60px)] font-medium leading-[1.06] tracking-[-.05em] text-ink">{document.title}</h1>
      <p className="mt-5 text-sm text-muted">Last updated {LEGAL.updated}</p>
    </section>
    <section className={`${wrap} grid gap-12 pb-24 lg:grid-cols-[240px_minmax(0,1fr)]`}>
      <nav aria-label="On this page" className="hidden lg:block">
        <div className="sticky top-24 grid gap-1 text-[13.5px]">
          <p className="m-0 mb-2 text-[12px] font-semibold uppercase tracking-[.12em] text-muted">On this page</p>
          {document.sections.map((section) => <button key={section.id} type="button" onClick={() => jump(section.id)} className="min-h-8 border-0 bg-transparent p-0 text-left text-copy hover:text-ink">{section.title}</button>)}
          <button type="button" onClick={() => onNavigate(other.to)} className="mt-4 min-h-8 border-0 bg-transparent p-0 text-left font-semibold text-ink hover:underline">{other.label} →</button>
        </div>
      </nav>
      <article className="max-w-[720px] text-[15.5px] leading-8 text-copy">
        {document.intro.map((text) => <p key={text} className="m-0 mb-5">{text}</p>)}
        {document.sections.map((section, index) => <section key={section.id} id={section.id} className="scroll-mt-24 border-t border-line pt-8 mt-8">
          <h2 className="m-0 mb-4 text-[22px]! font-medium! tracking-[-.02em]! text-ink">{index + 1}. {section.title}</h2>
          {section.paragraphs?.map((text) => <p key={text} className="m-0 mb-4">{text}</p>)}
          {section.points && <ul className="m-0 mb-4 grid gap-2 pl-5">{section.points.map((text) => <li key={text}>{text}</li>)}</ul>}
          {section.after?.map((text) => <p key={text} className="m-0 mb-4">{text}</p>)}
        </section>)}
        <div className="mt-10 rounded-xl bg-canvas p-6 text-[14.5px] leading-7">
          <p className="m-0"><strong className="font-semibold text-ink">{LEGAL.entity}</strong>{LEGAL.abn ? ` · ABN ${LEGAL.abn}` : ""}</p>
          <p className="m-0">Privacy and legal: <a href={`mailto:${LEGAL.email}`} className="font-semibold text-ink">{LEGAL.email}</a></p>
          <p className="m-0">Help and billing: <a href={`mailto:${LEGAL.support}`} className="font-semibold text-ink">{LEGAL.support}</a></p>
          <button type="button" onClick={() => onNavigate(other.to)} className="mt-3 border-0 bg-transparent p-0 font-semibold text-ink hover:underline lg:hidden">Read our {other.label.toLowerCase()} →</button>
        </div>
      </article>
    </section>
  </PublicShell>;
}
