import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Check, MapPin, Timer, X } from "lucide-react";
import { useEffect, useState } from "react";
import { ApiError, liveApi, type ShiftOffer } from "../../liveApi";
import { poll } from "../../realtime/liveUpdates";

const day = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short" });
const time = new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit" });
const when = (offer: ShiftOffer) => `${day.format(new Date(offer.startsAt))} · ${time.format(new Date(offer.startsAt))} – ${time.format(new Date(offer.endsAt))}`;

/** How long an offer has left, in words, and how urgent that is. Ticks every 30 seconds. */
function useTimeLeft(offer: ShiftOffer) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 30_000); return () => window.clearInterval(timer); }, []);
  const left = Math.max(0, new Date(offer.expiresAt).getTime() - now);
  const total = Math.max(1, new Date(offer.expiresAt).getTime() - new Date(offer.createdAt).getTime());
  const minutes = Math.round(left / 60_000);
  const words = minutes <= 0 ? "Time is up" : minutes < 90 ? `${minutes} ${minutes === 1 ? "minute" : "minutes"} left to answer` : minutes < 36 * 60 ? `${Math.round(minutes / 60)} hours left to answer` : `${Math.round(minutes / 1440)} days left to answer`;
  return { words, share: Math.min(1, left / total), urgent: left < 3 * 3_600_000, over: left <= 0 };
}

/** The time limit on an offer, as words and a bar that drains. Colour is text only; the bar repeats what the words say. */
function Countdown({ offer }: { offer: ShiftOffer }) {
  const { words, share, urgent } = useTimeLeft(offer);
  return <span className={`mt-1.5 grid max-w-[260px] gap-1 text-[12.5px] font-semibold ${urgent ? "text-danger" : "text-ink"}`}><span className="inline-flex items-center gap-1.5"><Timer className="size-3.5" />{words}</span><span aria-hidden className="offer-clock block h-1 overflow-hidden rounded-full bg-white"><i style={{ width: `${Math.round(share * 100)}%` }} /></span></span>;
}

/**
 * Shifts a coordinator has offered to the signed-in person. Shown at the top of every screen until
 * each one is answered. Accepting assigns the shift to them on the spot.
 */
export function ShiftOffers() {
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const offers = useQuery({ queryKey: ["shift-offers", "mine"], queryFn: liveApi.myShiftOffers, staleTime: 30_000, refetchInterval: poll(60_000), retry: false });
  const respond = useMutation({
    mutationFn: ({ offer, decision }: { offer: ShiftOffer; decision: "accept" | "decline" }) => liveApi.respondShiftOffer(offer.id, decision),
    // The card leaves the moment it is answered; it comes back only if the server refuses.
    onMutate: async ({ offer }) => {
      await queryClient.cancelQueries({ queryKey: ["shift-offers", "mine"] });
      const previous = queryClient.getQueryData<ShiftOffer[]>(["shift-offers", "mine"]);
      queryClient.setQueryData<ShiftOffer[]>(["shift-offers", "mine"], (current) => current?.filter((item) => item.id !== offer.id));
      return { previous };
    },
    onSuccess: (_result, { offer, decision }) => {
      setNotice({ tone: "good", text: decision === "accept" ? `Shift accepted: ${offer.participantName}, ${when(offer)}. It is on your roster.` : "Offer declined." });
      for (const key of ["shifts", "my-shifts", "dashboard", "notifications"]) void queryClient.invalidateQueries({ queryKey: [key] });
    },
    onError: (cause, _input, context) => {
      // Refused for a reason that will not change (already filled, expired, a clash): say why and drop the card for good.
      const settled = cause instanceof ApiError && cause.status === 409;
      if (!settled && context?.previous) queryClient.setQueryData(["shift-offers", "mine"], context.previous);
      setNotice({ tone: "bad", text: cause instanceof ApiError ? cause.message : "Could not send your answer. Try again." });
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ["shift-offers", "mine"] }),
  });
  // An offer whose time has run out is no longer shown: it has gone to someone else.
  const list = (offers.data ?? []).filter((offer) => new Date(offer.expiresAt).getTime() > Date.now());
  if (!list.length && !notice) return null;
  return (
    <div className="mx-[clamp(12px,1.5vw,24px)] mt-4 grid gap-2.5" aria-live="polite">
      {notice && <div role="status" className={`pop-in flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-[13.5px] font-medium ${notice.tone === "good" ? "border-positive/30 bg-positive/10 text-positive" : "border-danger/25 bg-danger/5 text-danger"}`}><span className="inline-flex items-center gap-2">{notice.tone === "good" && <Check className="size-4 shrink-0" />}{notice.text}</span><button type="button" onClick={() => setNotice(null)} aria-label="Dismiss" className="grid size-7 shrink-0 place-items-center rounded-md border-0 bg-transparent"><X className="size-4" /></button></div>}
      {list.map((offer) => (
        <article key={offer.id} className="pop-in grid items-center gap-3 rounded-2xl border border-[#dfe4e1] bg-[#f4f6f5] p-4 sm:grid-cols-[auto_1fr_auto]">
          <span className="grid size-11 place-items-center rounded-xl bg-white text-ink shadow-sm"><CalendarClock className="size-5" /></span>
          <div className="min-w-0">
            <span className="text-[11.5px] font-semibold uppercase tracking-[.06em] text-ink">Shift offered to you</span>
            <strong className="block truncate text-[15px] font-semibold text-ink">{offer.participantName} · {when(offer)}</strong>
            <span className="flex flex-wrap items-center gap-x-3 text-[12.5px] text-muted">{offer.location && <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{offer.location}</span>}{offer.message && <span>“{offer.message}”</span>}</span>
            <Countdown offer={offer} />
          </div>
          <div className="flex gap-2 max-sm:[&>button]:flex-1"><button className="primary-button min-h-10! justify-center" disabled={respond.isPending} onClick={() => respond.mutate({ offer, decision: "accept" })}><Check className="size-4" />Accept shift</button><button className="secondary-button min-h-10! justify-center" disabled={respond.isPending} onClick={() => respond.mutate({ offer, decision: "decline" })}>Decline</button></div>
        </article>
      ))}
    </div>
  );
}
