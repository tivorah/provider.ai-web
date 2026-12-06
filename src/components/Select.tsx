import { Check, ChevronDown, Search } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

export interface SelectOption { value: string; label: string; detail?: string; /** Optional heading; consecutive options with the same group are listed under it. */ group?: string }

/**
 * Dropdown in the VivaWorkbench style, with a search box for longer lists.
 *
 * Works controlled (`value` + `onChange`) or uncontrolled inside a form (`name` + `defaultValue`):
 * a hidden input carries the value, so `FormData` and `required` keep working like a native select.
 * Keyboard: Enter / Space / arrows open; arrows move; Enter chooses; Escape closes; typing filters.
 */
export function Select({
  options, value, defaultValue = "", onChange, name, placeholder = "Select…", required = false, disabled = false,
  searchable, searchPlaceholder = "Search…", ariaLabel, className = "", size = "md",
}: {
  options: SelectOption[]; value?: string; defaultValue?: string; onChange?: (value: string) => void; name?: string;
  placeholder?: string; required?: boolean; disabled?: boolean; searchable?: boolean; searchPlaceholder?: string;
  ariaLabel?: string; className?: string; size?: "sm" | "md";
}) {
  const [inner, setInner] = useState(defaultValue);
  const current = value ?? inner;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [dropUp, setDropUp] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const listId = useId();
  const showSearch = searchable ?? options.length > 7;

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return term ? options.filter((option) => `${option.label} ${option.detail ?? ""}`.toLowerCase().includes(term)) : options;
  }, [options, query]);
  const selected = options.find((option) => option.value === current);

  const openList = () => {
    if (disabled) return;
    const rect = trigger.current?.getBoundingClientRect();
    if (rect) {
      // The list must stay inside the nearest container that clips its contents (a card, a scrolling panel) and the window.
      const bounds = { top: 0, left: 0, right: window.innerWidth, bottom: window.innerHeight };
      for (let node = root.current?.parentElement; node && node !== document.body; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (/(hidden|auto|scroll|clip)/.test(`${style.overflowX}${style.overflowY}`)) {
          const box = node.getBoundingClientRect();
          bounds.top = Math.max(bounds.top, box.top); bounds.left = Math.max(bounds.left, box.left);
          bounds.right = Math.min(bounds.right, box.right); bounds.bottom = Math.min(bounds.bottom, box.bottom);
        }
      }
      const needed = Math.min(300, 64 + options.length * 40);
      setDropUp(bounds.bottom - rect.bottom < needed && rect.top - bounds.top > bounds.bottom - rect.bottom);
      setAlignRight(rect.left + Math.max(rect.width, 240) > bounds.right - 8 && rect.right - Math.max(rect.width, 240) >= bounds.left);
    }
    setQuery("");
    setActive(Math.max(0, options.findIndex((option) => option.value === current)));
    setOpen(true);
  };
  const close = (focus = true) => { setOpen(false); if (focus) trigger.current?.focus(); };
  const choose = (option: SelectOption) => { if (value === undefined) setInner(option.value); onChange?.(option.value); close(); };

  useEffect(() => {
    if (!open) return;
    if (showSearch) search.current?.focus();
    const outside = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) close(false); };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, showSearch]);
  useEffect(() => { if (active >= visible.length) setActive(Math.max(0, visible.length - 1)); }, [visible.length, active]);
  useEffect(() => { if (open) list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" }); }, [active, open]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (!open) {
      if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) { event.preventDefault(); openList(); }
      return;
    }
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); }
    else if (event.key === "ArrowDown") { event.preventDefault(); setActive((index) => Math.min(visible.length - 1, index + 1)); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setActive((index) => Math.max(0, index - 1)); }
    else if (event.key === "Home") { event.preventDefault(); setActive(0); }
    else if (event.key === "End") { event.preventDefault(); setActive(visible.length - 1); }
    else if (event.key === "Enter") { event.preventDefault(); const option = visible[active]; if (option) choose(option); }
    else if (event.key === "Tab") close(false);
  };

  const height = size === "sm" ? "min-h-9 text-[13px]" : "min-h-11 text-[13.5px]";
  return (
    <div ref={root} className={`relative ${className}`} onKeyDown={onKeyDown}>
      {name && <input type="text" tabIndex={-1} aria-hidden name={name} value={current} required={required} onChange={() => {}} onFocus={() => trigger.current?.focus()} className="pointer-events-none absolute bottom-0 left-1/2 size-px opacity-0" />}
      <button ref={trigger} type="button" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} aria-label={ariaLabel} disabled={disabled}
        onClick={() => (open ? close() : openList())}
        className={`flex w-full items-center justify-between gap-3 rounded-lg border bg-white px-3 text-left transition-[border-color,box-shadow] disabled:cursor-not-allowed disabled:bg-canvas disabled:opacity-70 ${height} ${open ? "border-brand-600 shadow-[0_0_0_3px_rgba(45,52,65,.16)]" : "border-[#d5dcd8] hover:border-[#c3ccc7]"}`}>
        <span className={`min-w-0 flex-1 truncate ${selected ? "text-ink" : "text-muted"}`}>{selected ? selected.label : placeholder}</span>
        <ChevronDown className={`size-4 shrink-0 text-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className={`select-pop absolute z-[60] w-max min-w-full max-w-[min(360px,90vw)] overflow-hidden rounded-xl border border-line bg-white shadow-[0_18px_40px_-16px_rgba(20,22,26,.35)] ${dropUp ? "bottom-[calc(100%+6px)]" : "top-[calc(100%+6px)]"} ${alignRight ? "right-0" : "left-0"}`} style={{ minWidth: 240 }}>
          {showSearch && (
            <div className="select-search flex items-center gap-2 border-b border-line px-3">
              <Search className="size-4 shrink-0 text-muted" />
              {/* Host forms often style every input; these are set as important inline so the search box always looks the same. */}
              <input ref={(node) => { search.current = node; if (node) for (const [property, setting] of [["border", "0"], ["padding", "0"], ["background", "transparent"], ["box-shadow", "none"], ["outline", "0"], ["width", "auto"], ["border-radius", "0"], ["font-size", "13px"], ["height", "40px"], ["min-height", "0"]]) node.style.setProperty(property, setting, "important"); }}
                value={query} onChange={(event) => { setQuery(event.target.value); setActive(0); }} placeholder={searchPlaceholder} aria-label={searchPlaceholder} className="min-w-0 flex-1" />
            </div>
          )}
          <ul ref={list} id={listId} role="listbox" className="m-0 max-h-64 list-none overflow-y-auto p-1.5">
            {visible.length === 0 && <li className="px-3 py-6 text-center text-[13px] text-muted">No matches</li>}
            {visible.map((option, index) => {
              const isSelected = option.value === current;
              const heading = option.group && option.group !== visible[index - 1]?.group ? option.group : undefined;
              return (
                <li key={option.value} className="contents">{heading && <div role="presentation" className="px-2.5 pb-1 pt-2.5 text-[11px] font-semibold uppercase tracking-[.05em] text-muted">{heading}</div>}<div role="option" aria-selected={isSelected} data-index={index} onMouseEnter={() => setActive(index)} onMouseDown={(event) => event.preventDefault()} onClick={() => choose(option)}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] ${index === active ? "bg-[#f4f6f5]" : ""} ${isSelected ? "font-medium text-ink" : "text-ink"}`}>
                  <span className="min-w-0 flex-1"><span className="block truncate">{option.label}</span>{option.detail && <span className="block truncate text-[12px] font-normal text-muted">{option.detail}</span>}</span>
                  {isSelected && <Check className="size-4 shrink-0 text-brand-600" />}
                </div></li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
