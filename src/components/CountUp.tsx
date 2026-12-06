import { useEffect, useRef, useState } from "react";

/**
 * Animates the first number inside a formatted value ("$18,420", "96%", "28 / 32 hrs")
 * from zero to its final amount, keeping prefix, suffix, separators and decimals.
 * Renders the final value immediately when motion is reduced or nothing numeric is found.
 */
export function CountUp({ value, duration = 900 }: { value: string; duration?: number }) {
  const match = /^(\D*)(\d[\d,]*(?:\.\d+)?)(.*)$/s.exec(value);
  const target = match ? Number(match[2].replace(/,/g, "")) : NaN;
  const decimals = match?.[2].split(".")[1]?.length ?? 0;
  const [shown, setShown] = useState(value);
  const frame = useRef(0);

  useEffect(() => {
    if (!match || !Number.isFinite(target) || target === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(value); return; }
    const grouped = match[2].includes(",");
    const format = (amount: number) => `${match[1]}${amount.toLocaleString("en-AU", { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: grouped })}${match[3]}`;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 4);
      setShown(progress === 1 ? value : format(target * eased));
      if (progress < 1) frame.current = requestAnimationFrame(tick);
    };
    setShown(format(0));
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, duration]);

  return <span aria-label={value}>{shown}</span>;
}
