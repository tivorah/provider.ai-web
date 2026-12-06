import { Check } from "lucide-react";
import { useEffect, useRef, type CSSProperties } from "react";
import type { BotPersona } from "../../liveApi";

export type BotMood = "idle" | "working" | "happy" | "worried" | "sleeping";

/** A personality is a shape and a colour. It is stored as "apple:red". */
export const botShapes = [{ id: "blob", label: "Blob" }, { id: "apple", label: "Apple" }, { id: "pear", label: "Pear" }, { id: "orange", label: "Orange" }, { id: "lemon", label: "Lemon" }, { id: "strawberry", label: "Strawberry" }, { id: "berry", label: "Blueberry" }] as const;
export const botColours = [{ id: "orange", label: "Orange", hex: "#e2560b" }, { id: "red", label: "Red", hex: "#c2413b" }, { id: "pink", label: "Pink", hex: "#cf3f7c" }, { id: "violet", label: "Violet", hex: "#7356bf" }, { id: "blue", label: "Blue", hex: "#1a80c4" }, { id: "teal", label: "Teal", hex: "#0d8a8a" }, { id: "green", label: "Green", hex: "#16815e" }, { id: "gold", label: "Gold", hex: "#b87a00" }, { id: "charcoal", label: "Charcoal", hex: "#242a36" }] as const;
/** The first six faces had names; they are the blob in one of these colours. */
const named: Record<string, string> = { sunny: "blob:orange", sky: "blob:blue", mint: "blob:green", plum: "blob:violet", rose: "blob:red", slate: "blob:charcoal" };

export function parsePersona(persona: BotPersona) {
  const [shapeId, colourId] = (named[persona] ?? persona).split(":");
  const shape = botShapes.find((item) => item.id === shapeId) ?? botShapes[0];
  const colour = botColours.find((item) => item.id === colourId) ?? botColours[0];
  return { shape: shape.id, colour: colour.id, hex: colour.hex, label: `${colour.label} ${shape.label.toLowerCase()}` };
}
export const makePersona = (shape: string, colour: string): BotPersona => `${shape}:${colour}`;

/**
 * A bot's face: a fruit (or a soft shifting blob) with eyes that blink and follow the pointer, and a mouth that
 * changes with its mood. Purely decorative, so it is hidden from screen readers; the mood is always
 * also stated in words beside it.
 */
export function BotFace({ persona, mood = "idle", size = 72, delay = 0, follow = true }: { persona: BotPersona; mood?: BotMood; size?: number; delay?: number; follow?: boolean }) {
  const face = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = face.current;
    if (!node || !follow || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !window.matchMedia("(pointer: fine)").matches) return;
    let frame = 0;
    const look = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = node.getBoundingClientRect();
        const dx = event.clientX - (box.left + box.width / 2), dy = event.clientY - (box.top + box.height / 2);
        const reach = Math.max(120, Math.hypot(dx, dy));
        node.style.setProperty("--ex", (dx / reach).toFixed(2)); node.style.setProperty("--ey", (dy / reach).toFixed(2));
      });
    };
    window.addEventListener("pointermove", look, { passive: true });
    return () => { cancelAnimationFrame(frame); window.removeEventListener("pointermove", look); };
  }, [follow]);
  const look = parsePersona(persona);
  return (
    <span ref={face} aria-hidden className="bot-face" data-shape={look.shape} data-mood={mood} style={{ "--c": look.hex, "--size": `${size}px`, "--delay": `${delay}s` } as CSSProperties}>
      <span className="bot-blob"><i className="bot-stem" /><i className="bot-leaf" /></span><span className="bot-ring" />
      <span className="bot-eyes"><i /><i /></span>
      <span className="bot-mouth" /><span className="bot-zzz">z</span>
    </span>
  );
}

/** Choose a bot's look: a shape, then a colour. The big face shows the result as you pick. */
export function PersonalityPicker({ value, onChange }: { value: BotPersona; onChange: (persona: BotPersona) => void }) {
  const current = parsePersona(value);
  return (
    <div className="grid gap-3 rounded-2xl border border-line bg-canvas p-3.5 sm:grid-cols-[auto_1fr] sm:items-center">
      <div className="grid justify-items-center gap-1.5 px-2 pt-3"><span key={value} className="pop-in inline-grid"><BotFace persona={value} mood="happy" size={84} follow={false} /></span><span className="text-[12px] font-medium capitalize text-muted">{current.label}</span></div>
      <div className="grid min-w-0 gap-3">
        <div role="radiogroup" aria-label="Shape" className="flex flex-wrap gap-1.5">{botShapes.map((shape) => (
          <button key={shape.id} type="button" role="radio" aria-checked={current.shape === shape.id} aria-label={shape.label} title={shape.label} onClick={() => onChange(makePersona(shape.id, current.colour))}
            className={`grid size-[54px] place-items-center rounded-2xl border-2 bg-white transition-[border-color,scale] duration-150 hover:scale-105 ${current.shape === shape.id ? "border-brand-500" : "border-transparent"}`}><BotFace persona={makePersona(shape.id, current.colour)} size={34} follow={false} /></button>
        ))}</div>
        <div role="radiogroup" aria-label="Colour" className="flex flex-wrap gap-2">{botColours.map((colour) => (
          <button key={colour.id} type="button" role="radio" aria-checked={current.colour === colour.id} aria-label={colour.label} title={colour.label} onClick={() => onChange(makePersona(current.shape, colour.id))}
            className={`keep-colours grid size-8 place-items-center rounded-full border-2 border-white outline-2 transition-[scale] duration-150 hover:scale-110 ${current.colour === colour.id ? "outline outline-brand-500" : "outline-transparent"}`} style={{ background: colour.hex }}>{current.colour === colour.id && <Check className="size-4 text-[#fff]" />}</button>
        ))}</div>
      </div>
    </div>
  );
}
