import { isFiltering, OPEN_SHIFTS, RosterFilter, RosterFilterChips, storedFilter, storeFilter, type RosterFilterOption, type RosterFilterValue } from "./components/RosterFilter";
import { PageHeader } from "../../components/PageHeader";
import { ImportButton } from "../integrations/live/ImportButton";
import {
  AlertTriangle, CalendarDays, Check, CheckCircle2, ChevronDown, ChevronRight, Clock3, Filter, Info,
  LayoutGrid, List, MapPin, Send, UserRound, Maximize2, Minimize2, MoreHorizontal, Plus, RefreshCcw, Search, Sparkles,
  UsersRound, X,
} from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { rosterShifts } from "../../mocks/mockDomain";
import type { Shift } from "../../types";
import { formatShiftTime } from "../../utils/formatters";
import { Pagination, usePagination } from "../../components/Pagination";
import { RosterSkeleton, TableSkeleton } from "../../components/Skeleton";
import { ShiftEditor } from "./components/ShiftEditor";
import { CalendarPersonPicker } from "./components/CalendarPersonPicker";
import { OPEN_ROW, RosterBoard, type BoardCard, type BoardStatus, type GroupBy } from "./components/RosterBoard";

const shiftColourClasses: Record<string, string> = {
  violet: "border-[#5e9ce3] bg-[#edf5ff] text-[#487fbd]",
  mint: "border-[#2aaa7d] bg-[#e9f7f2] text-[#21765a]",
  amber: "border-[#e29743] bg-[#fff3e4] text-[#996023]",
  rose: "border-[#da5d73] bg-[#ffebee] text-[#a04456]",
  blue: "border-[#4b94ce] bg-[#eaf4fd] text-[#316d9e]",
};
const shiftDropColours: Record<string, { line: string; label: string }> = {
  violet: { line: "#5e9ce3", label: "#4681c5" },
  mint: { line: "#2aaa7d", label: "#21765a" },
  amber: { line: "#e29743", label: "#996023" },
  rose: { line: "#da5d73", label: "#a04456" },
  blue: { line: "#4b94ce", label: "#316d9e" },
};

const mockRosterStartDate = new Date(2026, 7, 3);
const rosterDate = (base: Date, day: number) => {
  const date = new Date(base);
  date.setDate(date.getDate() + day);
  return date;
};
const rosterDayLabel = (base: Date, day: number) =>
  rosterDate(base, day).toLocaleDateString("en-AU", { weekday: "short", day: "numeric" });
const rosterDayFromDateInput = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  return Math.round(
    (Date.UTC(year, month - 1, day) - Date.UTC(2026, 7, 3)) / 86_400_000,
  );
};
const rosterRangeLabel = (base: Date, startDay: number, endDay: number) => {
  const start = rosterDate(base, startDay);
  const end = rosterDate(base, endDay);
  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  return sameMonth
    ? `${start.getDate()}–${end.toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" })}`
    : `${start.toLocaleDateString("en-AU", { day: "numeric", month: "short" })}–${end.toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" })}`;
};


type BoardShift = (typeof rosterShifts)[number] & {
  breakMinutes?: number;
  startsAt?: string;
  location?: string;
  draft?: boolean;
  /** Real length in hours (the board clips overnight shifts at midnight). */
  hours?: number;
  /** Completed and in-progress shifts cannot be moved, resized or edited (the API rejects them). */
  locked?: boolean;
  /** True lifecycle status for the card pill; mock shifts derive it from `status`. */
  badge?: ShiftBadge;
  /** Live shifts carry ids, so the filter tells apart two people with the same name. */
  workerId?: string;
  participantId?: string;
};
type ShiftBadge = "completed" | "in_progress" | "confirmed" | "draft" | "open" | "review" | "cancelled";
const badgeMeta: Record<ShiftBadge, { label: string; pill: string; dot: string }> = {
  // Status is shown as coloured text, with no filled background, and each status has its own colour.
  completed: { label: "✓ Completed", pill: "text-[#16815e]", dot: "bg-[#16815e]" },
  in_progress: { label: "● In progress", pill: "text-ink", dot: "bg-brand-500" },
  confirmed: { label: "Confirmed", pill: "text-[#1a5f9c]", dot: "bg-[#1a80c4]" },
  draft: { label: "Draft", pill: "text-[#5f6672]", dot: "bg-[#9aa3ad]" },
  open: { label: "Needs worker", pill: "text-[#94591d]", dot: "bg-[#e29743]" },
  review: { label: "Needs review", pill: "text-[#b54d61]", dot: "bg-[#df6177]" },
  cancelled: { label: "Cancelled", pill: "text-[#6b6e66] line-through decoration-[#9a9d94]", dot: "bg-[#a3a69d]" },
};
const badgeFor = (shift: BoardShift): ShiftBadge =>
  shift.badge ?? (shift.status === "open" ? "open" : shift.status === "warning" ? "review" : "confirmed");

/** Live (API-backed) mode. When provided the board renders real shifts and routes changes to the caller. */
export interface RosterLiveOptions {
  shifts: Shift[];
  /** Opens the API-backed create form. Omit to hide shift creation. */
  onCreate?: (startsAt?: Date, prefill?: { participantId?: string; employeeId?: string }) => void;
  /** Opens the API-backed edit form for a shift. */
  onEdit?: (shiftId: string) => void;
  /** Persists a move or resize. Should update optimistically and reject (after rolling back) on failure. */
  onUpdate?: (shiftId: string, patch: { startsAt?: string; endsAt?: string; employeeId?: string | null; status?: "draft" | "published" }) => Promise<unknown>;
  /** Shows shimmer placeholders in place of the board / table while the first load is in flight. */
  loading?: boolean;
  /** Error / empty banner rendered above the board. */
  notice?: ReactNode;
  /** The caller's create/edit modal. Rendered inside the board's full-screen container while expanded. */
  overlay?: ReactNode;
  /** Per shift: made from a repeating schedule, and/or its worker is away or outside their hours. */
  markers?: Record<string, { repeats?: string; warning?: string }>;
  /** Extra buttons in the page header (for example, repeating schedules). */
  headerActions?: ReactNode;
  /** A worker's email by id, shown when two workers share a name so they can be told apart. */
  workerDetails?: Record<string, string>;
}

type RosterLayout = "Calendar" | "Board" | "Table";
type RosterPeriod = "Day" | "Week" | "Fortnight";
const rosterLayouts: { value: RosterLayout; icon: typeof CalendarDays; hint: string }[] = [
  { value: "Board", icon: LayoutGrid, hint: "One row per participant or worker" },
  { value: "Calendar", icon: CalendarDays, hint: "Shifts on a timeline by hour" },
  { value: "Table", icon: List, hint: "Every shift as a sortable list" },
];
const rosterPeriods = ["Day", "Week", "Fortnight"] as const;

const tableColumns = [
  { key: "date", label: "Date" },
  { key: "time", label: "Time" },
  { key: "duration", label: "Duration" },
  { key: "participant", label: "Participant" },
  { key: "worker", label: "Worker" },
  { key: "service", label: "Service" },
  { key: "status", label: "Status" },
] as const;
type TableSortKey = (typeof tableColumns)[number]["key"];
/** Pill text: an unassigned draft shows both facts. */
const badgeLabelFor = (shift: BoardShift) =>
  badgeFor(shift) === "open" && shift.draft ? "Draft · needs worker" : badgeMeta[badgeFor(shift)].label;
const statusLabelFor = (shift: BoardShift) => badgeLabelFor(shift).replace("✓ ", "");
/** The board places shifts in the browser's local time, so label the axis with that zone (e.g. "ACDT"). */
const localTimeZoneLabel =
  new Intl.DateTimeFormat("en-AU", { timeZoneName: "short" }).formatToParts(new Date()).find((part) => part.type === "timeZoneName")?.value ?? "Local";
const formatHours = (hours: number) => `${hours.toFixed(2).replace(/\.?0+$/, "")}h`;

const liveColours = ["violet", "mint", "amber", "rose", "blue"];
const startOfWeek = (value: Date) => {
  const date = new Date(value.getFullYear(), value.getMonth(), value.getDate());
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return date;
};
const dayIndexFrom = (base: Date, value: Date) =>
  Math.round(
    (Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()) -
      Date.UTC(base.getFullYear(), base.getMonth(), base.getDate())) /
      86_400_000,
  );
const colourFor = (key: string) => {
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return liveColours[Math.abs(hash) % liveColours.length];
};
/** Maps API shifts onto the board's day/hour grid relative to `base` (a local Monday). */
export function toBoardShifts(apiShifts: Shift[], base: Date): BoardShift[] {
  return apiShifts
    .map((shift) => {
      const startsAt = new Date(shift.startsAt);
      const endsAt = new Date(shift.endsAt);
      const start = startsAt.getHours() + startsAt.getMinutes() / 60;
      const hours = Math.max(0.25, (endsAt.getTime() - startsAt.getTime()) / 3_600_000);
      const briefLine = shift.notes.split("\n")[0].trim();
      const badge: ShiftBadge =
        shift.status === "cancelled" ? "cancelled"
        : shift.status === "completed" ? "completed"
        : shift.status === "in_progress" ? "in_progress"
        : !shift.employeeId ? "open"
        : shift.status === "draft" ? "draft"
        : "confirmed";
      return {
        id: shift.id,
        day: dayIndexFrom(base, startsAt),
        start,
        // The grid is a single 24h column; overnight shifts are clipped at midnight.
        duration: Math.min(hours, 24 - start),
        participant: shift.participantName,
        worker: shift.employeeId ? shift.workerName ?? "Assigned worker" : "Open shift",
        service: briefLine.length > 60 ? `${briefLine.slice(0, 57)}…` : briefLine || shift.location || "Support shift",
        // Board summary buckets: open = needs a worker, warning = draft (not visible to workers), confirmed = everything else.
        // Cancelled shifts stay visible on the board but sit outside every count, total and clash check.
        status: badge === "cancelled" ? "cancelled" : badge === "open" ? "open" : badge === "draft" ? "warning" : "confirmed",
        margin: 0,
        colour: colourFor(shift.participantId),
        startsAt: shift.startsAt,
        location: shift.location,
        draft: shift.status === "draft",
        hours,
        locked: badge === "completed" || badge === "in_progress" || badge === "cancelled",
        badge,
        workerId: shift.employeeId,
        participantId: shift.participantId,
      };
    });
}

export function RosterPage({ createRequest = 0, live }: { createRequest?: number; live?: RosterLiveOptions }) {
  const rosterFullscreenRef = useRef<HTMLDivElement>(null);
  const rosterBoardRef = useRef<HTMLElement>(null);
  const rosterScrollRef = useRef<HTMLDivElement>(null);
  const [weekDayWidth, setWeekDayWidth] = useState(120);
  const [horizontalScroll, setHorizontalScroll] = useState({ left: false, right: false });
  const [isRosterFullscreen, setIsRosterFullscreen] = useState(false);
  // Two choices: how shifts are laid out, and how many days are shown. Each layout works with every period.
  const remembered = <T extends string>(key: string, options: readonly T[], fallback: T): T => {
    const saved = typeof window === "undefined" ? null : window.localStorage.getItem(key);
    return saved && (options as readonly string[]).includes(saved) ? (saved as T) : fallback;
  };
  const remember = (key: string, value: string) => { try { window.localStorage.setItem(key, value); } catch { /* storage blocked */ } };
  // The roster always opens on the Board; the period (day, week, fortnight) is remembered.
  const [layout, setLayout] = useState<RosterLayout>("Board");
  const [view, setViewState] = useState<RosterPeriod>(() => remembered("provider-ai-roster-period", rosterPeriods, "Week"));
  const setView = (next: RosterPeriod) => { setViewState(next); remember("provider-ai-roster-period", next); };
  // Shared by every layout: whose name leads (and colours the calendar), and whether people or days with no shifts are hidden.
  const [groupBy, setGroupByState] = useState<GroupBy>(() => remembered("provider-ai-roster-board-group", ["participant", "worker"] as const, "participant"));
  const [hideEmpty, setHideEmptyState] = useState(() => typeof window !== "undefined" && window.localStorage.getItem("provider-ai-roster-hide-empty") === "true");
  const setGroupBy = (next: GroupBy) => { setGroupByState(next); remember("provider-ai-roster-board-group", next); };
  const setHideEmpty = (next: boolean) => { setHideEmptyState(next); remember("provider-ai-roster-hide-empty", String(next)); };
  const [publishing, setPublishing] = useState(false);
  const [localShifts, setShifts] = useState<BoardShift[]>(rosterShifts);
  // Live mode anchors the board on the real current week (Monday, local time); mock mode keeps its fixed demo week.
  const liveBase = useMemo(() => startOfWeek(new Date()), []);
  const base = live ? liveBase : mockRosterStartDate;
  const liveApiShifts = live?.shifts;
  const liveBoardShifts = useMemo(
    () => (liveApiShifts ? toBoardShifts(liveApiShifts, liveBase) : null),
    [liveApiShifts, liveBase],
  );
  const shifts = liveBoardShifts ?? localShifts;
  // Narrowing to some workers or participants changes what is drawn, never what is checked: clashes still look at everyone.
  const [filter, setFilter] = useState<RosterFilterValue>(storedFilter);
  const changeFilter = (next: RosterFilterValue) => { const kept = { ...next, labels: next.labels ?? filter.labels }; setFilter(kept); storeFilter(kept); };
  const workerKey = (shift: BoardShift) => (shift.worker === "Open shift" ? OPEN_SHIFTS : shift.workerId ?? shift.worker);
  const participantKey = (shift: BoardShift) => shift.participantId ?? shift.participant;
  const boardShifts = useMemo(() => (isFiltering(filter) ? shifts.filter((shift) => (!filter.workers.length || filter.workers.includes(workerKey(shift))) && (!filter.participants.length || filter.participants.includes(participantKey(shift)))) : shifts), [shifts, filter]);
  const hasLiveShifts = Boolean(liveBoardShifts?.length);
  const todayDay = live ? dayIndexFrom(liveBase, new Date()) : 0;
  const canCreate = !live || Boolean(live.onCreate);
  const canEdit = !live || Boolean(live.onUpdate);
  const [resizing, setResizing] = useState<{ id: string; duration: number } | null>(null);
  const suppressClickRef = useRef(false);
  const resizingRef = useRef(false);
  const [tableSort, setTableSort] = useState<{ key: TableSortKey; direction: 1 | -1 }>({ key: "date", direction: 1 });
  const [toast, setToast] = useState("");
  const [errorToast, setErrorToast] = useState("");
  const [draggingId, setDraggingId] = useState("");
  const [dropPreview, setDropPreview] = useState<{
    day: number;
    start: number;
    conflict: string;
  } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [draftSlot, setDraftSlot] = useState<{
    day: number;
    start: number;
  } | null>(null);
  const [editingShiftId, setEditingShiftId] = useState<string | null>(null);
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDay, setSelectedDay] = useState(todayDay);
  const periodStartDay = weekOffset * 7;
  const displayDayCount = view === "Day" ? 1 : view === "Fortnight" ? 14 : 7;
  const displayDays = Array.from({ length: displayDayCount }, (_, index) => {
    const day = view === "Day" ? selectedDay : periodStartDay + index;
    return { label: rosterDayLabel(base, day), day };
  });
  const periodShifts = shifts.filter((shift) => displayDays.some(({ day }) => day === shift.day));
  const visiblePeriodShifts = boardShifts.filter((shift) => displayDays.some(({ day }) => day === shift.day));
  // Everyone on the loaded roster, with how many shifts each has in the period on screen.
  const filterOptions = (() => {
    const tally = (key: (shift: BoardShift) => string, name: (shift: BoardShift) => string) => {
      const found = new Map<string, RosterFilterOption>();
      for (const shift of shifts) { const id = key(shift); if (!found.has(id)) found.set(id, { key: id, label: id === OPEN_SHIFTS ? "No worker yet" : name(shift), count: 0 }); }
      for (const shift of periodShifts) if (shift.status !== "cancelled") found.get(key(shift))!.count += 1;
      return [...found.values()].sort((a, b) => (a.key === OPEN_SHIFTS ? -1 : b.key === OPEN_SHIFTS ? 1 : a.label.localeCompare(b.label)));
    };
    // Two people with the same name are different records: show something that tells them apart.
    const markTwins = (options: RosterFilterOption[], detail: (key: string) => string | undefined) => {
      const seen = new Map<string, number>();
      for (const option of options) seen.set(option.label, (seen.get(option.label) ?? 0) + 1);
      return options.map((option) => (seen.get(option.label)! > 1 ? { ...option, detail: detail(option.key) ?? "Another record with this name" } : option));
    };
    return {
      workers: markTwins(tally(workerKey, (shift) => shift.worker), (key) => live?.workerDetails?.[key]),
      participants: markTwins(tally(participantKey, (shift) => shift.participant), () => undefined),
    };
  })();
  const tableShifts = [...visiblePeriodShifts].sort((a, b) => {
    const byTime = a.day - b.day || a.start - b.start;
    const compare =
      tableSort.key === "date" || tableSort.key === "time"
        ? tableSort.key === "time" ? a.start - b.start || a.day - b.day : byTime
        : tableSort.key === "duration"
          ? (a.hours ?? a.duration) - (b.hours ?? b.duration)
          : tableSort.key === "status"
            ? statusLabelFor(a).localeCompare(statusLabelFor(b))
            : a[tableSort.key].localeCompare(b[tableSort.key]);
    return (compare || byTime) * tableSort.direction;
  });
  // The table lists shifts under a heading per participant or worker; everyone on the loaded roster gets a heading
  // unless "hide" is on, so quiet people (spare capacity) still show.
  const tableGroupKey = (shift: BoardShift) => (groupBy === "participant" ? participantKey(shift) : workerKey(shift));
  const tableItems = (() => {
    const groups = new Map<string, { key: string; name: string; shifts: BoardShift[] }>();
    for (const shift of boardShifts) {
      const key = tableGroupKey(shift);
      if (!groups.has(key)) groups.set(key, { key, name: groupBy === "participant" ? shift.participant : key === OPEN_SHIFTS ? "Open shifts" : shift.worker, shifts: [] });
    }
    for (const shift of tableShifts) groups.get(tableGroupKey(shift))?.shifts.push(shift);
    const ordered = [...groups.values()]
      .filter((group) => !hideEmpty || group.shifts.length)
      .sort((a, b) => (a.key === OPEN_SHIFTS ? -1 : b.key === OPEN_SHIFTS ? 1 : a.name.localeCompare(b.name)));
    return ordered.flatMap((group) => {
      const active = group.shifts.filter((shift) => shift.status !== "cancelled");
      const hours = active.reduce((sum, shift) => sum + (shift.hours ?? shift.duration), 0);
      return [
        { kind: "group" as const, id: `group-${group.key}`, name: group.name, count: active.length, hours, open: group.key === OPEN_SHIFTS },
        ...group.shifts.map((shift) => ({ kind: "shift" as const, id: shift.id, shift })),
      ];
    });
  })();
  const { pageItems: tablePageItems, pagination: tablePagination } = usePagination(tableItems, 50, [50, 100, 150, 200]);
  const liveInsight = (() => {
    const active = visiblePeriodShifts.filter((shift) => shift.status !== "cancelled");
    const total = active.length;
    const open = active.filter((shift) => shift.status === "open").sort((a, b) => a.day - b.day || a.start - b.start);
    const drafts = active.filter((shift) => shift.draft);
    const coverage = total ? Math.round(((total - open.length) / total) * 100) : 100;
    return {
      total,
      open,
      drafts,
      coverage,
      hours: active.reduce((sum, shift) => sum + shift.duration, 0),
      workers: new Set(active.filter((shift) => shift.status !== "open").map((shift) => shift.worker)).size,
    };
  })();
  const draggingShift = shifts.find((shift) => shift.id === draggingId);
  const dropColours = shiftDropColours[draggingShift?.colour ?? "violet"] ?? shiftDropColours.violet;
  const shiftLanes = useMemo(() => {
    const layout = new Map<string, { lane: number; laneCount: number }>();

    for (const day of new Set(boardShifts.map((shift) => shift.day))) {
      const dayShifts = boardShifts
        .filter((shift) => shift.day === day)
        .sort((a, b) => a.start - b.start || b.duration - a.duration);
      let cluster: Array<{ id: string; lane: number }> = [];
      let clusterEnd = -1;
      let laneEnds: number[] = [];

      const finishCluster = () => {
        const laneCount = Math.max(1, laneEnds.length);
        cluster.forEach(({ id, lane }) => layout.set(id, { lane, laneCount }));
        cluster = [];
        laneEnds = [];
      };

      dayShifts.forEach((shift) => {
        if (cluster.length && shift.start >= clusterEnd) finishCluster();
        const availableLane = laneEnds.findIndex((end) => end <= shift.start);
        const lane = availableLane === -1 ? laneEnds.length : availableLane;
        laneEnds[lane] = shift.start + shift.duration;
        cluster.push({ id: shift.id, lane });
        clusterEnd = Math.max(clusterEnd, shift.start + shift.duration);
      });
      if (cluster.length) finishCluster();
    }

    return layout;
  }, [boardShifts]);
  // On participants' calendars the worker is what changes between shifts, so it leads and sets the colour.
  const calendarLeadsWithWorker = filter.participants.length > 0 && filter.workers.length === 0;
  const calendarDays = (() => {
    if (!hideEmpty || view === "Day") return displayDays;
    const busy = displayDays.filter(({ day }) => visiblePeriodShifts.some((shift) => shift.day === day));
    return busy.length ? busy : displayDays;
  })();
  const dayColumnWidths = calendarDays.map(({ day }) => {
    if (view === "Day") return 120;
    const concurrentLanes = boardShifts.reduce(
      (maximum, shift) =>
        shift.day === day
          ? Math.max(maximum, shiftLanes.get(shift.id)?.laneCount ?? 1)
          : maximum,
      1,
    );
    return weekDayWidth * concurrentLanes;
  });
  const rosterCanvasMinWidth =
    56 + dayColumnWidths.reduce((total, width) => total + width, 0);
  const rosterCanvasWidth = view === "Day" ? "100%" : `${rosterCanvasMinWidth}px`;
  const rosterGridColumns =
    view === "Day"
      ? "56px minmax(120px, 1fr)"
      : `56px ${dayColumnWidths.map((width) => `${width}px`).join(" ")}`;

  useLayoutEffect(() => {
    const board = rosterBoardRef.current;
    if (!board) return;

    const syncWeekDayWidth = () => {
      setWeekDayWidth(Math.max(120, (board.clientWidth - 56) / 7));
    };
    syncWeekDayWidth();

    const observer = new ResizeObserver(syncWeekDayWidth);
    observer.observe(board);
    return () => observer.disconnect();
  }, []);

  const syncHorizontalControls = () => {
    const board = rosterBoardRef.current;
    if (!board) return;
    setHorizontalScroll({
      left: board.scrollLeft > 8,
      right: board.scrollLeft < board.scrollWidth - board.clientWidth - 8,
    });
  };

  useEffect(() => {
    const board = rosterBoardRef.current;
    if (!board) return;
    if (view !== "Fortnight") {
      board.scrollLeft = 0;
      setHorizontalScroll({ left: false, right: false });
      return;
    }

    const timer = window.setTimeout(() => {
      syncHorizontalControls();
      board.scrollTo({
        left: Math.min(260, board.scrollWidth - board.clientWidth),
        behavior: "smooth",
      });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [view, weekDayWidth]);

  useEffect(() => {
    const syncFullscreenState = () => {
      setIsRosterFullscreen(document.fullscreenElement === rosterFullscreenRef.current);
    };
    document.addEventListener("fullscreenchange", syncFullscreenState);
    return () => document.removeEventListener("fullscreenchange", syncFullscreenState);
  }, []);

  useEffect(() => {
    if (!isRosterFullscreen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const exitOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsRosterFullscreen(false);
    };
    window.addEventListener("keydown", exitOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", exitOnEscape);
    };
  }, [isRosterFullscreen]);

  const toggleRosterFullscreen = async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    if (rosterFullscreenRef.current?.requestFullscreen) {
      try {
        await rosterFullscreenRef.current.requestFullscreen();
        return;
      } catch {
        // Native full screen can be refused (permissions, embedded frames); fall back to the in-page overlay.
      }
    }
    setIsRosterFullscreen((current) => !current);
  };
  const conflictFor = (
    id: string,
    day: number,
    start: number,
    worker?: string,
    participant?: string,
    duration?: number,
  ) => {
    const moving = shifts.find((shift) => shift.id === id);
    const end = start + (duration ?? moving?.duration ?? 1);
    const workerName = worker ?? moving?.worker ?? "Open shift";
    const participantName = participant ?? moving?.participant ?? "";
    const clash = shifts.find(
      (shift) =>
        shift.id !== id &&
        shift.status !== "cancelled" &&
        shift.day === day &&
        start < shift.start + shift.duration &&
        end > shift.start &&
        (participantName === shift.participant ||
          (workerName !== "Open shift" && workerName === shift.worker)),
    );
    if (!clash) return "";
    return participantName === clash.participant
      ? `${participantName} already has a shift ${formatShiftTime(clash.start)}–${formatShiftTime(clash.start + clash.duration)}.`
      : `${workerName} is already rostered ${formatShiftTime(clash.start)}–${formatShiftTime(clash.start + clash.duration)}.`;
  };
  const snapDropTime = (clientY: number, element: HTMLElement, id: string) => {
    const rect = element.getBoundingClientRect();
    const duration = shifts.find((shift) => shift.id === id)?.duration ?? 1;
    return Math.min(
      24 - duration,
      Math.max(0, Math.round(((clientY - rect.top) / 56) * 4) / 4),
    );
  };
  const showError = (message: string) => {
    setErrorToast(message);
    window.setTimeout(() => setErrorToast(""), 4200);
  };
  /** Live mode: send the new timing to the API. The caller applies it optimistically and rolls back on failure. */
  const persistLiveTiming = (shift: BoardShift, day: number, start: number, hours: number, success: string, failure: string) => {
    if (!live?.onUpdate) return;
    const startsAt = rosterDate(liveBase, day);
    startsAt.setHours(Math.floor(start), Math.round((start % 1) * 60), 0, 0);
    const endsAt = new Date(startsAt.getTime() + hours * 3_600_000);
    live
      .onUpdate(shift.id, { startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() })
      .then(() => showToast(success))
      .catch((error: unknown) => showError(`${failure} ${error instanceof Error ? error.message : "Please try again."}`));
  };
  /** Ignore the click that the browser fires when the current pointer gesture ends. */
  const suppressNextClick = () => {
    suppressClickRef.current = true;
    const clear = () => {
      window.removeEventListener("pointerup", clear, true);
      window.setTimeout(() => (suppressClickRef.current = false), 0);
    };
    window.addEventListener("pointerup", clear, true);
    window.setTimeout(clear, 2000);
  };
  const startResize = (event: ReactPointerEvent<HTMLElement>, shift: BoardShift) => {
    // No preventDefault here: it would suppress the follow-up mousedown whose preventDefault blocks the card's native drag.
    event.stopPropagation();
    if (resizingRef.current) return;
    resizingRef.current = true;
    const originY = event.clientY;
    const original = shift.duration;
    let next = original;
    setResizing({ id: shift.id, duration: original });
    const onMove = (moveEvent: PointerEvent) => {
      next = Math.min(24 - shift.start, Math.max(0.25, Math.round((original + (moveEvent.clientY - originY) / 56) * 4) / 4));
      setResizing({ id: shift.id, duration: next });
    };
    const cleanUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      resizingRef.current = false;
      setResizing(null);
    };
    const onCancel = () => cleanUp();
    const onUp = () => {
      cleanUp();
      // Swallow the click that follows the pointer release so it doesn't open an editor.
      suppressClickRef.current = true;
      window.setTimeout(() => (suppressClickRef.current = false), 0);
      if (next === original) return;
      const conflict = conflictFor(shift.id, shift.day, shift.start, undefined, undefined, next);
      if (conflict) return showError(`Shift not resized. ${conflict}`);
      const message = `Shift now runs ${formatShiftTime(shift.start)}–${formatShiftTime(shift.start + next)} (${formatHours(next)}).`;
      if (live) return persistLiveTiming(shift, shift.day, shift.start, next, message, "Shift not resized.");
      setShifts((current) => current.map((item) => (item.id === shift.id ? { ...item, duration: next } : item)));
      showToast(message);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  };
  const moveShift = (id: string, day: number, start: number) => {
    const duration = shifts.find((shift) => shift.id === id)?.duration ?? 1;
    const snapped = Math.min(
      24 - duration,
      Math.max(0, Math.round(start * 4) / 4),
    );
    const conflict = conflictFor(id, day, snapped);
    setDraggingId("");
    setDropPreview(null);
    if (conflict) {
      setErrorToast(`Shift not moved. ${conflict}`);
      window.setTimeout(() => setErrorToast(""), 3600);
      return;
    }
    const dayName = displayDays.find((item) => item.day === day)?.label.split(" ")[0] ?? "day";
    if (live) {
      const moving = shifts.find((shift) => shift.id === id);
      if (moving) persistLiveTiming(moving, day, snapped, moving.hours ?? duration, `Shift moved to ${dayName} at ${formatShiftTime(snapped)}–${formatShiftTime(snapped + duration)}.`, "Shift not moved.");
      return;
    }
    setShifts((current) =>
      current.map((shift) =>
        shift.id === id ? { ...shift, day, start: snapped } : shift,
      ),
    );
    setToast(
      `Shift moved to ${displayDays.find((item) => item.day === day)?.label.split(" ")[0] ?? "day"} at ${formatShiftTime(snapped)}–${formatShiftTime(snapped + duration)}. Coverage, pay and margin recalculated.`,
    );
    window.setTimeout(() => setToast(""), 2600);
  };
  const saveShift = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const values = Object.fromEntries(formData.entries());
    const parseTime = (value: FormDataEntryValue) => {
      const [hour, minute] = value.toString().split(":").map(Number);
      return hour + minute / 60;
    };
    const start = parseTime(values.startTime);
    const end = parseTime(values.endTime);
    const duration = end - start;
    const breakMinutes = Number(values.breakMinutes);
    const day = rosterDayFromDateInput(values.date.toString());
    const worker = values.worker.toString();
    const participant = values.participant.toString();
    const recurrenceMonths = editingShiftId
      ? 0
      : Number(values.recurrenceMonths ?? 0);
    if (duration <= 0) {
      setErrorToast(
        "End time must be later than start time. Split overnight work into two dated shifts.",
      );
      return;
    }
    if (breakMinutes < 0 || breakMinutes >= duration * 60) {
      setErrorToast("Break time must be shorter than the total shift time.");
      return;
    }
    const selectedDays = editingShiftId
      ? [day]
      : formData.getAll("selectedDates").map((date) => rosterDayFromDateInput(date.toString()));
    if (selectedDays.length === 0) {
      setErrorToast("Select at least one day in the week for this shift.");
      return;
    }
    const occurrenceDays = [...new Set(selectedDays)].sort((a, b) => a - b);
    if (recurrenceMonths > 0) {
      const seriesEnd = rosterDate(mockRosterStartDate, day);
      seriesEnd.setMonth(seriesEnd.getMonth() + recurrenceMonths);
      for (const selectedOccurrenceDay of selectedDays) {
        for (let occurrenceDay = selectedOccurrenceDay + 7; rosterDate(mockRosterStartDate, occurrenceDay) <= seriesEnd; occurrenceDay += 7) {
          occurrenceDays.push(occurrenceDay);
        }
      }
      occurrenceDays.sort((a, b) => a - b);
    }
    const conflictingOccurrence = occurrenceDays
      .map((occurrenceDay) => ({
        day: occurrenceDay,
        conflict: conflictFor(
          editingShiftId ?? "new",
          occurrenceDay,
          start,
          worker,
          participant,
          duration,
        ),
      }))
      .find((occurrence) => occurrence.conflict);
    if (conflictingOccurrence) {
      const conflictDate = rosterDate(mockRosterStartDate, conflictingOccurrence.day).toLocaleDateString("en-AU", {
        weekday: "short",
        day: "numeric",
        month: "short",
      });
      setErrorToast(`Shift series not saved. ${conflictDate}: ${conflictingOccurrence.conflict}`);
      return;
    }
    const recordForDay = (occurrenceDay: number) => ({
      day: occurrenceDay,
      start,
      duration,
      breakMinutes,
      participant,
      worker,
      service: values.service.toString(),
      status: (worker === "Open shift" ? "open" : "confirmed") as "open" | "confirmed",
      margin: 29,
      colour: "violet",
    });
    setShifts((current) =>
      editingShiftId
        ? current.map((shift) =>
            shift.id === editingShiftId ? { ...shift, ...recordForDay(day) } : shift,
          )
        : [
            ...current,
            ...occurrenceDays.map((occurrenceDay, index) => ({
              id: `s-${Date.now()}-${index}`,
              ...recordForDay(occurrenceDay),
            })),
          ],
    );
    setCreateOpen(false);
    setDraftSlot(null);
    setEditingShiftId(null);
    setToast(
      editingShiftId
        ? `Shift updated for ${participant}, ${formatShiftTime(start)}–${formatShiftTime(end)}.`
        : recurrenceMonths > 0
          ? `${occurrenceDays.length} shifts created across ${selectedDays.length} weekday${selectedDays.length === 1 ? "" : "s"} for the next ${recurrenceMonths} month${recurrenceMonths === 1 ? "" : "s"}.`
          : `${occurrenceDays.length} shift${occurrenceDays.length === 1 ? "" : "s"} created for ${participant}, ${formatShiftTime(start)}–${formatShiftTime(end)}.`,
    );
  };
  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 3600);
  };
  const openCreate = (slot?: { day: number; start: number }) => {
    if (live) {
      if (!live.onCreate) return;
      if (!slot) return live.onCreate();
      const startsAt = rosterDate(liveBase, slot.day);
      startsAt.setHours(Math.floor(slot.start), Math.round((slot.start % 1) * 60), 0, 0);
      live.onCreate(startsAt);
      return;
    }
    setEditingShiftId(null);
    setDraftSlot(slot ?? null);
    if (slot) setSelectedDay(slot.day);
    setCreateOpen(true);
  };
  useEffect(() => {
    // In live mode the caller owns the create form and reacts to createRequest itself.
    if (createRequest > 0 && !live) openCreate();
  }, [createRequest]);
  const openEdit = (id: string) => {
    const shift = shifts.find((item) => item.id === id);
    if (!shift) return;
    if (live) {
      if (live.onEdit && !shift.locked) return live.onEdit(id);
      showToast(
        `${shift.participant} · ${formatShiftTime(shift.start)}–${formatShiftTime(shift.start + shift.duration)} · ${shift.worker}${shift.location ? ` · ${shift.location}` : ""}.${shift.locked ? ` ${statusLabelFor(shift)} shifts can't be changed.` : ""}`,
      );
      return;
    }
    setEditingShiftId(id);
    setDraftSlot(null);
    setSelectedDay(shift.day);
    setCreateOpen(true);
  };
  // ── Board view ────────────────────────────────────────────────────────────
  const boardStatusOf = (shift: BoardShift): BoardStatus => {
    const badge = badgeFor(shift);
    return badge === "confirmed" ? "published" : badge === "review" ? "draft" : badge;
  };
  const boardCards: BoardCard[] = boardShifts.map((shift) => {
    const open = shift.worker === "Open shift";
    return {
      id: shift.id, day: shift.day, start: shift.start, hours: shift.hours ?? shift.duration,
      participantKey: participantKey(shift), participant: shift.participant,
      workerKey: open ? undefined : shift.workerId ?? shift.worker, worker: open ? undefined : shift.worker,
      status: boardStatusOf(shift), locked: Boolean(shift.locked), location: shift.location,
    };
  });
  const createOnBoard = (day: number, who: { participantKey?: string; workerKey?: string }) => {
    if (!live) return openCreate({ day, start: 9 });
    if (!live.onCreate) return;
    const startsAt = rosterDate(liveBase, day);
    startsAt.setHours(9, 0, 0, 0);
    live.onCreate(startsAt, { participantId: who.participantKey, employeeId: who.workerKey });
  };
  const moveOnBoard = async (id: string, day: number, workerKey?: string | null): Promise<string | void> => {
    const shift = shifts.find((item) => item.id === id);
    if (!shift) return "That shift is no longer on the roster.";
    if (shift.locked) return "Completed, in-progress and cancelled shifts can’t be moved.";
    if (!live) {
      setShifts((current) => current.map((item) => item.id !== id ? item : {
        ...item, day,
        ...(workerKey === undefined ? {} : workerKey === null ? { worker: "Open shift", status: "open" } : { worker: workerKey, status: item.status === "open" ? "confirmed" : item.status }),
      }));
      showToast("Shift moved.");
      return;
    }
    if (!live.onUpdate || !shift.startsAt) return "This shift can’t be moved here.";
    const startsAt = new Date(shift.startsAt);
    startsAt.setDate(startsAt.getDate() + (day - shift.day));
    const endsAt = new Date(startsAt.getTime() + (shift.hours ?? shift.duration) * 3_600_000);
    await live.onUpdate(id, { startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), ...(workerKey === undefined ? {} : { employeeId: workerKey }) });
    showToast(workerKey === undefined ? "Shift moved." : workerKey === null ? "Shift moved and opened for a worker." : "Shift moved and reassigned.");
  };
  const publishOnBoard = async (ids: string[]) => {
    if (!live) { setShifts((current) => current.map((item) => ids.includes(item.id) ? { ...item, status: "confirmed", badge: undefined } : item)); return; }
    if (!live.onUpdate) return;
    const results = await Promise.allSettled(ids.map((id) => live.onUpdate!(id, { status: "published" })));
    const failed = results.filter((result) => result.status === "rejected").length;
    if (failed) throw new Error(`${ids.length - failed} published; ${failed} couldn’t be. Open them to see why.`);
  };
  const publishable = boardCards.filter((card) => card.status === "draft" && card.workerKey && displayDays.some(({ day }) => day === card.day));
  const publishAll = async () => {
    if (!publishable.length) return;
    setPublishing(true);
    try { await publishOnBoard(publishable.map((card) => card.id)); showToast(`Published ${publishable.length} ${publishable.length === 1 ? "shift" : "shifts"}. Workers can see them now.`); }
    catch (error) { setErrorToast(error instanceof Error ? error.message : "Some shifts couldn’t be published."); }
    finally { setPublishing(false); }
  };
  const editingShift = editingShiftId
    ? shifts.find((shift) => shift.id === editingShiftId)
    : undefined;
  useLayoutEffect(() => {
    const scrollArea = rosterScrollRef.current;
    if (!scrollArea) return;
    const visibleDayNumbers = displayDays.map(({ day }) => day);
    const visibleShifts = shifts.filter((shift) =>
      visibleDayNumbers.includes(shift.day),
    );
    const earliestStart = visibleShifts.length
      ? Math.min(...visibleShifts.map((shift) => shift.start))
      : 8;
    const leadInHours = 1;
    scrollArea.scrollTop = Math.max(0, (earliestStart - leadInHours) * 56);
  }, [view, selectedDay, weekOffset, hasLiveShifts]);
  return (
    <section className="pinned-workspace-page roster-page text-sm leading-normal">
      <PageHeader category="Care delivery" title="Roster" description="Plan services, assign workers and review coverage across your team.">{live && liveInsight.open.length > 0 && (
        <button
          type="button"
          className="secondary-button"
          onClick={() => window.dispatchEvent(new CustomEvent("provider-assistant", { detail: "Fill the open shifts for the next 7 days" }))}
        >
          <Sparkles className="size-4" />Fill open shifts with Sage
        </button>
      )}{live?.headerActions}{live && canCreate && <ImportButton kinds={["shifts"]} label="Import shifts" />}{canCreate && <button className="primary-button" onClick={() => openCreate()}><Plus className="size-4" />Create shift</button>}</PageHeader>
      <div className="roster-command [display:flex] [align-items:center] [gap:15px] [margin-bottom:12px] max-[760px]:[align-items:flex-start] max-[760px]:[flex-wrap:wrap]">
        <div className="date-control [display:flex] [align-items:center] [gap:7px] [&_button]:[width:28px] [&_button]:[height:28px] [&_button]:[border:1px_solid_var(--border)] [&_button]:[border-radius:8px] [&_button]:[background:white] [&_strong]:[font:700_11px_var(--font-sans)] [&_strong]:[min-width:120px] [&_strong]:[text-align:center] [&_.today-button]:[width:auto] [&_.today-button]:[padding:0_9px] [&_.today-button]:[font-size:11px] [&_.today-button]:[font-size:11px] [&_.today-button]:[font-size:13px] [&_strong]:[font-size:13px]">
          <button onClick={() => view === "Day" ? setSelectedDay((value) => value - 1) : setWeekOffset((value) => value - (view === "Fortnight" ? 2 : 1))}>‹</button>
          <strong>{rosterRangeLabel(base, displayDays[0].day, displayDays[displayDays.length - 1].day)}</strong>
          <button onClick={() => view === "Day" ? setSelectedDay((value) => value + 1) : setWeekOffset((value) => value + (view === "Fortnight" ? 2 : 1))}>›</button>
          <button
            className="today-button"
            onClick={() => {
              setWeekOffset(0);
              setSelectedDay(todayDay);
            }}
          >
            Today
          </button>
        </div>
        <div className="roster-health [flex:1] [display:flex] [justify-content:center] [align-items:center] [gap:13px] [color:#828291] [font-size:11px] [&_span]:[display:flex] [&_span]:[align-items:center] [&_span]:[gap:4px] [&_i]:[width:6px] [&_i]:[height:6px] [&_i]:[border-radius:50%] [&_i.green]:[background:#23aa7a] [&_i.amber]:[background:#e39842] [&_i.rose]:[background:#df6177] [&_strong]:[padding-left:12px] [&_strong]:[border-left:1px_solid_var(--border)] [&_strong]:[color:#25805f] max-[760px]:[order:3] max-[760px]:[flex-basis:100%] max-[760px]:[justify-content:flex-start] [font-size:11px] [font-size:13px]">
          <span>
            <i className="green" />
            {visiblePeriodShifts.filter((shift) => shift.status === "confirmed").length}{" "}
            confirmed
          </span>
          <span>
            <i className="amber" />
            {visiblePeriodShifts.filter((shift) => shift.status === "open").length} open
          </span>
          <span>
            <i className="rose" />
            {visiblePeriodShifts.filter((shift) => shift.status === "warning").length}{" "}
            {live ? "drafts" : "warnings"}
          </span>
          {live && liveInsight.total > 0 && <span title="Share of shifts in view with a worker assigned">{liveInsight.coverage}% covered</span>}
          <strong>{live ? `${liveInsight.hours.toFixed(1).replace(/\.0$/, "")}h rostered` : "Projected margin 27.4%"}</strong>
          <button
            type="button"
            title="Confirmed: worker assigned. Open: worker needed. Warning: scheduling or operational issue. Projected margin: estimated revenue remaining after direct labour costs."
            aria-label="Explain roster summary"
            onClick={() => setToast(live ? "Confirmed shifts are published with a worker assigned. Open shifts need a worker. Warnings are drafts not yet visible to workers." : "Confirmed shifts have an eligible worker. Open shifts need assignment. Warnings require review before publishing.")}
            className="grid size-6 place-items-center rounded-full border border-line bg-white text-[#777786] hover:border-[#cfd6d2] hover:text-ink"
          >
            <Info size={13} />
          </button>
        </div>
        <RosterFilter workers={filterOptions.workers} participants={filterOptions.participants} value={filter} onChange={changeFilter} />
        <div className="roster-view-switch flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Layout" className="flex rounded-[9px] border border-[#dce8f5] bg-white p-[3px]">
            {rosterLayouts.map(({ value, icon: Icon, hint }) => (
              <button key={value} type="button" title={hint} aria-pressed={layout === value} onClick={() => setLayout(value)}
                className={`flex items-center gap-1.5 rounded-[7px] border-0 px-2.5 py-[7px] text-[13px] font-bold ${layout === value ? "bg-[#343b30] text-white" : "bg-transparent text-[#6f7683] hover:bg-[#f4f7fb]"}`}>
                <Icon size={15} />{value}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Period" className="segmented [padding:3px] [border-radius:9px] [background:#ecf3fa] [display:flex] [&_button]:[border:0] [&_button]:[border-radius:7px] [&_button]:[padding:7px_10px] [&_button]:[background:transparent] [&_button]:[color:#8d8d9b] [&_button]:[font-size:11px] [&_button]:[font-weight:700] [&_button.active]:[background:white] [&_button.active]:[color:#4682c6] [&_button.active]:[box-shadow:none] [&_button]:[font-size:11px] [&_button]:[font-size:14px]">
            {rosterPeriods.map((item) => (
              <button className={view === item ? "active" : ""} aria-pressed={view === item} onClick={() => setView(item)} key={item}>
                {item}
              </button>
            ))}
          </div>
        </div>
      </div>
      {live?.notice}
      <RosterFilterChips workers={filterOptions.workers} participants={filterOptions.participants} value={filter} onChange={changeFilter} shown={visiblePeriodShifts.length} total={periodShifts.length} />
      <div className="roster-layout grid min-w-0 grid-cols-1 gap-4">
        <div ref={rosterFullscreenRef} className={`relative min-w-0 ${isRosterFullscreen ? "fixed inset-0 z-100 h-screen w-screen bg-[#f6f9fc] p-4" : ""}`}>
        {isRosterFullscreen && (
          <div className="mb-3 flex shrink-0 items-center gap-4 rounded-xl border border-[#d8e5f4] bg-white px-4 py-3 shadow-sm">
            <div className="flex items-center gap-2">
              <button className="grid size-8 place-items-center rounded-lg border border-line bg-white" onClick={() => view === "Day" ? setSelectedDay((value) => value - 1) : setWeekOffset((value) => value - (view === "Fortnight" ? 2 : 1))}>‹</button>
              <strong className="min-w-[155px] text-center text-[13px]">{rosterRangeLabel(base, displayDays[0].day, displayDays[displayDays.length - 1].day)}</strong>
              <button className="grid size-8 place-items-center rounded-lg border border-line bg-white" onClick={() => view === "Day" ? setSelectedDay((value) => value + 1) : setWeekOffset((value) => value + (view === "Fortnight" ? 2 : 1))}>›</button>
              <button className="rounded-lg border border-line bg-white px-3 py-2 text-[12px] font-semibold" onClick={() => { setWeekOffset(0); setSelectedDay(todayDay); }}>Today</button>
            </div>
            <div className="flex flex-1 items-center justify-center gap-4 text-[12px] text-[#777785]">
              <span className="flex items-center gap-1.5"><i className="size-1.5 rounded-full bg-[#1a80c4]" />{visiblePeriodShifts.filter((shift) => shift.status === "confirmed").length} confirmed</span>
              <span className="flex items-center gap-1.5"><i className="size-1.5 rounded-full bg-[#e39842]" />{visiblePeriodShifts.filter((shift) => shift.status === "open").length} open</span>
              <span className="flex items-center gap-1.5"><i className="size-1.5 rounded-full bg-[#df6177]" />{visiblePeriodShifts.filter((shift) => shift.status === "warning").length} {live ? "drafts" : "warnings"}</span>
              <strong className="border-l border-line pl-4 text-[#25805f]">{live ? `${liveInsight.hours.toFixed(1).replace(/\.0$/, "")}h rostered` : "Projected margin 27.4%"}</strong>
              <button type="button" title="Confirmed: worker assigned. Open: worker needed. Warning: scheduling or operational issue. Projected margin: estimated revenue remaining after direct labour costs." aria-label="Explain roster summary" className="grid size-6 place-items-center rounded-full border border-line bg-white text-[#777786] hover:text-ink"><Info size={13} /></button>
            </div>
            <div className="flex items-center gap-2">
              <div role="group" aria-label="Layout" className="flex rounded-lg border border-[#dce8f5] bg-white p-1">
                {rosterLayouts.map(({ value, icon: Icon, hint }) => (
                  <button key={value} type="button" title={hint} aria-pressed={layout === value} onClick={() => setLayout(value)}
                    className={`flex items-center gap-1.5 rounded-md px-3 py-2 text-[12px] font-bold ${layout === value ? "bg-[#343b30] text-white" : "text-[#6f7683]"}`}>
                    <Icon size={14} />{value}
                  </button>
                ))}
              </div>
              <div role="group" aria-label="Period" className="flex rounded-lg bg-[#ecf3fa] p-1">
                {rosterPeriods.map((item) => (
                  <button key={item} aria-pressed={view === item} onClick={() => setView(item)}
                    className={`rounded-md px-3 py-2 text-[12px] font-bold ${view === item ? "bg-white text-[#4682c6] shadow-sm" : "text-[#858593]"}`}>
                    {item}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        <div className="roster-toolbar mb-3 flex min-h-10 flex-wrap items-center gap-2">
          {layout === "Calendar" ? (
            <CalendarPersonPicker workers={filterOptions.workers} participants={filterOptions.participants} value={filter} onChange={changeFilter} />
          ) : (
          <span role="group" aria-label="Group shifts" className="flex rounded-lg bg-[#ecf3fa] p-1">
            {([["participant", "By participant", UserRound], ["worker", "By worker", UsersRound]] as const).map(([value, label, Icon]) => (
              <button key={value} type="button" onClick={() => setGroupBy(value)} aria-pressed={groupBy === value} className={`flex items-center gap-1.5 rounded-md border-0 px-3 py-1.5 text-[12px] font-bold ${groupBy === value ? "bg-white text-[#4682c6] shadow-sm" : "bg-transparent text-[#858593]"}`}><Icon size={14} />{label}</button>
            ))}
          </span>
          )}
          {!(layout === "Calendar" && view === "Day") && (
            <label className="inline-flex items-center gap-2 text-[12.5px] text-copy">
              <input type="checkbox" checked={hideEmpty} onChange={(event) => setHideEmpty(event.target.checked)} className="accent-[var(--color-brand-600)]" />
              {layout === "Calendar" ? "Hide days with no shifts" : layout === "Table" ? "Hide people with no shifts" : "Hide rows with no shifts"}
            </label>
          )}
          <span className="ml-auto flex items-center gap-3">
            {canEdit && (live ? Boolean(live.onUpdate) : true) && (
              <button type="button" className="primary-button min-h-9!" disabled={!publishable.length || publishing} onClick={() => void publishAll()}>
                <Send size={15} />{publishing ? "Publishing…" : publishable.length ? `Publish ${publishable.length} ${publishable.length === 1 ? "draft" : "drafts"}` : "Nothing to publish"}
              </button>
            )}
            <button
              type="button"
              aria-label={isRosterFullscreen ? "Exit full-screen roster" : "Open full-screen roster"}
              title={isRosterFullscreen ? "Exit full screen (Esc)" : "View roster full screen"}
              onClick={() => void toggleRosterFullscreen()}
              className="grid size-9 place-items-center rounded-lg border border-[#dde2e8] bg-white text-[#5890cf] shadow-sm transition hover:shadow-md"
            >
              {isRosterFullscreen ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
            </button>
          </span>
        </div>
        {live?.loading && (layout !== "Calendar" ? <TableSkeleton rows={8} columns={7} label="Loading shifts" /> : <RosterSkeleton />)}
        {layout === "Board" && !live?.loading && (
          <RosterBoard
            cards={boardCards}
            days={displayDays.map(({ day }) => day)}
            dayDate={(day) => rosterDate(base, day)}
            todayDay={todayDay}
            markers={live?.markers}
            canEdit={canEdit}
            canCreate={canCreate}
            onEdit={openEdit}
            onCreate={createOnBoard}
            onMove={moveOnBoard}
            groupBy={groupBy}
            hideEmpty={hideEmpty}
            fullscreen={isRosterFullscreen}
          />
        )}
        {layout === "Table" && !live?.loading && (
          <article className="table-panel min-w-0 overflow-x-auto">
            <div
              className={`min-w-[860px] overflow-y-auto ${isRosterFullscreen ? "max-h-[calc(100vh-150px)]" : "max-h-[min(72vh,760px)]"}`}
              role="table"
              aria-label="Shifts this week"
            >
              <div role="row" className="data-row data-head sticky top-0 z-10 grid grid-cols-[1fr_1fr_.7fr_1.2fr_1.2fr_1.3fr_.9fr] items-center gap-3">
                {tableColumns.map((column) => (
                  <button
                    key={column.key}
                    type="button"
                    role="columnheader"
                    aria-sort={tableSort.key === column.key ? (tableSort.direction === 1 ? "ascending" : "descending") : "none"}
                    className="flex items-center gap-1 text-left uppercase hover:text-ink"
                    onClick={() =>
                      setTableSort((current) => ({
                        key: column.key,
                        direction: current.key === column.key ? (current.direction === 1 ? -1 : 1) : 1,
                      }))
                    }
                  >
                    {column.label}
                    {tableSort.key === column.key && (
                      <ChevronDown size={12} className={tableSort.direction === -1 ? "rotate-180" : ""} />
                    )}
                  </button>
                ))}
              </div>
              {tableItems.length === 0 ? (
                <p className="px-4 py-10 text-center text-[13px] text-muted">No shifts in this period.</p>
              ) : (
                tablePageItems.map((item) => item.kind === "group" ? (
                  <div key={item.id} role="row" className="flex items-center gap-2.5 border-b border-line bg-[#f7f9fb] px-4 py-2 text-[12.5px]">
                    <strong className={`font-semibold ${item.open ? "text-[#94591d]" : "text-ink"}`}>{item.name}</strong>
                    <span className="text-muted tabular-nums">{item.count ? `${item.count} ${item.count === 1 ? "shift" : "shifts"} · ${formatHours(item.hours)}` : "No shifts in this period"}</span>
                  </div>
                ) : ((shift) => (
                  <button
                    key={shift.id}
                    type="button"
                    role="row"
                    onClick={() => openEdit(shift.id)}
                    className="data-row grid w-full grid-cols-[1fr_1fr_.7fr_1.2fr_1.2fr_1.3fr_.9fr] items-center gap-3 bg-white text-left text-[13px] hover:bg-[#f7fafd]"
                  >
                    <span className="font-semibold text-ink">
                      {rosterDate(base, shift.day).toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short" })}
                    </span>
                    <span className="tabular-nums">{formatShiftTime(shift.start)}–{formatShiftTime(shift.start + shift.duration)}</span>
                    <span className="tabular-nums">{formatHours(shift.hours ?? shift.duration)}</span>
                    <span className="truncate">{shift.participant}</span>
                    <span className={`truncate ${shift.status === "open" ? "text-[#a96829]" : ""}`} title={live?.markers?.[shift.id]?.warning}>{live?.markers?.[shift.id]?.warning ? <span className="font-semibold text-[#8a5a00]">⚠ </span> : null}{shift.worker}{live?.markers?.[shift.id]?.repeats ? <span className="ml-1 text-ink" title={live.markers[shift.id]!.repeats}>↻</span> : null}</span>
                    <span className="truncate text-muted">{shift.service}</span>
                    <span>
                      <span className={`inline-flex items-center gap-1 text-[11.5px] font-bold ${badgeMeta[badgeFor(shift)].pill}`}>
                        {badgeFor(shift) === "in_progress" && <i className="size-1.5 animate-pulse rounded-full bg-current" />}
                        {badgeLabelFor(shift)}
                      </span>
                    </span>
                  </button>
                ))(item.shift))
              )}
            </div>
            <Pagination {...tablePagination} label="shifts" />
          </article>
        )}
        {/* Wrapper carries the hide: the article's own display utility is !important and would beat an inline style. */}
        <div className="min-w-0" style={layout !== "Calendar" || live?.loading ? { display: "none" } : undefined}>
        <article ref={rosterBoardRef} onScroll={syncHorizontalControls} className={`roster-board flex min-w-0 flex-col overflow-x-auto overflow-y-hidden rounded-[14px] border border-line bg-white [scrollbar-color:#a5b1bf_#e2e7e4] [scrollbar-width:auto] [&::-webkit-scrollbar]:h-3 [&::-webkit-scrollbar-thumb]:rounded-[10px] [&::-webkit-scrollbar-thumb]:border-[3px] [&::-webkit-scrollbar-thumb]:border-[#e2e7e4] [&::-webkit-scrollbar-thumb]:bg-[#a5b1bf] [&::-webkit-scrollbar-track]:bg-[#e2e7e4] roster-period-${view.toLowerCase()}`}>
          <div
            className="roster-days [display:grid] [height:50px] [border-bottom:1px_solid_var(--border)] [&>div]:[display:flex] [&>div]:[align-items:center] [&>div]:[justify-content:center] [&>div]:[gap:4px] [&>div]:[border-left:1px_solid_#e2e7e4] [&_.time-heading]:[border-left:0] [&_.time-heading]:[color:#aaaab7] [&_.time-heading]:[font-size:11px] [&_strong]:[font-size:11px] [&_span]:[width:21px] [&_span]:[height:21px] [&_span]:[border-radius:7px] [&_span]:[display:grid] [&_span]:[place-items:center] [&_span]:[color:#777786] [&_span]:[font-size:11px] [&_.weekend]:[background:#fafcfe] [&_strong]:[font-size:12px] [&_span]:[font-size:12px] [&_.time-heading]:[font-size:11px] [flex:none] [position:relative] [z-index:4] [box-shadow:none] [min-width:max-content] [&>button]:[border:0] [&>button]:[border-left:1px_solid_#e2e7e4] [&>button]:[background:white] [&>button]:[display:flex] [&>button]:[align-items:center] [&>button]:[justify-content:center] [&>button]:[gap:5px] [&>button]:[cursor:pointer] [&>button:hover]:[background:#f6faff] [&>button.weekend]:[background:#fafcfe] [&>button_strong]:[font-size:12px] [&>button_span]:[width:23px] [&>button_span]:[height:23px] [&>button_span]:[border-radius:7px] [&>button_span]:[display:grid] [&>button_span]:[place-items:center] [&>button_span]:[font-size:12px] [&_.time-heading]:[position:sticky] [&_.time-heading]:[left:0] [&_.time-heading]:[z-index:12] [&_.time-heading]:[background:#f5f8f6] [&_.time-heading]:[z-index:15]"
            style={{
              gridTemplateColumns: rosterGridColumns,
              minWidth: `${rosterCanvasMinWidth}px`,
              width: rosterCanvasWidth,
            }}
          >
            <div className="time-heading">{localTimeZoneLabel}</div>
            {calendarDays.map((item) => (
              <button
                onClick={() => {
                  setSelectedDay(item.day);
                  setView("Day");
                }}
                className={[0, 6].includes(rosterDate(base, item.day).getDay()) ? "weekend" : ""}
                key={`${item.label}-${item.day}`}
              >
                <strong>{item.label.split(" ")[0]}</strong>
                <span>{item.label.split(" ")[1]}</span>
              </button>
            ))}
          </div>
          <div
            className={`roster-scroll shrink-0 overflow-y-auto overflow-x-visible [scrollbar-gutter:stable] ${isRosterFullscreen ? "h-[calc(100vh-150px)]" : "h-[min(72vh,760px)]"}`}
            ref={rosterScrollRef}
            style={{
              minWidth: `${rosterCanvasMinWidth}px`,
              width: rosterCanvasWidth,
            }}
          >
            <div
              className="roster-grid grid h-[1344px] min-h-[1344px] overflow-visible"
              style={{
                gridTemplateColumns: rosterGridColumns,
                minWidth: `${rosterCanvasMinWidth}px`,
                width: rosterCanvasWidth,
              }}
            >
              <div className="time-axis sticky left-0 z-12 grid h-[1344px] grid-rows-[repeat(24,56px)] bg-[#f5f8f6] text-center text-[11px] text-[#aaaab7] [&_span]:relative [&_span]:z-2 [&_span]:h-14 [&_span]:border-b [&_span]:border-[#e9f0f8] [&_span]:bg-[#f5f8f6] [&_span]:pt-1.5 [&_span]:tabular-nums">
                {Array.from({ length: 24 }, (_, hour) => (
                  <span key={hour}>{formatShiftTime(hour)}</span>
                ))}
              </div>
              {calendarDays.map((item) => (
                <div
                  className={`day-column relative h-[1344px] cursor-crosshair border-l border-[#e2e7e4] transition-[background] duration-150 [&>i]:block [&>i]:h-14 [&>i]:border-b [&>i]:border-[#eff4fa] ${dropPreview?.day === item.day ? "z-20" : "z-0"}`}
                  key={item.day}
                  onClick={(event) => {
                    if (
                      (event.target as HTMLElement).closest(
                        ".shift-card,.draft-shift-card",
                      )
                    )
                      return;
                    if (!canCreate || suppressClickRef.current) return;
                    const start = snapDropTime(
                      event.clientY,
                      event.currentTarget,
                      "new",
                    );
                    openCreate({ day: item.day, start });
                  }}
                  onDragOver={(event) => {
                    if (!canEdit) return;
                    event.preventDefault();
                    const id =
                      event.dataTransfer.getData("shift-id") || draggingId;
                    const start = snapDropTime(
                      event.clientY,
                      event.currentTarget,
                      id,
                    );
                    const conflict = conflictFor(id, item.day, start);
                    setDropPreview((current) =>
                      current?.day === item.day &&
                      current.start === start &&
                      current.conflict === conflict
                        ? current
                        : { day: item.day, start, conflict },
                    );
                  }}
                  onDragLeave={(event) => {
                    if (
                      !event.currentTarget.contains(event.relatedTarget as Node)
                    )
                      setDropPreview(null);
                  }}
                  onDrop={(event) => {
                    if (!canEdit) return;
                    event.preventDefault();
                    event.stopPropagation();
                    const id =
                      event.dataTransfer.getData("shift-id") || draggingId;
                    const start = snapDropTime(
                      event.clientY,
                      event.currentTarget,
                      id,
                    );
                    moveShift(id, item.day, start);
                  }}
                >
                  {Array.from({ length: 24 }, (_, hour) => (
                    <i key={hour} />
                  ))}
                  {dropPreview?.day === item.day && (
                    <div
                      className="drop-time-indicator pointer-events-none absolute left-0 right-0 z-50 h-0.5 shadow-[0_0_0_1px_rgba(102,89,232,.08)] [&_span]:absolute [&_span]:bottom-1.5 [&_span]:left-2 [&_span]:z-50 [&_span]:max-w-[260px] [&_span]:overflow-hidden [&_span]:text-ellipsis [&_span]:whitespace-nowrap [&_span]:rounded-lg [&_span]:px-2 [&_span]:py-1.5 [&_span]:text-xs [&_span]:font-extrabold [&_span]:text-white [&_span]:shadow-[0_5px_14px_rgba(79,68,203,.25)] [&_span]:tabular-nums"
                      style={{ top: `${dropPreview.start * 56}px`, backgroundColor: dropPreview.conflict ? "#dc4f67" : dropColours.line }}
                    >
                      <span style={{ backgroundColor: dropPreview.conflict ? "#b83f55" : dropColours.label }}>
                        {dropPreview.conflict
                          ? `Clash · ${dropPreview.conflict}`
                          : `${item.label.split(" ")[0]} ${formatShiftTime(dropPreview.start)}`}
                      </span>
                    </div>
                  )}
                  {draftSlot?.day === item.day && (
                    <button
                      type="button"
                      className="draft-shift-card [position:absolute] [left:5px] [right:5px] [z-index:9] [min-height:54px] [padding:8px] [border:2px_dashed_#69a5e9] [border-radius:9px] [color:#4681c5] [background:#f0f7ff] [display:flex] [align-items:center] [gap:8px] [text-align:left] [box-shadow:none] [cursor:pointer] [&>svg]:[width:22px] [&>svg]:[height:22px] [&>svg]:[padding:4px] [&>svg]:[border-radius:6px] [&>svg]:[color:white] [&>svg]:[background:#599ce8] [&>svg]:[flex:none] [&_strong]:[display:block] [&_small]:[display:block] [&_strong]:[font-size:12px] [&_small]:[margin-top:3px] [&_small]:[color:#77718e] [&_small]:[font-size:11px]"
                      style={{ top: `${draftSlot.start * 56 + 2}px` }}
                      onClick={(event) => {
                        event.stopPropagation();
                        setCreateOpen(true);
                      }}
                    >
                      <Plus />
                      <span>
                        <strong>
                          New shift · {formatShiftTime(draftSlot.start)}
                        </strong>
                        <small>Click to edit shift details</small>
                      </span>
                    </button>
                  )}
                  {boardShifts
                    .filter((shift) => shift.day === item.day)
                    .map((shift) => {
                      const lane = shiftLanes.get(shift.id) ?? { lane: 0, laneCount: 1 };
                      const shownDuration = resizing?.id === shift.id ? resizing.duration : shift.duration;
                      const badge = badgeFor(shift);
                      const meta = badgeMeta[badge];
                      const lockedMessage = `${statusLabelFor(shift)} shifts can't be moved or resized.`;
                      const cardColour = badge === "cancelled"
                        ? "border-[#b9bcb3] bg-[repeating-linear-gradient(135deg,#f6f6f2_0_8px,#eeefea_8px_16px)] text-[#8a8d84] opacity-80 [&_strong]:line-through"
                        : badge === "draft"
                        ? "border-[#9aa3ad] bg-[#f4f5f7] text-[#5f6672] [border-left-style:dashed]!"
                        : shift.status === "warning"
                        ? shiftColourClasses.rose
                        : shift.status === "open"
                          ? shiftColourClasses.amber
                          : calendarLeadsWithWorker
                            ? shiftColourClasses[colourFor(workerKey(shift))] ?? shiftColourClasses.violet
                            : shiftColourClasses[shift.colour] ?? shiftColourClasses.violet;
                      return (
                      <button
                        type="button"
                        draggable={canEdit && !resizing}
                        key={shift.id}
                        title={`${statusLabelFor(shift)} · ${shift.locked ? lockedMessage : canEdit ? "Click to edit · drag to move · drag the bottom edge to resize" : "Click for details"}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          if (suppressClickRef.current) return;
                          openEdit(shift.id);
                        }}
                        onDragStart={(event) => {
                          if (resizingRef.current) {
                            event.preventDefault();
                            return;
                          }
                          if (shift.locked) {
                            event.preventDefault();
                            suppressNextClick();
                            showToast(lockedMessage);
                            return;
                          }
                          event.dataTransfer.setData("shift-id", shift.id);
                          event.dataTransfer.effectAllowed = "move";
                          const preview = document.createElement("div");
                          preview.textContent = `${shift.worker} · ${formatShiftTime(shift.start)}`;
                          Object.assign(preview.style, {
                            position: "fixed",
                            left: "-1000px",
                            top: "-1000px",
                            padding: "7px 10px",
                            borderRadius: "8px",
                            background: "rgba(79, 68, 203, 0.82)",
                            color: "white",
                            font: "700 11px Manrope, sans-serif",
                            boxShadow: "0 6px 18px rgba(45, 40, 85, 0.2)",
                          });
                          document.body.appendChild(preview);
                          event.dataTransfer.setDragImage(preview, 12, 12);
                          window.setTimeout(() => preview.remove(), 0);
                          setDraggingId(shift.id);
                        }}
                        onDragEnd={() => {
                          setDraggingId("");
                          setDropPreview(null);
                        }}
                        className={`shift-card [&[draggable=true]]:[cursor:grab] [position:absolute] [border:0] [border-left:3px_solid] [border-radius:7px] [padding:6px] [text-align:left] [overflow:hidden] [cursor:pointer] [&_strong]:[display:block] [&_strong]:[white-space:nowrap] [&_strong]:[overflow:hidden] [&_strong]:[text-overflow:ellipsis] [&_small]:[display:block] [&_small]:[white-space:nowrap] [&_small]:[overflow:hidden] [&_small]:[text-overflow:ellipsis] [&_b]:mr-1 [&_b]:font-extrabold [&_b]:uppercase [&_b]:tracking-wide [&_b]:opacity-70 [&_span]:[display:block] [&_span]:[white-space:nowrap] [&_span]:[overflow:hidden] [&_span]:[text-overflow:ellipsis] [&_strong]:[font-size:11px] [&_small]:[margin-top:3px] [&_small]:[font-size:11px] [&_span]:[margin-top:5px] [&_span]:[opacity:.7] [&_span]:[font-size:11px] [&_svg]:[position:absolute] [&_svg]:[right:5px] [&_svg]:[top:5px] [&.open]:[border-style:dashed] [&.open]:[box-shadow:inset_0_0_0_1px_#e5a557] [&.warning]:[box-shadow:inset_0_0_0_1px_#df657a] [&[draggable=true]:active]:[cursor:grabbing] [&_strong]:[font-size:11px] [&_small]:[font-size:11px] [&_span]:[font-size:11px] [&_strong]:[font-size:12px] [&_small]:[font-size:11px] [&_span]:[font-size:11px] [&.is-dragging]:[opacity:.45] [z-index:3] [cursor:grab] [&:active]:[cursor:grabbing] [&:hover::after]:[opacity:1] ${cardColour} ${badge === "draft" ? "draft" : shift.status} ${shift.locked ? "locked [&.locked[draggable]]:[cursor:not-allowed]" : ""} ${draggingId === shift.id ? "is-dragging" : ""}`}
                        style={{
                          top: `${shift.start * 56 + 2}px`,
                          height: `${Math.max(52, shownDuration * 56 - 4)}px`,
                          left: `calc(${(lane.lane * 100) / lane.laneCount}% + 4px)`,
                          width: `calc(${100 / lane.laneCount}% - 8px)`,
                          ...(resizing?.id === shift.id ? { zIndex: 30 } : {}),
                        }}
                      >
                        <strong>
                          {formatShiftTime(shift.start)}–
                          {formatShiftTime(shift.start + shownDuration)}
                        </strong>
                        {shownDuration >= 1.5 ? (
                          <em className={`mb-0.5 mt-1 inline-flex max-w-full items-center gap-1 rounded px-1.5 text-[10px] font-bold not-italic leading-4 ${meta.pill}`}>
                            {badge === "in_progress" && <i className="size-1.5 shrink-0 animate-pulse rounded-full bg-current" />}
                            {badgeLabelFor(shift)}
                          </em>
                        ) : badge !== "review" && (
                          // Short blocks: a status dot in the corner; the full label is in the tooltip.
                          <em aria-label={statusLabelFor(shift)} className={`absolute right-1.5 top-1.5 size-2 rounded-full ${meta.dot} ${badge === "in_progress" ? "animate-pulse" : ""}`} />
                        )}
                        {calendarLeadsWithWorker ? <><small><b>SW</b>{shift.worker}</small><small><b>Client</b>{shift.participant}</small></> : <><small><b>Client</b>{shift.participant}</small><small><b>SW</b>{shift.worker}</small></>}
                        {live?.markers?.[shift.id]?.warning && <em title={live.markers[shift.id]!.warning} aria-label={live.markers[shift.id]!.warning} className="mt-0.5 block truncate rounded bg-[#fdf1d8] px-1 text-[10px] font-bold not-italic leading-4 text-[#8a5a00]">⚠ {live.markers[shift.id]!.warning}</em>}
                        <span>{live?.markers?.[shift.id]?.repeats ? <><span aria-label="Repeats" title={live.markers[shift.id]!.repeats} className="m-0! inline! opacity-100! text-ink">↻ </span>{shift.service}</> : shift.service}</span>
                        {badge === "review" && (
                          <AlertTriangle size={12} />
                        )}
                        {canEdit && (
                          <i
                            aria-hidden="true"
                            className={`resize-handle absolute inset-x-0 bottom-0 z-10 h-2 ${shift.locked ? "cursor-not-allowed" : "cursor-ns-resize"} after:absolute after:bottom-[3px] after:left-1/2 after:h-[3px] after:w-6 after:-translate-x-1/2 after:rounded-full after:bg-current after:opacity-0 after:transition-opacity hover:after:opacity-40`}
                            onMouseDown={(event) => {
                              // Prevent the card's native drag from starting on the resize edge.
                              event.preventDefault();
                              event.stopPropagation();
                            }}
                            onClick={(event) => event.stopPropagation()}
                            onPointerDown={(event) => {
                              if (!shift.locked) return startResize(event, shift);
                              event.preventDefault();
                              event.stopPropagation();
                              suppressNextClick();
                              showToast(lockedMessage);
                            }}
                          />
                        )}
                      </button>
                      );
                    })}
                </div>
              ))}
            </div>
          </div>
        </article>
        </div>
        {layout === "Calendar" && view === "Fortnight" && horizontalScroll.left && (
          <button
            type="button"
            aria-label="Scroll roster left"
            onClick={() => rosterBoardRef.current?.scrollBy({ left: -rosterBoardRef.current.clientWidth * 0.9, behavior: "smooth" })}
            className="absolute left-3 top-1/2 z-30 grid size-10 -translate-y-1/2 animate-[pulse_2s_ease-in-out_infinite] place-items-center rounded-full border border-white/60 bg-white/70 text-[#5890cf] shadow-[0_6px_20px_rgba(45,40,85,0.16)] backdrop-blur-sm transition hover:scale-105 hover:bg-white/90"
          >
            <ChevronRight className="rotate-180" size={20} />
          </button>
        )}
        {layout === "Calendar" && view === "Fortnight" && horizontalScroll.right && (
          <button
            type="button"
            aria-label="Scroll roster right"
            onClick={() => rosterBoardRef.current?.scrollBy({ left: rosterBoardRef.current.clientWidth * 0.9, behavior: "smooth" })}
            className="absolute right-3 top-1/2 z-30 grid size-10 -translate-y-1/2 animate-[pulse_2s_ease-in-out_infinite] place-items-center rounded-full border border-white/60 bg-white/70 text-[#5890cf] shadow-[0_6px_20px_rgba(45,40,85,0.16)] backdrop-blur-sm transition hover:scale-105 hover:bg-white/90"
          >
            <ChevronRight size={20} />
          </button>
        )}
        </div>
      </div>
      {(() => {
        // Toasts and the live editor must live inside the full-screen element to stay visible while expanded.
        const floating = (
          <>
            {live?.overlay}
      {toast && (
              <div className="action-toast [position:fixed] [right:28px] [bottom:28px] [z-index:110] [padding:13px_16px] [border-radius:10px] [background:#212a37] [color:white] [display:flex] [align-items:center] [gap:9px] [font-size:11px] [box-shadow:0_15px_45px_rgba(25,22,40,.25)] [&_svg]:[width:17px] [&_svg]:[color:#68d1a9] [&.error]:[background:#9f3045] [&.error_svg]:[color:#ffd7de]">
                <CheckCircle2 />
                {toast}
              </div>
            )}
            {errorToast && (
              <div className="action-toast [position:fixed] [right:28px] [bottom:28px] [z-index:110] [padding:13px_16px] [border-radius:10px] [background:#212a37] [color:white] [display:flex] [align-items:center] [gap:9px] [font-size:11px] [box-shadow:0_15px_45px_rgba(25,22,40,.25)] [&_svg]:[width:17px] [&_svg]:[color:#68d1a9] [&.error]:[background:#9f3045] [&.error_svg]:[color:#ffd7de] error">
                <AlertTriangle />
                {errorToast}
              </div>
            )}
          </>
        );
        return isRosterFullscreen && rosterFullscreenRef.current
          ? createPortal(floating, rosterFullscreenRef.current)
          : floating;
      })()}
      {createOpen && (() => {
        const editor = (
          <ShiftEditor
            shift={editingShift}
            slot={draftSlot}
            selectedDay={view === "Day" ? selectedDay : periodStartDay}
            onSubmit={saveShift}
            onClose={() => {
              setCreateOpen(false);
              setDraftSlot(null);
              setEditingShiftId(null);
            }}
          />
        );
        return isRosterFullscreen && rosterFullscreenRef.current
          ? createPortal(editor, rosterFullscreenRef.current)
          : editor;
      })()}
    </section>
  );
}
