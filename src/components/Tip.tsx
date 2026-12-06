import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * A short explanation that appears when you point at something (or tab to it, or tap it on a touch screen).
 * Use it on badges, counts, coloured labels and icon buttons: anything whose meaning is not obvious at a glance.
 *
 * `focusable` makes a plain label reachable with the keyboard; leave it off when the child is already a button or link.
 */
export function Tip({ title, text, children, side = "top", focusable = false, className = "", block = false }: { title?: string; text: ReactNode; children: ReactNode; side?: "top" | "bottom"; focusable?: boolean; className?: string; block?: boolean }) {
  const id = useId();
  const anchor = useRef<HTMLSpanElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<{ left: number; top: number; arrow: number; below: boolean } | null>(null);

  const show = useCallback((delay = 280) => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setOpen(true), delay); }, []);
  const hide = useCallback(() => { window.clearTimeout(timer.current); setOpen(false); setPlace(null); }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Above the thing by default; below when there is no room. Kept inside the window either side.
  useLayoutEffect(() => {
    if (!open || !anchor.current || !bubble.current) return;
    const target = anchor.current.getBoundingClientRect();
    const size = bubble.current.getBoundingClientRect();
    const below = side === "bottom" ? window.innerHeight - target.bottom > size.height + 12 || target.top < size.height + 12 : target.top < size.height + 12;
    const centre = target.left + target.width / 2;
    const left = Math.min(Math.max(8, centre - size.width / 2), window.innerWidth - size.width - 8);
    setPlace({ left, top: below ? target.bottom + 8 : target.top - size.height - 8, arrow: Math.min(Math.max(12, centre - left), size.width - 12), below });
  }, [open, side, text, title]);

  // Anything that moves the page closes it, so it never floats away from what it explains.
  useEffect(() => {
    if (!open) return;
    const close = () => hide();
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") hide(); };
    window.addEventListener("scroll", close, true); window.addEventListener("resize", close); window.addEventListener("keydown", escape); window.addEventListener("dragstart", close, true);
    return () => { window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); window.removeEventListener("keydown", escape); window.removeEventListener("dragstart", close, true); };
  }, [open, hide]);

  return (
    <span ref={anchor} className={`${block ? "flex" : "inline-flex"} min-w-0 ${focusable ? "cursor-help rounded-[6px] outline-offset-2 focus-visible:outline-2 focus-visible:outline-brand-500" : ""} ${className}`} aria-describedby={open ? id : undefined} tabIndex={focusable ? 0 : undefined}
      onMouseEnter={() => show()} onMouseLeave={hide} onFocus={() => show(0)} onBlur={hide}
      onPointerDown={(event) => { if (event.pointerType === "touch") { if (open) hide(); else show(0); } }}>
      {children}
      {open && createPortal(
        <div ref={bubble} id={id} role="tooltip" className={`tip-bubble pointer-events-none fixed z-[200] max-w-[280px] rounded-xl bg-[#1d2127] px-3 py-2.5 text-left text-[12px] font-normal normal-case leading-[1.45] tracking-normal text-[#e9ecea] shadow-[0_14px_34px_-12px_rgba(0,0,0,.45)] ${place?.below ? "tip-below" : ""}`}
          style={{ left: place?.left ?? -9999, top: place?.top ?? -9999, visibility: place ? "visible" : "hidden" }}>
          {title && <strong className="mb-0.5 block text-[12.5px] font-semibold text-[#fff]">{title}</strong>}
          <span className="block">{text}</span>
          <span aria-hidden className={`absolute size-2.5 rotate-45 bg-[#1d2127] ${place?.below ? "-top-1" : "-bottom-1"}`} style={{ left: (place?.arrow ?? 0) - 5 }} />
        </div>, document.body)}
    </span>
  );
}
