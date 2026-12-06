/**
 * Extra dashboard widgets: team snapshot, compliance, expiring documents, celebrations, plans ending, reviews,
 * onboarding and announcements. They reuse the dashboard's own card, tile and avatar styling so they sit beside the
 * original cards without looking added on.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight, BadgeCheck, Cake, CalendarClock, Check, ClipboardCheck, FileWarning, Megaphone, PartyPopper,
  Pin, Plus, ShieldCheck, Trash2, UserPlus, UsersRound, type LucideIcon,
} from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { CountUp } from "../../components/CountUp";
import { liveApi } from "../../liveApi";
import type { ComplianceRow, DashboardInsights, Page } from "../../types";

const navigate = (detail: Page) => window.dispatchEvent(new CustomEvent("provider-navigate", { detail }));
const avatarTones = ["bg-[#fee1c9] text-[#9a3712]", "bg-[#dbeafe] text-[#1a5f9c]", "bg-[#ede9fe] text-[#6d3fb0]", "bg-[#fce7f3] text-[#a8326b]", "bg-[#fef3c7] text-[#8a6a12]"];
const avatarTone = (name: string) => avatarTones[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % avatarTones.length];
const initials = (name: string) => name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
export const shortDate = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short" });
const longDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric" });
export const asDate = (day: string) => new Date(`${day}T12:00:00`);
export const when = (days: number) => (days === 0 ? "Today" : days === 1 ? "Tomorrow" : days === -1 ? "Yesterday" : days < 0 ? `${-days} days ago` : `In ${days} days`);

/** The dashboard's card: white, rounded, a title with a one-line explanation, and an optional action. */
/** Tile rows fill the width: the column count follows how many tiles there are (up to four). */
export const tileColumns = (count: number) => (count >= 4 ? "sm:grid-cols-2 xl:grid-cols-4" : count === 3 ? "sm:grid-cols-3" : count === 2 ? "sm:grid-cols-2" : "");

export function WidgetCard({ title, subtitle, action, count, children }: { title: string; subtitle: string; action?: ReactNode; count?: number; children: ReactNode }) {
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white">
      <header className="flex items-start justify-between gap-3 px-6 pb-3 pt-5">
        <div className="min-w-0"><h2 className="text-base font-semibold tracking-[-.02em]">{title}</h2><p className="mt-1 text-xs text-muted">{subtitle}</p></div>
        <span className="flex shrink-0 items-center gap-2">
          {count !== undefined && <span className={`grid h-7 min-w-7 place-items-center rounded-full px-2 text-xs font-semibold ${count ? "bg-brand-600 text-[#fff]" : "bg-canvas text-muted"}`}>{count}</span>}
          {action}
        </span>
      </header>
      {children}
    </article>
  );
}

export function Empty({ icon: Icon, title, copy, good = false }: { icon: LucideIcon; title: string; copy: string; good?: boolean }) {
  return (
    <div className="px-6 pb-8 pt-4 text-center">
      <span className={`mx-auto grid size-11 place-items-center rounded-full ${good ? "bg-[#e3f5ec] text-[#16815e]" : "bg-[#f4f7f5] text-muted"}`}><Icon className="size-5" /></span>
      <p className="mt-3 text-sm font-medium text-ink">{title}</p>
      <p className="mt-1 text-xs leading-5 text-muted">{copy}</p>
    </div>
  );
}

/** A list that shows five rows, with "Show all" under it like Needs attention. */
export function Rows<T>({ items, render, limit = 5 }: { items: T[]; render: (item: T) => ReactNode; limit?: number }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <ul className="stagger m-0 grid list-none gap-1.5 p-3 pt-1">{(all ? items : items.slice(0, limit)).map(render)}</ul>
      {items.length > limit && <button onClick={() => setAll((value) => !value)} className="mt-auto w-full border-0 border-t border-line bg-[#fbfcfb] py-3 text-[13px] font-medium text-ink transition-colors hover:bg-[#f4f6f5]">{all ? "Show fewer" : `Show all ${items.length}`}</button>}
    </>
  );
}

export const rowClass = "group grid grid-cols-[36px_1fr_auto] items-center gap-3 rounded-xl border border-transparent p-3 transition-colors hover:border-line hover:bg-[#faf9f8]";
export const Avatar = ({ name }: { name: string }) => <span className={`grid size-9 place-items-center rounded-full text-[11px] font-semibold ${avatarTone(name)}`}>{initials(name)}</span>;
const OpenButton = ({ page, label = "Open" }: { page: Page; label?: string }) => <button onClick={() => navigate(page)} className="secondary-button">{label}<ArrowUpRight size={15} /></button>;

// ── Team snapshot: the same tinted tiles as the headline numbers ─────────────
const snapshotTiles: Record<string, { surface: string; icon: string; Icon: LucideIcon; page: Page }> = {
  staff: { surface: "border-[#e1e5eb] bg-[#f4f6f8]", icon: "text-[#3a4251]", Icon: UsersRound, page: "people" },
  participants: { surface: "border-[#ffe0c7] bg-[#f4f6f5]", icon: "text-ink", Icon: UserPlus, page: "participants" },
  incidents: { surface: "border-[#f6d9df] bg-[#fef3f5]", icon: "text-[#c44d63]", Icon: ShieldCheck, page: "incidents" },
  documents: { surface: "border-[#f3e4b8] bg-[#fdf8e7]", icon: "text-[#8a6a12]", Icon: FileWarning, page: "people" },
};
export function TeamSnapshot({ counts }: { counts: NonNullable<DashboardInsights["counts"]> }) {
  const tiles = [
    counts.activeStaff !== undefined && { id: "staff", title: "Active staff", value: counts.activeStaff, detail: counts.onboardingStaff ? `${counts.onboardingStaff} onboarding` : "Everyone onboarded" },
    counts.activeParticipants !== undefined && { id: "participants", title: "Active participants", value: counts.activeParticipants, detail: counts.intakeParticipants ? `${counts.intakeParticipants} in intake` : "No one waiting in intake" },
    counts.incidentsThisWeek !== undefined && { id: "incidents", title: "Incidents · this week", value: counts.incidentsThisWeek, detail: counts.openIncidents ? `${counts.openIncidents} open · ${counts.reportablePending ?? 0} may be reportable` : "None open" },
    counts.expiredDocuments !== undefined && { id: "documents", title: "Expired documents", value: counts.expiredDocuments, detail: counts.expiredDocuments ? "Workers need new copies" : "Every document is current" },
  ].filter(Boolean) as Array<{ id: string; title: string; value: number; detail: string }>;
  if (!tiles.length) return null;
  return (
    <div className={`stagger grid gap-3 ${tileColumns(tiles.length)}`}>
      {tiles.map((tile) => {
        const look = snapshotTiles[tile.id];
        return (
          <button key={tile.id} onClick={() => navigate(look.page)} className={`group relative overflow-hidden rounded-2xl border p-5 text-left transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_18px_34px_-22px_rgba(20,22,26,.45)] ${look.surface}`}>
            <div className="relative flex items-center gap-2.5">
              <span className={`grid size-9 place-items-center rounded-xl bg-white shadow-[0_1px_2px_rgba(20,22,26,.08)] ${look.icon}`}><look.Icon size={17} strokeWidth={1.9} /></span>
              <span className="text-[13px] font-medium text-copy">{tile.title}</span>
              <ArrowUpRight className={`ml-auto size-4 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 ${look.icon}`} />
            </div>
            <strong className="relative mt-5 block text-[34px] font-semibold leading-none tracking-[-.04em] text-ink tabular-nums"><CountUp value={String(tile.value)} /></strong>
            <span className="relative mt-2 block text-[12.5px] leading-5 text-copy">{tile.detail}</span>
          </button>
        );
      })}
    </div>
  );
}

// ── Compliance: one progress bar per person ──────────────────────────────────
const barTone = (percent: number) => (percent >= 100 ? "bg-[#16815e]" : percent >= 50 ? "bg-[#d4a72c]" : "bg-[#c44d63]");
function ComplianceList({ title, subtitle, data, page, emptyCopy }: { title: string; subtitle: string; data: { average: number; people: ComplianceRow[] }; page: Page; emptyCopy: string }) {
  const behind = data.people.filter((person) => person.percent < 100).length;
  return (
    <WidgetCard title={title} subtitle={subtitle} action={<span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${data.average >= 90 ? "bg-[#e3f5ec] text-[#16815e]" : data.average >= 60 ? "bg-[#fbf3d9] text-[#8a6a12]" : "bg-[#fbe6ea] text-[#c44d63]"}`}><BadgeCheck size={13} />{data.average}% overall</span>}>
      {data.people.length === 0 ? <Empty icon={ClipboardCheck} title="Nobody to check yet" copy={emptyCopy} />
        : behind === 0 ? <Empty icon={Check} good title="Everyone is up to date" copy="Every required record is on file and current." />
        : <Rows items={data.people.filter((person) => person.percent < 100)} render={(person) => (
          <li key={person.employeeId ?? person.participantId} className={rowClass}>
            <Avatar name={person.name} />
            <button onClick={() => navigate(page)} className="min-w-0 border-0 bg-transparent p-0 text-left">
              <span className="flex items-center justify-between gap-2"><strong className="truncate text-sm font-medium text-ink">{person.name}</strong><span className="text-xs font-semibold text-copy tabular-nums">{person.percent}%</span></span>
              <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-[#ebf0ed]"><i className={`bar-grow block h-full rounded-full ${barTone(person.percent)}`} style={{ width: `${Math.max(4, person.percent)}%` }} /></span>
              <span className="mt-1 block truncate text-[11.5px] text-muted">Missing: {person.missing.join(", ")}</span>
            </button>
            <span />
          </li>
        )} />}
    </WidgetCard>
  );
}
export const WorkerCompliance = ({ data }: { data: NonNullable<DashboardInsights["workerCompliance"]> }) =>
  <ComplianceList title="Worker compliance" subtitle="Screening, orientation, first aid and CPR, current" data={data} page="people" emptyCopy="Add your team in Workforce to track their checks." />;
export const ParticipantCompliance = ({ data }: { data: NonNullable<DashboardInsights["participantCompliance"]> }) =>
  <ComplianceList title="Participant compliance" subtitle="Plan, agreement, consent and contact on file" data={data} page="participants" emptyCopy="Active participants will be checked here." />;

// ── Expiring documents ───────────────────────────────────────────────────────
export function ExpiringDocuments({ items }: { items: NonNullable<DashboardInsights["expiring"]> }) {
  return (
    <WidgetCard title="Expiring documents" subtitle="Worker checks and certificates · next 60 days" count={items.length} action={<OpenButton page="people" />}>
      {items.length === 0 ? <Empty icon={BadgeCheck} good title="Nothing expiring soon" copy="Documents that run out in the next 60 days will appear here." />
        : <Rows items={items} render={(item) => (
          <li key={item.id} className={`${rowClass} ${item.expired ? "border-[#f6d9df]! bg-[#fef3f5]" : ""}`}>
            <Avatar name={item.name} />
            <span className="min-w-0"><strong className="block truncate text-sm font-medium text-ink">{item.name}</strong><span className="block truncate text-xs leading-5 text-muted">{item.document}</span></span>
            <span className="text-right"><span className={`block text-xs font-semibold tabular-nums ${item.expired ? "text-[#c44d63]" : item.daysLeft <= 14 ? "text-[#8a6a12]" : "text-copy"}`}>{longDate.format(asDate(item.expiresOn))}</span><span className={`block text-[11px] ${item.expired ? "text-[#c44d63]" : "text-muted"}`}>{item.expired ? "Expired" : when(item.daysLeft)}</span></span>
          </li>
        )} />}
    </WidgetCard>
  );
}

// ── Celebrations: birthdays and work anniversaries ───────────────────────────
export function Celebrations({ items }: { items: NonNullable<DashboardInsights["celebrations"]> }) {
  return (
    <WidgetCard title="Celebrations" subtitle="Birthdays and work anniversaries · next 30 days">
      {items.length === 0 ? <Empty icon={Cake} title="Nothing to celebrate this month" copy="Add dates of birth and start dates to see them here." />
        : <Rows items={items} render={(item) => {
          const Icon = item.kind === "birthday" ? Cake : PartyPopper;
          const soon = item.inDays === 0;
          return (
            <li key={`${item.kind}-${item.who}-${item.id}`} className={`${rowClass} ${soon ? (item.kind === "birthday" ? "bg-[#fdf2f8]" : "bg-[#eef5fc]") : ""}`}>
              <span className={`grid size-9 place-items-center rounded-full ${item.kind === "birthday" ? "bg-[#fce7f3] text-[#a8326b]" : "bg-[#dbeafe] text-[#1a5f9c]"}`}><Icon size={16} /></span>
              <span className="min-w-0"><strong className="block truncate text-sm font-medium text-ink">{item.name} <span className="font-normal text-muted">· {item.who}</span></strong>
                <span className="block truncate text-xs leading-5 text-muted">{item.kind === "birthday" ? "Birthday" : `${item.years} year${item.years === 1 ? "" : "s"} with you`} · {shortDate.format(asDate(item.on))}</span></span>
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${soon ? "bg-brand-600 text-[#fff]" : "bg-[#f4f7f5] text-copy"}`}>{when(item.inDays)}</span>
            </li>
          );
        }} />}
    </WidgetCard>
  );
}

// ── Support plans and agreements ending ──────────────────────────────────────
export function PlansEnding({ items }: { items: NonNullable<DashboardInsights["plansEnding"]> }) {
  return (
    <WidgetCard title="Plans & agreements ending" subtitle="NDIS plans and service agreements · next 30 days" count={items.length} action={<OpenButton page="participants" />}>
      {items.length === 0 ? <Empty icon={CalendarClock} good title="No plans ending soon" copy="Plans and agreements ending in the next 30 days appear here, so renewals start in time." />
        : <Rows items={items} render={(item) => (
          <li key={`${item.participantId}-${item.what}`} className={rowClass}>
            <Avatar name={item.name} />
            <span className="min-w-0"><strong className="block truncate text-sm font-medium text-ink">{item.name}</strong><span className="block truncate text-xs leading-5 text-muted">{item.what} ends {shortDate.format(asDate(item.endsOn))}</span></span>
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${item.daysLeft < 0 ? "bg-[#fbe6ea] text-[#c44d63]" : item.daysLeft <= 14 ? "bg-[#fbf3d9] text-[#8a6a12]" : "bg-[#f4f7f5] text-copy"}`}>{item.daysLeft < 0 ? "Ended" : when(item.daysLeft)}</span>
          </li>
        )} />}
    </WidgetCard>
  );
}

// ── Performance reviews ──────────────────────────────────────────────────────
export function Reviews({ items }: { items: NonNullable<DashboardInsights["reviews"]> }) {
  return (
    <WidgetCard title="Performance reviews" subtitle="Due or overdue · next 30 days" count={items.length} action={<OpenButton page="people" />}>
      {items.length === 0 ? <Empty icon={ClipboardCheck} good title="No reviews due" copy="Set a next review date on a team member to track it here." />
        : <Rows items={items} render={(item) => (
          <li key={item.employeeId} className={`${rowClass} ${item.overdue ? "border-[#f6d9df]! bg-[#fef3f5]" : ""}`}>
            <Avatar name={item.name} />
            <span className="min-w-0"><strong className="block truncate text-sm font-medium text-ink">{item.name}</strong><span className={`block truncate text-xs leading-5 ${item.overdue ? "text-[#c44d63]" : "text-muted"}`}>Review {item.overdue ? "was due" : "due"} {longDate.format(asDate(item.dueOn))}</span></span>
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${item.overdue ? "bg-[#fbe6ea] text-[#c44d63]" : "bg-[#f4f7f5] text-copy"}`}>{item.overdue ? "Overdue" : when(item.daysLeft)}</span>
          </li>
        )} />}
    </WidgetCard>
  );
}

// ── Onboarding ───────────────────────────────────────────────────────────────
export function Onboarding({ items }: { items: ComplianceRow[] }) {
  const done = items.filter((item) => item.percent >= 100).length;
  return (
    <WidgetCard title="Onboarding" subtitle={items.length ? `${items.length} starting · ${done} ready for shifts` : "New starters and what they still need"} action={<OpenButton page="people" />}>
      {items.length === 0 ? <Empty icon={UserPlus} title="No one onboarding" copy="New team members appear here until their checks are complete." />
        : <Rows items={items} render={(person) => (
          <li key={person.employeeId} className={rowClass}>
            <Avatar name={person.name} />
            <span className="min-w-0">
              <span className="flex items-center justify-between gap-2"><strong className="truncate text-sm font-medium text-ink">{person.name}</strong><span className="text-xs font-semibold text-copy tabular-nums">{person.percent}%</span></span>
              <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-[#ebf0ed]"><i className="bar-grow block h-full rounded-full bg-brand-500" style={{ width: `${Math.max(4, person.percent)}%` }} /></span>
              <span className="mt-1 block truncate text-[11.5px] text-muted">{person.missing.length ? `Still needs: ${person.missing.join(", ")}` : "Ready for shifts"}</span>
            </span>
            <span />
          </li>
        )} />}
    </WidgetCard>
  );
}

// ── Announcements ────────────────────────────────────────────────────────────
export function Announcements({ items, canPost }: { items: NonNullable<DashboardInsights["announcements"]>; canPost: boolean }) {
  const queryClient = useQueryClient();
  const [composing, setComposing] = useState(false);
  const [error, setError] = useState("");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  const post = useMutation({
    mutationFn: liveApi.postAnnouncement,
    onSuccess: () => { setComposing(false); setError(""); return refresh(); },
    onError: (problem: Error) => setError(problem.message),
  });
  const remove = useMutation({ mutationFn: liveApi.removeAnnouncement, onSettled: refresh });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    post.mutate({ title: String(form.get("title") ?? ""), body: String(form.get("body") ?? ""), pinned: form.get("pinned") === "on" });
  };
  return (
    <WidgetCard title="Announcements" subtitle="Updates from the business to the team" action={canPost && !composing ? <button onClick={() => setComposing(true)} className="secondary-button"><Plus size={15} />Post</button> : undefined}>
      {composing && (
        <form onSubmit={submit} className="mx-3 mb-3 grid gap-2 rounded-xl border border-[#dfe4e1] bg-[#fafbfa] p-3">
          <input name="title" required minLength={2} maxLength={140} placeholder="Title, e.g. Timesheets due Friday" className="workspace-field" />
          <textarea name="body" required minLength={2} maxLength={4000} rows={3} placeholder="What does the team need to know?" className="workspace-field min-h-20" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-[12.5px] text-copy"><input type="checkbox" name="pinned" className="accent-[var(--color-brand-600)]" />Pin to the top</label>
            <span className="flex gap-2"><button type="button" onClick={() => { setComposing(false); setError(""); }} className="secondary-button">Cancel</button><button type="submit" disabled={post.isPending} className="primary-button">{post.isPending ? "Posting…" : "Post"}</button></span>
          </div>
          {error && <p role="alert" className="m-0 text-[12.5px] text-danger">{error}</p>}
        </form>
      )}
      {items.length === 0 && !composing ? <Empty icon={Megaphone} title="No announcements yet" copy={canPost ? "Post reminders, news and policy changes for the whole team." : "News from your business will appear here."} />
        : <Rows items={items} limit={3} render={(item) => (
          <li key={item.id} className="group rounded-xl border border-transparent p-3 transition-colors hover:border-line hover:bg-[#faf9f8]">
            <div className="flex items-start gap-3">
              <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${item.pinned ? "bg-[#eceeed] text-ink" : "bg-[#f4f7f5] text-muted"}`}>{item.pinned ? <Pin size={16} /> : <Megaphone size={16} />}</span>
              <span className="min-w-0 flex-1">
                <strong className="block text-sm font-medium text-ink">{item.title}</strong>
                <span className="mt-0.5 block text-[11.5px] text-muted">{item.authorName || "Your business"} · {shortDate.format(new Date(item.createdAt))}</span>
                <span className="mt-1.5 line-clamp-3 block whitespace-pre-line text-[13px] leading-5 text-copy">{item.body}</span>
              </span>
              {canPost && <button onClick={() => remove.mutate(item.id)} disabled={remove.isPending} aria-label={`Remove announcement: ${item.title}`} className="grid size-8 shrink-0 place-items-center rounded-lg border-0 bg-transparent text-muted opacity-0 transition-opacity hover:text-danger focus-visible:opacity-100 group-hover:opacity-100"><Trash2 size={15} /></button>}
            </div>
          </li>
        )} />}
    </WidgetCard>
  );
}

