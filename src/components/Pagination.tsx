import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Select } from "./Select";

const SIZES = [10, 25, 50];

/** Client-side paging for a list. Returns the visible slice plus props for <Pagination />. */
/** `sizes`: the "Rows" choices; the first is also the smallest list that shows the footer. */
export function usePagination<T>(items: readonly T[], initialSize = 10, sizes: readonly number[] = SIZES) {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(initialSize);
  const pages = Math.max(1, Math.ceil(items.length / size));
  // Filtering or deleting can shrink the list below the current page.
  useEffect(() => { if (page > pages) setPage(pages); }, [page, pages]);
  const current = Math.min(page, pages);
  const pageItems = useMemo(() => items.slice((current - 1) * size, current * size), [items, current, size]);
  return { pageItems, pagination: { page: current, pages, size, total: items.length, sizes, onPage: setPage, onSize: (next: number) => { setSize(next); setPage(1); } } };
}

type Props = Omit<ReturnType<typeof usePagination>["pagination"], "sizes"> & { sizes?: readonly number[]; label?: string; className?: string };

/** Table footer: "Showing 1–10 of 38", rows per page, and page controls. Hidden when there is nothing to page. */
export function Pagination({ page, pages, size, total, sizes = SIZES, onPage, onSize, label = "records", className = "" }: Props) {
  if (total <= sizes[0]!) return null;
  const from = (page - 1) * size + 1;
  const to = Math.min(total, page * size);
  const numbers = Array.from({ length: pages }, (_, index) => index + 1).filter((number) => number === 1 || number === pages || Math.abs(number - page) <= 1);
  const step = "grid size-8 place-items-center rounded-lg border border-[#d5dcd8] bg-white text-copy transition-colors hover:bg-[#f1f5f3] disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <nav aria-label={`${label} pagination`} className={`flex flex-wrap items-center justify-between gap-3 border-t border-[#ecf0ed] bg-white px-4 py-3 text-[12.5px] text-muted ${className}`}>
      <p className="m-0" aria-live="polite">Showing <strong className="font-semibold text-ink">{from}–{to}</strong> of <strong className="font-semibold text-ink">{total}</strong> {label}</p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2">Rows
          <Select size="sm" className="w-[84px]" ariaLabel="Rows per page" value={String(size)} onChange={(next) => onSize(Number(next))} options={sizes.map((option) => ({ value: String(option), label: String(option) }))} />
        </label>
        <div className="flex items-center gap-1">
          <button type="button" className={step} onClick={() => onPage(page - 1)} disabled={page === 1} aria-label="Previous page"><ChevronLeft className="size-4" /></button>
          {numbers.map((number, index) => (
            <span key={number} className="flex items-center gap-1">
              {index > 0 && number - numbers[index - 1] > 1 && <span className="px-1 text-[#a3a69d]">…</span>}
              <button type="button" onClick={() => onPage(number)} aria-current={number === page ? "page" : undefined} className={`grid size-8 place-items-center rounded-lg text-[12.5px] font-medium transition-colors ${number === page ? "bg-brand-600 text-white shadow-[0_4px_10px_-4px_rgba(45,52,65,.7)]" : "text-copy hover:bg-[#f1f5f3]"}`}>{number}</button>
            </span>
          ))}
          <button type="button" className={step} onClick={() => onPage(page + 1)} disabled={page === pages} aria-label="Next page"><ChevronRight className="size-4" /></button>
        </div>
      </div>
    </nav>
  );
}
