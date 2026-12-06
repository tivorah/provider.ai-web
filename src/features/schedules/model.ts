import type { AvailabilityWindow, TeamAvailability } from "../../liveApi";

/** ISO weekdays, Monday first. */
export const weekdays = [
  { day: 1, short: "Mon", letter: "M", long: "Monday", plural: "Mondays" },
  { day: 2, short: "Tue", letter: "T", long: "Tuesday", plural: "Tuesdays" },
  { day: 3, short: "Wed", letter: "W", long: "Wednesday", plural: "Wednesdays" },
  { day: 4, short: "Thu", letter: "T", long: "Thursday", plural: "Thursdays" },
  { day: 5, short: "Fri", letter: "F", long: "Friday", plural: "Fridays" },
  { day: 6, short: "Sat", letter: "S", long: "Saturday", plural: "Saturdays" },
  { day: 7, short: "Sun", letter: "S", long: "Sunday", plural: "Sundays" },
] as const;

export const minutesOf = (time: string) => { const [h, m] = time.split(":").map(Number); return (h ?? 0) * 60 + (m ?? 0); };
/** "09:30" → "9:30 am"; "24:00" → "midnight". */
export function clock(time: string) {
  if (time === "24:00") return "midnight";
  const minutes = minutesOf(time); const h = Math.floor(minutes / 60), m = minutes % 60;
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
}
export const overnight = (start: string, end: string) => minutesOf(end) <= minutesOf(start);
export function length(start: string, end: string) {
  const minutes = (minutesOf(end) - minutesOf(start) + 1440) % 1440 || 1440;
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  return `${hours ? `${hours}h` : ""}${rest ? ` ${rest}m` : ""}`.trim();
}
const dateFormat = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
/** "2026-12-03" → "Thu 3 Dec". */
export const dayLabel = (date: string) => dateFormat.format(new Date(`${date}T00:00:00Z`));
const longDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const longDay = (date: string) => longDate.format(new Date(`${date}T00:00:00Z`));
export const todayLocal = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; };
export const addDays = (date: string, days: number) => { const at = new Date(`${date}T00:00:00Z`); at.setUTCDate(at.getUTCDate() + days); return at.toISOString().slice(0, 10); };

/** Whether one worker's weekly hours cover a schedule's days and times, and the days they do not. */
export function availabilityGaps(worker: Pick<TeamAvailability, "set" | "windows"> | undefined, days: number[], start: string, end: string): string[] {
  if (!worker?.set) return [];
  const covers = (day: number, from: number, to: number) => worker.windows.some((window) => window.weekday === day && minutesOf(window.starts) <= from && (window.ends === "24:00" ? 1440 : minutesOf(window.ends)) >= to);
  return days.filter((day) => (overnight(start, end)
    ? !(covers(day, minutesOf(start), 1440) && covers((day % 7) + 1, 0, minutesOf(end)))
    : !covers(day, minutesOf(start), minutesOf(end)))).map((day) => weekdays[day - 1]!.plural);
}

/** The weekly hours as short lines: "Mon to Fri, 7 am to 7 pm". Days with the same hours are grouped. */
export function windowsSummary(windows: AvailabilityWindow[]): string[] {
  const byDay = weekdays.map(({ day }) => windows.filter((window) => window.weekday === day).map((window) => `${clock(window.starts)} to ${clock(window.ends)}`).join(", "));
  const lines: string[] = [];
  let index = 0;
  while (index < 7) {
    const hours = byDay[index];
    let last = index;
    while (last + 1 < 7 && byDay[last + 1] === hours) last += 1;
    if (hours) lines.push(`${last > index ? `${weekdays[index]!.short} to ${weekdays[last]!.short}` : weekdays[index]!.short}, ${hours}`);
    index = last + 1;
  }
  return lines;
}

/** Ready-made weekly hours to start from. */
export const availabilityPresets: Array<{ label: string; windows: AvailabilityWindow[] }> = [
  { label: "Weekdays 9 to 5", windows: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, starts: "09:00", ends: "17:00" })) },
  { label: "Weekdays 7 to 7", windows: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, starts: "07:00", ends: "19:00" })) },
  { label: "Weekends", windows: [6, 7].map((weekday) => ({ weekday, starts: "00:00", ends: "24:00" })) },
  { label: "Any time", windows: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, starts: "00:00", ends: "24:00" })) },
];
