/**
 * The roster as a board: one row per participant (or per worker), one column per day, each shift a card in its cell.
 * Cards drag to another day, and (by worker) to another worker; a "+" in any cell starts a shift for that person on
 * that day. The bar underneath counts shifts by status, and highlights the ones you pick.
 */
import { AlertTriangle, CalendarPlus, Repeat } from "lucide-react";
import { useMemo, useState, type DragEvent } from "react";
import { Tip } from "../../../components/Tip";

export type BoardStatus = "draft" | "published" | "open" | "in_progress" | "completed" | "cancelled";
export interface BoardCard {
  id: string; day: number; start: number; hours: number;
  participantKey: string; participant: string;
  workerKey?: string; worker?: string;
  status: BoardStatus; locked: boolean; location?: string;
}
export type GroupBy = "participant" | "worker";
export const OPEN_ROW = "__open__";

const statusLook: Record<BoardStatus, { label: string; bar: string; card: string; text: string; dot: string }> = {
  draft: { label: "Unpublished", bar: "bg-[#9aa3ad]", card: "border-[#dfe3e8] bg-[#f6f7f9]", text: "text-[#5f6672]", dot: "bg-[#9aa3ad]" },
  published: { label: "Published", bar: "bg-[#1a80c4]", card: "border-[#cfe2f3] bg-[#eef6fd]", text: "text-[#1a5f9c]", dot: "bg-[#1a80c4]" },
  open: { label: "Open", bar: "bg-[#e29743]", card: "border-dashed border-[#efc48f] bg-[#fff6eb]", text: "text-[#94591d]", dot: "bg-[#e29743]" },
  in_progress: { label: "In progress", bar: "bg-brand-500", card: "border-[#dfe4e1] bg-[#f4f6f5]", text: "text-ink", dot: "bg-brand-500" },
  completed: { label: "Completed", bar: "bg-[#16815e]", card: "border-[#cfeadd] bg-[#eef8f3]", text: "text-[#16815e]", dot: "bg-[#16815e]" },
  cancelled: { label: "Cancelled", bar: "bg-[#c4c7c0]", card: "border-[#e5e7e3] bg-[#fafaf9] opacity-60", text: "text-[#6b6e66] line-through", dot: "bg-[#a3a69d]" },
};
const statusOrder: BoardStatus[] = ["draft", "published", "open", "in_progress", "completed", "cancelled"];
const clock = (hours: number) => {
  const total = Math.round(hours * 60);
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
};
const trimHours = (value: number) => `${value.toFixed(1).replace(/\.0$/, "")}h`;
const initials = (name: string) => name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
const avatarTones = ["bg-[#fee1c9] text-[#9a3712]", "bg-[#dbeafe] text-[#1a5f9c]", "bg-[#ede9fe] text-[#6d3fb0]", "bg-[#fce7f3] text-[#a8326b]", "bg-[#e3f5ec] text-[#16815e]"];
const tone = (name: string) => avatarTones[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % avatarTones.length];

export function RosterBoard({ cards, days, dayDate, todayDay, markers, canEdit, canCreate, onEdit, onCreate, onMove, groupBy, hideEmpty, fullscreen }: {
  cards: BoardCard[];
  days: number[];
  dayDate: (day: number) => Date;
  todayDay: number;
  markers?: Record<string, { repeats?: string; warning?: string }>;
  canEdit: boolean;
  canCreate: boolean;
  onEdit: (id: string) => void;
  onCreate: (day: number, who: { participantKey?: string; workerKey?: string }) => void;
  /** `workerKey`: undefined leaves the worker as is; null makes it an open shift. Resolves with an error message to show, if any. */
  onMove: (id: string, day: number, workerKey?: string | null) => Promise<string | void>;
  /** Chosen in the roster's toolbar, shared with the calendar and table. */
  groupBy: GroupBy;
  hideEmpty: boolean;
  fullscreen?: boolean;
}) {
  const [focus, setFocus] = useState<BoardStatus | null>(null);
  const [dragging, setDragging] = useState<BoardCard | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const inPeriod = useMemo(() => cards.filter((card) => days.includes(card.day)), [cards, days]);

  // Everyone who appears on the loaded roster gets a row, so a shift can be added even in a quiet week.
  const rows = useMemo(() => {
    const found = new Map<string, { key: string; name: string }>();
    for (const card of cards) {
      const key = groupBy === "participant" ? card.participantKey : card.workerKey ?? OPEN_ROW;
      if (!found.has(key)) found.set(key, { key, name: groupBy === "participant" ? card.participant : card.worker ?? "Open shifts" });
    }
    if (groupBy === "worker" && !found.has(OPEN_ROW)) found.set(OPEN_ROW, { key: OPEN_ROW, name: "Open shifts" });
    const list = [...found.values()].map((row) => {
      const mine = inPeriod.filter((card) => (groupBy === "participant" ? card.participantKey : card.workerKey ?? OPEN_ROW) === row.key && card.status !== "cancelled");
      return { ...row, shifts: mine.length, hours: mine.reduce((sum, card) => sum + card.hours, 0), warnings: mine.filter((card) => markers?.[card.id]?.warning).length };
    });
    return list.filter((row) => !hideEmpty || row.shifts > 0 || row.key === OPEN_ROW)
      .sort((a, b) => (a.key === OPEN_ROW ? -1 : b.key === OPEN_ROW ? 1 : a.name.localeCompare(b.name)));
  }, [cards, inPeriod, groupBy, hideEmpty, markers]);

  const counts = Object.fromEntries(statusOrder.map((status) => [status, inPeriod.filter((card) => card.status === status).length])) as Record<BoardStatus, number>;
  const rowOf = (card: BoardCard) => (groupBy === "participant" ? card.participantKey : card.workerKey ?? OPEN_ROW);
  const cellKey = (row: string, day: number) => `${row}|${day}`;

  const canDrop = (card: BoardCard, row: string, day: number): string | null => {
    if (rowOf(card) === row && card.day === day) return "same";
    if (groupBy === "participant" && rowOf(card) !== row) return "To move a shift to another participant, open it and create a new one. Drag along the row to change the day.";
    if (groupBy === "worker" && row !== OPEN_ROW) {
      const start = card.start, end = card.start + card.hours;
      const clash = inPeriod.find((other) => other.id !== card.id && other.status !== "cancelled" && other.workerKey === row && other.day === day && other.start < end && start < other.start + other.hours);
      if (clash) return `${clash.worker?.split(" ")[0] ?? "They"} already work${clash.worker ? "s" : ""} ${clock(clash.start)}–${clock(clash.start + clash.hours)} that day, with ${clash.participant}.`;
    }
    return null;
  };
  const drop = async (event: DragEvent, row: string, day: number) => {
    event.preventDefault();
    setOver(null);
    const card = dragging;
    setDragging(null);
    if (!card) return;
    const problem = canDrop(card, row, day);
    if (problem === "same") return;
    if (problem) { setNotice(problem); return; }
    const workerKey = groupBy === "worker" && row !== rowOf(card) ? (row === OPEN_ROW ? null : row) : undefined;
    const message = await onMove(card.id, day, workerKey).catch((error: Error) => error.message || "That move couldn’t be saved.");
    setNotice(message || "");
  };

  const columns = `minmax(200px,230px) repeat(${days.length}, minmax(${days.length > 7 ? 128 : 150}px, 1fr))`;
  return (
    <section className="grid gap-3">
      {notice && <p role="status" className="m-0 flex items-start justify-between gap-3 rounded-xl border border-[#f3e4b8] bg-[#fdf8e7] px-3.5 py-2.5 text-[13px] text-[#6f5510]"><span>{notice}</span><button className="border-0 bg-transparent p-0 text-[12px] font-semibold text-[#6f5510] underline" onClick={() => setNotice("")}>Dismiss</button></p>}

      <div className={`overflow-auto rounded-[14px] border border-line bg-white [scrollbar-width:thin] ${fullscreen ? "max-h-[calc(100vh-210px)]" : "max-h-[calc(100dvh-300px)] min-h-[420px]"}`}>
        <div role="grid" aria-label={`Roster board by ${groupBy}`} className="grid min-w-max" style={{ gridTemplateColumns: columns }}>
          {/* Header row */}
          <div role="columnheader" className="sticky left-0 top-0 z-30 flex items-center border-b border-r border-line bg-white px-4 text-[11px] font-semibold uppercase tracking-[.06em] text-muted">{groupBy === "participant" ? "Participant" : "Worker"}</div>
          {days.map((day) => {
            const date = dayDate(day);
            const weekend = date.getDay() === 0 || date.getDay() === 6;
            const today = day === todayDay;
            return (
              <div role="columnheader" key={day} className={`sticky top-0 z-20 grid justify-items-center border-b border-r border-line py-2 text-center last:border-r-0 ${today ? "bg-[#f4f6f5]" : weekend ? "bg-[#fdf3f4]" : "bg-white"}`}>
                <span className={`text-[11px] font-semibold uppercase tracking-[.06em] ${today ? "text-ink" : "text-muted"}`}>{date.toLocaleDateString("en-AU", { weekday: "short" })}</span>
                <strong className={`text-[18px] leading-6 ${today ? "text-ink" : "text-ink"}`}>{date.getDate()}</strong>
                {today ? <span className="rounded-full bg-brand-600 px-1.5 text-[10px] font-semibold text-[#fff]">Today</span> : weekend ? <span className="text-[10px] font-medium text-[#b54d61]">Weekend</span> : <span className="h-[15px]" />}
              </div>
            );
          })}

          {rows.length === 0 && <div className="col-span-full p-10 text-center text-sm text-muted">No shifts in this period{hideEmpty ? " for anyone" : ""}.</div>}
          {rows.map((row) => (
            <div role="row" key={row.key} className="contents">
              <div role="rowheader" className="sticky left-0 z-10 flex min-h-[96px] items-start gap-2.5 border-b border-r border-line bg-white px-3 py-3">
                {row.key === OPEN_ROW
                  ? <span className="grid size-8 shrink-0 place-items-center rounded-full border border-dashed border-[#efc48f] bg-[#fff6eb] text-[13px] font-bold text-[#94591d]">?</span>
                  : <span className={`grid size-8 shrink-0 place-items-center rounded-full text-[11px] font-semibold ${tone(row.name)}`}>{initials(row.name)}</span>}
                <span className="min-w-0">
                  <strong className="block truncate text-[13px] font-semibold text-ink">{row.name}</strong>
                  <span className="block text-[11.5px] text-muted tabular-nums">{trimHours(row.hours)} · {row.shifts} {row.shifts === 1 ? "shift" : "shifts"}</span>
                  {row.warnings > 0 && <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#94591d]"><AlertTriangle size={11} />{row.warnings} to check</span>}
                </span>
              </div>
              {days.map((day) => {
                const date = dayDate(day);
                const weekend = date.getDay() === 0 || date.getDay() === 6;
                const key = cellKey(row.key, day);
                const here = inPeriod.filter((card) => rowOf(card) === row.key && card.day === day).sort((a, b) => a.start - b.start);
                const dropProblem = dragging ? canDrop(dragging, row.key, day) : null;
                const isOver = over === key && dragging;
                return (
                  <div role="gridcell" key={key}
                    onDragOver={(event) => { if (!dragging) return; event.preventDefault(); event.dataTransfer.dropEffect = dropProblem && dropProblem !== "same" ? "none" : "move"; if (over !== key) setOver(key); }}
                    onDragLeave={() => { if (over === key) setOver(null); }}
                    onDrop={(event) => void drop(event, row.key, day)}
                    className={`group relative grid content-start gap-1.5 border-b border-r border-line p-1.5 last:border-r-0 ${day === todayDay ? "bg-[#fafbfa]/60" : weekend ? "bg-[#fdf7f8]" : ""} ${isOver ? (dropProblem && dropProblem !== "same" ? "bg-[#fbe6ea]! outline-2 -outline-offset-2 outline-dashed outline-[#df6177]" : "bg-[#f4f6f5]! outline-2 -outline-offset-2 outline-dashed outline-brand-400") : ""}`}>
                    {here.map((card) => {
                      const look = statusLook[card.status];
                      const marker = markers?.[card.id];
                      const counterpart = groupBy === "participant" ? (card.worker ?? "No worker yet") : card.participant;
                      const dim = focus && focus !== card.status;
                      const movable = canEdit && !card.locked;
                      return (
                        <button key={card.id} type="button" draggable={movable}
                          onDragStart={(event) => { setDragging(card); setNotice(""); event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", card.id); }}
                          onDragEnd={() => { setDragging(null); setOver(null); }}
                          onClick={() => onEdit(card.id)}
                          title={`${card.participant} · ${card.worker ?? "Open shift"} · ${clock(card.start)}–${clock(card.start + card.hours)}${card.location ? ` · ${card.location}` : ""}`}
                          className={`relative overflow-hidden rounded-lg border py-1.5 pl-3 pr-2 text-left transition-all ${look.card} ${movable ? "cursor-grab active:cursor-grabbing hover:-translate-y-px hover:shadow-[0_8px_16px_-10px_rgba(20,22,26,.4)]" : "cursor-pointer"} ${dim ? "opacity-25" : ""} ${dragging?.id === card.id ? "opacity-40" : ""}`}>
                          <i className={`absolute inset-y-0 left-0 w-[3px] ${look.bar}`} aria-hidden />
                          <span className="flex items-center justify-between gap-1">
                            <strong className="truncate text-[12px] font-semibold text-ink">{counterpart}</strong>
                            <span className="flex shrink-0 items-center gap-0.5 text-muted">
                              {marker?.repeats && <Tip text={marker.repeats}><Repeat size={11} /></Tip>}
                              {marker?.warning && <Tip text={marker.warning}><AlertTriangle size={11} className="text-[#b8901f]" /></Tip>}
                            </span>
                          </span>
                          <span className="block text-[11px] text-copy tabular-nums">{clock(card.start)}–{clock(card.start + card.hours)}</span>
                          <span className={`block text-[10.5px] font-semibold ${look.text}`}>{look.label}</span>
                        </button>
                      );
                    })}
                    {canCreate && (
                      <button type="button" onClick={() => onCreate(day, groupBy === "participant" ? { participantKey: row.key } : { workerKey: row.key === OPEN_ROW ? undefined : row.key })}
                        aria-label={`Add a shift for ${row.name} on ${date.toLocaleDateString("en-AU", { weekday: "long", day: "numeric", month: "long" })}`}
                        className={`mx-auto grid size-7 place-items-center rounded-full border border-dashed border-[#c9d6e3] bg-white text-[#7a8aa0] transition-opacity hover:border-[#aab3ae] hover:text-ink focus-visible:opacity-100 ${here.length ? "opacity-0 group-hover:opacity-100" : "opacity-60 group-hover:opacity-100"}`}>
                        <CalendarPlus size={13} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2" role="group" aria-label="Shifts by status in this period">
        {statusOrder.map((status) => (
          <button key={status} onClick={() => setFocus(focus === status ? null : status)} aria-pressed={focus === status}
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-colors ${focus === status ? "border-ink bg-ink text-white" : "border-line bg-white text-copy hover:border-[#c9d0cc]"}`}>
            <i className={`size-2 rounded-full ${statusLook[status].dot}`} aria-hidden /><strong className="font-semibold tabular-nums">{counts[status]}</strong>{statusLook[status].label}
          </button>
        ))}
        {focus && <button onClick={() => setFocus(null)} className="border-0 bg-transparent text-[12px] font-semibold text-ink">Show all</button>}
      </div>
    </section>
  );
}
