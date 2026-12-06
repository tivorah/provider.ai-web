import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Check, LogOut, Trash2, TriangleAlert, UserRoundX } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Skeleton } from "../../components/Skeleton";
import { ApiError, removalApi } from "../../liveApi";
import { dangerButton, Modal } from "../access/live/shared";

const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const problem = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);
/** Everything that shows people or their shifts: refreshed after someone is removed. */
const touched = ["employees", "workers", "participants", "shifts", "dashboard", "notifications", "trash", "analytics", "shift-offers"];

function Point({ tone = "info", children }: { tone?: "info" | "done" | "warning"; children: ReactNode }) {
  const dot = { info: "bg-[#9aa3ad]", done: "bg-[#16815e]", warning: "bg-[#c98a12]" }[tone];
  return <li className="flex gap-2.5 text-[13.5px] leading-5 text-copy"><span aria-hidden className={`mt-[7px] size-1.5 shrink-0 rounded-full ${dot}`} /><span>{children}</span></li>;
}

/**
 * Remove a team member. Asks the server what that would mean first: someone who has worked shifts or been paid is
 * marked as left (their records stay); someone with no history at all is deleted to Trash for 30 days.
 */
export function RemoveWorker({ id, onClose, onDone }: { id: string; onClose: () => void; onDone?: () => void }) {
  const queryClient = useQueryClient();
  const facts = useQuery({ queryKey: ["removal", "worker", id], queryFn: () => removalApi.worker(id), staleTime: 0, retry: false });
  const [stopSignIn, setStopSignIn] = useState(true);
  const done = (text: string) => { for (const key of touched) void queryClient.invalidateQueries({ queryKey: [key] }); notify(text); onDone?.(); onClose(); };
  const leave = useMutation({ mutationFn: () => removalApi.leave(id, stopSignIn), onSuccess: (result) => done(`${facts.data?.name} is marked as left.${result.shiftsFreed ? ` ${plural(result.shiftsFreed, "shift")} now need${result.shiftsFreed === 1 ? "s" : ""} a worker.` : ""}${result.signInStopped ? " Their sign-in is switched off." : ""}`) });
  const remove = useMutation({ mutationFn: () => removalApi.deleteWorker(id, stopSignIn), onSuccess: () => done(`${facts.data?.name} moved to Trash. You can put them back for 30 days.`) });
  const busy = leave.isPending || remove.isPending;
  const data = facts.data;
  const canStop = Boolean(data?.signIn.exists && data.signIn.canStop);
  const deleting = Boolean(data?.canDelete);
  const fault = leave.error ?? remove.error;

  return (
    <Modal title={data ? (deleting ? `Delete ${data.name}?` : `Mark ${data.name} as left?`) : "Remove from the team"} tone="danger" icon={deleting ? Trash2 : UserRoundX} busy={busy} onClose={onClose}
      description={data ? (deleting ? "They have no shifts or pay on record, so they can be deleted. They go to Trash, where you can put them back for 30 days." : "They have shifts or pay on record, which must be kept, so they cannot be deleted. Marking them as left takes them off everything still to come.") : undefined}
      footer={<><button type="button" className="secondary-button" onClick={onClose} disabled={busy}>Keep them</button>
        <button type="button" className={dangerButton} disabled={!data || busy} onClick={() => (deleting ? remove.mutate() : leave.mutate())}>{deleting ? <><Trash2 className="size-4" />{remove.isPending ? "Moving…" : "Move to Trash"}</> : <><LogOut className="size-4" />{leave.isPending ? "Saving…" : "Mark as left"}</>}</button></>}>
      {facts.isLoading ? <div className="grid gap-2"><Skeleton className="h-5 w-3/4" /><Skeleton className="h-5 w-2/3" /><Skeleton className="h-5 w-1/2" /></div>
        : facts.isError || !data ? <p role="alert" className="m-0 text-[13.5px] font-medium text-danger">{problem(facts.error, "Could not check this person's record.")}</p>
        : <div className="grid gap-4">
            <div><p className="m-0 mb-2 text-[13px] font-semibold text-ink">What happens</p>
              <ul className="m-0 grid list-none gap-1.5 p-0">
                {deleting ? <>
                  <Point tone="done">Their profile{data.offers ? `, ${plural(data.offers, "open offer")}` : ""} and pay rate move to Trash together.</Point>
                  <Point>Nothing else changes: they have never been rostered or paid.</Point>
                </> : <>
                  <Point tone="done">Their {plural(data.shifts, "past shift")}{data.payLines ? ` and ${plural(data.payLines, "pay line")}` : ""} stay on record, with their name on them.</Point>
                  {data.upcoming ? <Point tone="warning">{plural(data.upcoming, "shift")} still to come {data.upcoming === 1 ? "is" : "are"} taken off them and will need a worker. Bots that fill shifts are told.</Point> : <Point>They have no shifts still to come.</Point>}
                  {data.offers > 0 && <Point>{plural(data.offers, "shift offer")} waiting for their answer {data.offers === 1 ? "is" : "are"} withdrawn.</Point>}
                  {data.underway > 0 && <Point tone="warning">A shift they are working right now is left as it is.</Point>}
                  <Point>They show as "Left" on Workforce, and you can bring them back at any time.</Point>
                </>}
              </ul>
            </div>
            {data.signIn.exists && (canStop
              ? <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3.5"><input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-brand-600)]" checked={stopSignIn} onChange={(event) => setStopSignIn(event.target.checked)} /><span className="text-[13.5px] leading-5 text-copy"><strong className="block font-semibold text-ink">Also switch off their sign-in</strong>They can no longer open VivaWorkbench or see participants. You can switch it back on in Team &amp; access.</span></label>
              : <p className="m-0 flex gap-2 rounded-xl bg-[#f4f7f5] p-3 text-[13px] leading-5 text-copy"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-[#c98a12]" />{data.signIn.active === false ? "Their sign-in is already switched off." : `Their sign-in stays on. ${data.signIn.reason ?? ""}`}</p>)}
            {fault && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] font-medium text-danger">{problem(fault, "That did not work. Nothing was changed.")}</p>}
          </div>}
    </Modal>
  );
}

/** Bring someone who left back onto the team. */
export function useReturnWorker(onDone?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: ({ id }: { id: string; name: string }) => removalApi.returnWorker(id), onSuccess: (_result, { name }) => { for (const key of touched) void queryClient.invalidateQueries({ queryKey: [key] }); notify(`${name} is back on the team. If their sign-in was switched off, switch it on in Team & access.`); onDone?.(); }, onError: (cause) => notify(problem(cause, "Could not bring them back.")) });
}

/**
 * Remove a participant. Someone with shifts, invoices or a service agreement has their record closed (kept, with
 * every shift still to come cancelled); someone with none of those is deleted to Trash with their whole record.
 */
export function RemoveParticipant({ id, onClose, onDone }: { id: string; onClose: () => void; onDone?: (deleted: boolean) => void }) {
  const queryClient = useQueryClient();
  const facts = useQuery({ queryKey: ["removal", "participant", id], queryFn: () => removalApi.participant(id), staleTime: 0, retry: false });
  const finish = (text: string, deleted: boolean) => { for (const key of [...touched, "participant-record"]) void queryClient.invalidateQueries({ queryKey: [key] }); notify(text); onDone?.(deleted); onClose(); };
  const close = useMutation({ mutationFn: () => removalApi.close(id), onSuccess: (result) => finish(`${facts.data?.name}'s record is closed.${result.shiftsCancelled ? ` ${plural(result.shiftsCancelled, "upcoming shift")} cancelled.` : ""}`, false) });
  const remove = useMutation({ mutationFn: () => removalApi.deleteParticipant(id), onSuccess: () => finish(`${facts.data?.name} moved to Trash. You can put them back for 30 days.`, true) });
  const busy = close.isPending || remove.isPending;
  const data = facts.data;
  const deleting = Boolean(data?.canDelete);
  const closed = data?.status === "exited";
  const fault = close.error ?? remove.error;
  const record = data ? [data.plans && plural(data.plans, "plan"), data.contacts && plural(data.contacts, "contact"), data.notes && plural(data.notes, "note"), data.documents && plural(data.documents, "document")].filter(Boolean).join(", ") : "";

  return (
    <Modal title={data ? (deleting ? `Delete ${data.name}?` : closed ? `${data.name}'s record is closed` : `Close ${data.name}'s record?`) : "Remove participant"} tone="danger" icon={deleting ? Trash2 : Archive} busy={busy} onClose={onClose}
      description={data ? (deleting ? "They have no shifts, invoices or service agreement, so they can be deleted. They go to Trash with their whole record, where you can put them back for 30 days." : "They have shifts, invoices or a service agreement, which must be kept, so they cannot be deleted. Closing the record keeps everything and stops anything new.") : undefined}
      footer={<><button type="button" className="secondary-button" onClick={onClose} disabled={busy}>{closed && !deleting ? "Done" : "Keep them"}</button>
        {!(closed && !deleting) && <button type="button" className={dangerButton} disabled={!data || busy} onClick={() => (deleting ? remove.mutate() : close.mutate())}>{deleting ? <><Trash2 className="size-4" />{remove.isPending ? "Moving…" : "Move to Trash"}</> : <><Archive className="size-4" />{close.isPending ? "Closing…" : "Close the record"}</>}</button>}</>}>
      {facts.isLoading ? <div className="grid gap-2"><Skeleton className="h-5 w-3/4" /><Skeleton className="h-5 w-2/3" /><Skeleton className="h-5 w-1/2" /></div>
        : facts.isError || !data ? <p role="alert" className="m-0 text-[13.5px] font-medium text-danger">{problem(facts.error, "Could not check this participant's record.")}</p>
        : <div className="grid gap-4">
            <div><p className="m-0 mb-2 text-[13px] font-semibold text-ink">What happens</p>
              <ul className="m-0 grid list-none gap-1.5 p-0">
                {deleting ? <>
                  <Point tone="done">Their record{record ? ` (${record})` : ""} moves to Trash in one piece.</Point>
                  <Point>Putting it back restores everything exactly as it was.</Point>
                </> : closed ? <>
                  <Point tone="done">Their record was closed and everything on it is kept.</Point>
                  <Point>To open it again, use Edit details and change the status.</Point>
                </> : <>
                  <Point tone="done">Their {plural(data.shifts, "shift")}{data.invoices ? `, ${plural(data.invoices, "invoice")}` : ""}{data.agreements ? `, ${plural(data.agreements, "agreement")}` : ""} and the rest of the record stay, read-only in history.</Point>
                  {data.upcoming ? <Point tone="warning">{plural(data.upcoming, "shift")} still to come {data.upcoming === 1 ? "is" : "are"} cancelled, with the reason written on {data.upcoming === 1 ? "it" : "each"}. Any offers for {data.upcoming === 1 ? "it" : "them"} are withdrawn.</Point> : <Point>They have no shifts still to come.</Point>}
                  <Point>Their status becomes "Exited". You can open the record again from Edit details.</Point>
                </>}
              </ul>
            </div>
            {fault && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] font-medium text-danger">{problem(fault, "That did not work. Nothing was changed.")}</p>}
            {!fault && (close.isSuccess || remove.isSuccess) && <p className="m-0 flex items-center gap-2 text-[13px] text-[#16815e]"><Check className="size-4" />Done</p>}
          </div>}
    </Modal>
  );
}
