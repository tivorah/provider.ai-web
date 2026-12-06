import { useQuery } from "@tanstack/react-query";
import { MessageCircle, Phone, ShieldAlert, Sparkles, UserRound } from "lucide-react";
import { Skeleton } from "../../components/Skeleton";
import { myWorkApi } from "../../liveApi";
import type { Shift } from "../../types";

const when = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
/** The brief is there from two weeks before a shift until two days after it ends (as the API allows). */
const inWindow = (shift: Shift, now = Date.now()) => shift.status !== "cancelled" && new Date(shift.startsAt).getTime() <= now + 14 * 86_400_000 && new Date(shift.endsAt).getTime() >= now - 2 * 86_400_000;

/** "Before you go": who they are supporting, alerts first, how to communicate, who to call, and the last handover. */
export function ShiftBrief({ shift }: { shift: Shift }) {
  const brief = useQuery({ queryKey: ["shift-brief", shift.id], queryFn: () => myWorkApi.brief(shift.id), enabled: inWindow(shift), retry: false, staleTime: 60_000 });
  if (!inWindow(shift) || brief.isError) return null;
  if (brief.isLoading) return <section className="grid gap-2 rounded-2xl border border-line p-4"><Skeleton className="h-4 w-28" /><Skeleton className="h-12 w-full rounded-xl" /><Skeleton className="h-4 w-2/3" /></section>;
  const data = brief.data;
  if (!data) return null;
  const person = data.participant;
  return (
    <section aria-label="Before you go" className="grid gap-3 rounded-2xl border border-line p-4">
      <h3 className="m-0 flex items-center gap-2 text-[15px]! font-semibold!"><Sparkles className="size-4 text-brand-600" />Before you go</h3>
      {person.alerts.length > 0 && (
        <ul className="m-0 grid list-none gap-1.5 rounded-xl border border-[#f0c2cb] bg-[#fdf2f4] p-3">
          {person.alerts.map((alert) => <li key={alert} className="flex items-start gap-2 text-[13.5px] font-semibold leading-5 text-[#a53a50]"><ShieldAlert className="mt-0.5 size-4 shrink-0" />{alert}</li>)}
        </ul>
      )}
      <dl className="m-0 grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl bg-[#f4f7f5] px-3.5 py-2.5"><dt className="flex items-center gap-1.5 text-[11.5px] text-muted"><UserRound className="size-3" />Supporting</dt><dd className="m-0 mt-0.5 text-[13.5px] font-semibold text-ink">{person.name}{person.preferredName && person.preferredName !== person.name.split(" ")[0] ? <span className="font-normal text-copy"> · likes to be called {person.preferredName}</span> : null}</dd>{person.phone && <dd className="m-0 mt-0.5 text-[12.5px]"><a className="text-ink no-underline hover:underline" href={`tel:${person.phone.replace(/\s/g, "")}`}>{person.phone}</a></dd>}</div>
        {data.contact && <div className="rounded-xl bg-[#f4f7f5] px-3.5 py-2.5"><dt className="flex items-center gap-1.5 text-[11.5px] text-muted"><Phone className="size-3" />Contact</dt><dd className="m-0 mt-0.5 text-[13.5px] font-semibold text-ink">{data.contact.name} <span className="font-normal text-copy">· {data.contact.relationship}</span></dd>{data.contact.phone && <dd className="m-0 mt-0.5 text-[12.5px]"><a className="text-ink no-underline hover:underline" href={`tel:${data.contact.phone.replace(/\s/g, "")}`}>{data.contact.phone}</a></dd>}</div>}
      </dl>
      {person.communication.length > 0 && <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-copy"><MessageCircle className="size-3.5 text-ink" />{person.communication.map((item) => <span key={item.label}><span className="text-muted">{item.label}:</span> {item.value}</span>)}</p>}
      {data.handover ? (
        <div className="rounded-xl border-l-4 border-[#aab3ae] bg-[#fafbfa] px-3.5 py-2.5">
          <p className="m-0 text-[11.5px] font-semibold text-ink">Last handover · {data.handover.author}, {when.format(new Date(data.handover.at))}{data.handover.wellbeing ? ` · ${data.handover.wellbeing}` : ""}</p>
          <p className="m-0 mt-1 whitespace-pre-wrap text-[13px] leading-6 text-ink">{data.handover.body}</p>
        </div>
      ) : <p className="m-0 text-[12.5px] text-muted">No earlier notes for {person.preferredName ?? person.name.split(" ")[0]} yet.</p>}
    </section>
  );
}
