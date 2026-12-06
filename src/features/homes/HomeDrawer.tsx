/** One home: its rooms and who lives in each, notes, documents, past residents and details. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive, ArchiveRestore, BedDouble, CalendarClock, Check, DoorOpen, Download, FileText, History, House, KeyRound, LogOut, MapPin, NotebookPen, Pencil, Phone, Plus, Send, Trash2, Upload, UserRound, Wrench, X,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Select } from "../../components/Select";
import { Skeleton } from "../../components/Skeleton";
import { ApiError, homesApi, type Home, type HomeDocumentCategory, type HomeNoteCategory, type HomeResidency, type HomeRoom } from "../../liveApi";
import { HomeFormModal, MoveInModal, MoveOutModal, RoomModal } from "./forms";
import {
  documentCategories, documentLabel, fileSize, initials, kindShort, leaseLabel, money, moneyCents, noteCategories, noteLabel, notify, relative, roomStates, sdaLabel, showDate, tenure,
} from "./model";

type Tab = "rooms" | "notes" | "documents" | "history" | "details";
const problem = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div className="min-w-0"><dt className="text-[11.5px] font-medium text-muted">{label}</dt><dd className="m-0 mt-0.5 text-[13.5px] font-medium leading-5 text-ink">{children}</dd></div>;
}
const none = <span className="font-normal text-muted">Not recorded</span>;

function RoomCard({ home, room, manage, onMoveIn, onMoveOut, onEdit }: { home: Home; room: HomeRoom; manage: boolean; onMoveIn: () => void; onMoveOut: () => void; onEdit: () => void }) {
  const look = roomStates[room.state];
  const stay = room.current;
  return (
    <li className="group/room grid gap-3 rounded-xl border border-line bg-white p-4 transition-colors hover:border-[#d5dcd8]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <strong className="text-[14px] font-semibold text-ink">{room.name}</strong>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${look.chip}`}><i className={`size-2 rounded-full ${look.dot}`} />{look.label}</span>
          </div>
          <p className="m-0 mt-1 text-[12px] text-muted">{room.weeklyRent ? `${moneyCents.format(room.weeklyRent)} a week` : "No rent set"}{room.features.length ? ` · ${room.features.join(" · ")}` : ""}</p>
        </div>
        {manage && <button type="button" className="icon-button shrink-0 opacity-60 transition-opacity group-hover/room:opacity-100" aria-label={`Edit ${room.name}`} onClick={onEdit}><Pencil className="size-3.5" /></button>}
      </div>

      {stay ? (
        <div className="flex items-center gap-3 rounded-lg bg-[#fafbfa] px-3 py-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#eceeed] text-[12px] font-semibold text-copy">{initials(stay.participantName)}</span>
          <div className="min-w-0 flex-1">
            <strong className="block truncate text-[13px] font-semibold text-ink">{stay.participantName}</strong>
            <small className="block text-[12px] text-muted">Since {showDate(stay.movesInOn, home.today)} · {tenure(stay.movesInOn, home.today)}{stay.movesOutOn ? <> · <span className={room.state === "moving_out" ? "font-semibold text-[#8a6a12]" : ""}>moves out {showDate(stay.movesOutOn, home.today)} ({relative(stay.movesOutOn, home.today)})</span></> : ""}</small>
          </div>
          {manage && <button type="button" className="secondary-button shrink-0" onClick={onMoveOut}><LogOut className="size-3.5" />{stay.movesOutOn ? "Change move-out" : "Move out"}</button>}
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-lg border border-dashed border-[#dfe4e1] px-3 py-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#f4f6f5] text-muted"><BedDouble className="size-4" /></span>
          <p className="m-0 min-w-0 flex-1 text-[12.5px] leading-5 text-muted">
            {room.state === "moving_in" && room.next ? <><strong className="font-semibold text-ink">{room.next.participantName}</strong> moves in {showDate(room.next.movesInOn, home.today)} ({relative(room.next.movesInOn, home.today)})</>
              : room.state === "unavailable" ? "Not on offer right now."
              : room.vacantSince ? <>Empty since {showDate(room.vacantSince, home.today)} ({relative(room.vacantSince, home.today)}){room.weeklyRent ? <> · <span className="text-[#c2440c]">{money.format(room.weeklyRent)} a week unlet</span></> : ""}</>
              : <>Nobody has lived here yet{room.weeklyRent ? <> · <span className="text-[#c2440c]">{money.format(room.weeklyRent)} a week unlet</span></> : ""}</>}
          </p>
          {manage && room.state !== "unavailable" && room.state !== "moving_in" && <button type="button" className="secondary-button shrink-0" onClick={onMoveIn}><DoorOpen className="size-3.5" />Move someone in</button>}
        </div>
      )}
      {stay && room.next && <p className="m-0 text-[12px] text-muted">Next: <strong className="font-semibold text-ink">{room.next.participantName}</strong> from {showDate(room.next.movesInOn, home.today)}</p>}
      {manage && room.state === "moving_out" && <button type="button" className="justify-self-start border-0 bg-transparent p-0 text-[12.5px] font-semibold text-ink underline decoration-[#cfd6d2] underline-offset-4 hover:decoration-ink" onClick={onMoveIn}>Book the next person in</button>}
    </li>
  );
}

function Notes({ home, onSaved }: { home: Home; onSaved: (home: Home) => void }) {
  const [category, setCategory] = useState<HomeNoteCategory>("general");
  const [body, setBody] = useState("");
  const [showResolved, setShowResolved] = useState(false);
  const add = useMutation({ mutationFn: () => homesApi.addNote(home.id, { category, body: body.trim() }), onSuccess: (next) => { onSaved(next); setBody(""); notify("Note added."); } });
  const resolve = useMutation({ mutationFn: ({ id, resolved }: { id: string; resolved: boolean }) => homesApi.resolveNote(home.id, id, resolved), onSuccess: (next, change) => { onSaved(next); notify(change.resolved ? "Marked as done." : "Opened again."); } });
  const remove = useMutation({ mutationFn: (id: string) => homesApi.removeNote(home.id, id), onSuccess: (next) => { onSaved(next); notify("Note deleted."); }, onError: (cause) => notify(problem(cause, "That note could not be deleted.")) });
  const open = home.notes.filter((note) => !note.resolvedAt);
  const done = home.notes.filter((note) => note.resolvedAt);
  const tracked = (value: HomeNoteCategory) => value === "maintenance" || value === "safety";
  return (
    <div className="grid gap-4">
      <form className="grid gap-2 rounded-xl border border-line p-3" onSubmit={(event) => { event.preventDefault(); if (body.trim().length >= 2) add.mutate(); }}>
        <div className="flex flex-wrap gap-1">{noteCategories.map((item) => (
          <button key={item.value} type="button" title={item.hint} aria-pressed={category === item.value} onClick={() => setCategory(item.value)}
            className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold transition-colors ${category === item.value ? "border-[#343b30] bg-[#343b30] text-white" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>{item.label}</button>
        ))}</div>
        <textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={4000} className="workspace-field min-h-16 py-2.5 leading-6" placeholder={category === "maintenance" ? "What needs fixing, and who has been told" : category === "safety" ? "The risk, or the check that was done" : category === "handover" ? "What the next shift needs to know" : "A note for the house team"} />
        {add.isError && <p role="alert" className="m-0 text-[12.5px] font-medium text-danger">{problem(add.error, "The note could not be added.")}</p>}
        <div className="flex items-center justify-between gap-2"><small className="text-[12px] text-muted">{tracked(category) ? "Stays open until someone marks it done." : "Everyone who can see this home can read it."}</small>
          <button className="secondary-button" disabled={add.isPending || body.trim().length < 2}><Send className="size-3.5" />{add.isPending ? "Adding…" : "Add note"}</button></div>
      </form>
      {home.notes.length === 0 ? <p className="m-0 rounded-xl border border-dashed border-[#dfe4e1] p-6 text-center text-[13px] text-muted">No notes yet. Handover, maintenance and safety notes for this house go here.</p> : (
        <ul className="m-0 grid list-none gap-2 p-0">
          {[...open, ...(showResolved ? done : [])].map((note) => (
            <li key={note.id} className={`group/note flex gap-3 rounded-xl border border-line p-3.5 ${note.resolvedAt ? "bg-[#fafbfa]" : "bg-white"}`}>
              {tracked(note.category)
                ? <button type="button" role="checkbox" aria-checked={Boolean(note.resolvedAt)} aria-label={note.resolvedAt ? "Open again" : "Mark as done"} onClick={() => resolve.mutate({ id: note.id, resolved: !note.resolvedAt })}
                    className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border ${note.resolvedAt ? "border-[#16815e] bg-[#16815e] text-white" : "border-[#c9d0cc] bg-white hover:border-ink"}`}>{note.resolvedAt && <Check className="size-3.5" strokeWidth={3} />}</button>
                : <span className="mt-0.5 grid size-5 shrink-0 place-items-center text-muted"><NotebookPen className="size-4" /></span>}
              <div className="min-w-0 flex-1">
                <p className={`m-0 whitespace-pre-wrap text-[13px] leading-5 ${note.resolvedAt ? "text-muted line-through decoration-[#c9d0cc]" : "text-ink"}`}>{note.body}</p>
                <p className="m-0 mt-1 text-[11.5px] text-muted"><span className={`mr-1.5 font-semibold ${note.category === "safety" && !note.resolvedAt ? "text-[#c44d63]" : note.category === "maintenance" && !note.resolvedAt ? "text-[#8a6a12]" : ""}`}>{noteLabel[note.category]}</span>{note.authorName} · {new Date(note.createdAt).toLocaleDateString("en-AU", { day: "numeric", month: "short" })}{note.resolvedAt ? ` · done ${new Date(note.resolvedAt).toLocaleDateString("en-AU", { day: "numeric", month: "short" })}` : ""}</p>
              </div>
              <button type="button" aria-label="Delete note" className="icon-button shrink-0 opacity-0 transition-opacity focus:opacity-100 group-hover/note:opacity-100" onClick={() => { if (window.confirm("Delete this note?")) remove.mutate(note.id); }}><Trash2 className="size-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
      {done.length > 0 && <button type="button" className="justify-self-start border-0 bg-transparent p-0 text-[12.5px] font-semibold text-copy hover:text-ink" onClick={() => setShowResolved((value) => !value)}>{showResolved ? "Hide finished" : `Show ${done.length} finished`}</button>}
    </div>
  );
}

function Documents({ home, manage, onChanged }: { home: Home; manage: boolean; onChanged: () => void }) {
  const [category, setCategory] = useState<HomeDocumentCategory>("lease");
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setError("");
    for (const file of [...files]) {
      try { setProgress(0); await homesApi.upload(home.id, file, category, setProgress); notify(`${file.name} uploaded.`); }
      catch (cause) { setError(problem(cause, `${file.name} could not be uploaded.`)); }
    }
    setProgress(undefined);
    if (picker.current) picker.current.value = "";
    onChanged();
  };
  const download = async (id: string, name: string) => {
    try {
      const blob = await homesApi.download(home.id, id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a"); link.href = url; link.download = name; link.rel = "noopener";
      document.body.appendChild(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (cause) { notify(problem(cause, `${name} could not be downloaded.`)); }
  };
  const remove = useMutation({ mutationFn: (id: string) => homesApi.removeDocument(home.id, id), onSuccess: () => { onChanged(); notify("Document deleted."); }, onError: (cause) => notify(problem(cause, "That document could not be deleted.")) });
  return (
    <div className="grid gap-4">
      {manage && (
        <div className="flex flex-wrap items-end gap-2 rounded-xl border border-dashed border-[#cfd6d2] bg-[#fbfcfb] p-3.5">
          <label className="grid min-w-[200px] flex-1 gap-1.5 text-[12.5px] font-semibold text-ink">What kind of document<Select value={category} onChange={(value) => setCategory(value as HomeDocumentCategory)} options={documentCategories.map((item) => ({ value: item.value, label: item.label }))} ariaLabel="Document kind" /></label>
          <input ref={picker} type="file" multiple hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.txt,.csv" onChange={(event) => void upload(event.target.files)} />
          <button type="button" className="secondary-button" disabled={progress !== undefined} onClick={() => picker.current?.click()}><Upload className="size-3.5" />{progress !== undefined ? `Uploading ${Math.round(progress * 100)}%` : "Upload files"}</button>
          {error && <p role="alert" className="m-0 basis-full text-[12.5px] font-medium text-danger">{error}</p>}
        </div>
      )}
      {home.documents.length === 0 ? <p className="m-0 rounded-xl border border-dashed border-[#dfe4e1] p-6 text-center text-[13px] text-muted">No documents yet. Keep the lease, SDA enrolment, fire safety statement and inspections here.</p> : (
        <ul className="m-0 grid list-none gap-1.5 p-0">
          {home.documents.map((document) => (
            <li key={document.id} className="group/doc flex items-center gap-3 rounded-xl border border-line bg-white px-3.5 py-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#f4f6f5] text-copy"><FileText className="size-4" /></span>
              <div className="min-w-0 flex-1"><strong className="block truncate text-[13px] font-semibold text-ink">{document.name}</strong>
                <small className="block text-[12px] text-muted">{documentLabel[document.category]} · {fileSize(document.sizeBytes)} · {new Date(document.createdAt).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" })}{document.uploadedByName ? ` · ${document.uploadedByName}` : ""}</small></div>
              <button type="button" className="icon-button" aria-label={`Download ${document.name}`} onClick={() => void download(document.id, document.name)}><Download className="size-3.5" /></button>
              {manage && <button type="button" className="icon-button opacity-0 transition-opacity focus:opacity-100 group-hover/doc:opacity-100" aria-label={`Delete ${document.name}`} onClick={() => { if (window.confirm(`Delete ${document.name}?`)) remove.mutate(document.id); }}><Trash2 className="size-3.5" /></button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function HistoryTab({ home, manage, onSaved }: { home: Home; manage: boolean; onSaved: (home: Home) => void }) {
  const remove = useMutation({ mutationFn: (id: string) => homesApi.removeStay(home.id, id), onSuccess: (next) => { onSaved(next); notify("Stay removed."); }, onError: (cause) => notify(problem(cause, "That stay could not be removed.")) });
  const when = (stay: HomeResidency) => stay.movesInOn > home.today ? "Booked" : !stay.movesOutOn || stay.movesOutOn > home.today ? "Lives here" : "Moved out";
  if (!home.residencies.length) return <p className="m-0 rounded-xl border border-dashed border-[#dfe4e1] p-6 text-center text-[13px] text-muted">Nobody has lived here yet. Every move-in and move-out is kept here.</p>;
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <table className="w-full border-collapse text-left text-[13px]">
        <thead><tr className="border-b border-line bg-[#fbfcfb] text-[11.5px] uppercase tracking-[.04em] text-muted"><th className="px-3.5 py-2.5 font-semibold">Who</th><th className="px-3 py-2.5 font-semibold">Room</th><th className="px-3 py-2.5 font-semibold">Stay</th><th className="w-10" /></tr></thead>
        <tbody>
          {home.residencies.map((stay) => (
            <tr key={stay.id} className="group/stay border-b border-[#eef2f0] last:border-0">
              <td className="px-3.5 py-2.5 align-top"><strong className="block font-semibold text-ink">{stay.participantName}</strong><small className="text-[12px] text-muted">{when(stay)}</small></td>
              <td className="px-3 py-2.5 align-top text-copy">{stay.roomName}</td>
              <td className="px-3 py-2.5 align-top text-copy">{showDate(stay.movesInOn)} – {stay.movesOutOn ? showDate(stay.movesOutOn) : "now"}<small className="block text-[12px] text-muted">{tenure(stay.movesInOn, stay.movesOutOn && stay.movesOutOn < home.today ? stay.movesOutOn : home.today)}{stay.moveOutReason ? ` · ${stay.moveOutReason}` : ""}</small></td>
              <td className="px-2 py-2.5 align-top">{manage && <button type="button" title="Entered by mistake? Remove it" aria-label={`Remove ${stay.participantName}'s stay`} className="icon-button opacity-0 transition-opacity focus:opacity-100 group-hover/stay:opacity-100" onClick={() => { if (window.confirm(`Remove this stay for ${stay.participantName}? Only do this if it was entered by mistake. To record someone leaving, use Move out.`)) remove.mutate(stay.id); }}><Trash2 className="size-3.5" /></button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function HomeDrawer({ id, manage, onClose }: { id: string; manage: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["homes", "one", id], queryFn: () => homesApi.get(id), retry: false });
  const [tab, setTab] = useState<Tab>("rooms");
  const [dialog, setDialog] = useState<{ kind: "edit" } | { kind: "room"; room?: HomeRoom } | { kind: "move-in"; room?: HomeRoom } | { kind: "move-out"; room: HomeRoom }>();
  const home = query.data;
  const saved = (next: Home) => { queryClient.setQueryData(["homes", "one", id], next); void queryClient.invalidateQueries({ queryKey: ["homes", "list"] }); void queryClient.invalidateQueries({ queryKey: ["homes", "options"] }); void queryClient.invalidateQueries({ queryKey: ["notifications"] }); };
  const refresh = () => { void query.refetch(); void queryClient.invalidateQueries({ queryKey: ["homes", "list"] }); };
  const archive = useMutation({ mutationFn: (status: "active" | "archived") => homesApi.change(id, { status }), onSuccess: (next) => { saved(next); notify(next.status === "archived" ? `${next.name} archived.` : `${next.name} is active again.`); }, onError: (cause) => notify(problem(cause, "That could not be changed.")) });
  useEffect(() => { const escape = (event: KeyboardEvent) => { if (event.key === "Escape" && !dialog) onClose(); }; window.addEventListener("keydown", escape); return () => window.removeEventListener("keydown", escape); }, [onClose, dialog]);
  const close = (next?: Home, message?: string) => { if (next) { saved(next); if (message) notify(message); } setDialog(undefined); };
  const openIssues = home?.notes.filter((note) => (note.category === "maintenance" || note.category === "safety") && !note.resolvedAt).length ?? 0;
  const tabs: Array<{ id: Tab; label: string; count?: number; Icon: typeof House }> = [
    { id: "rooms", label: "Rooms", count: home?.rooms, Icon: BedDouble },
    { id: "notes", label: "Notes", count: openIssues || undefined, Icon: NotebookPen },
    { id: "documents", label: "Documents", count: home?.documents.length || undefined, Icon: FileText },
    { id: "history", label: "Who lived here", Icon: History },
    { id: "details", label: "Details", Icon: House },
  ];

  return (
    <div className="app-backdrop fixed inset-0 z-[110] flex justify-end" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside role="dialog" aria-modal="true" aria-label={home ? home.name : "Home"} className="drawer-in flex h-full w-full max-w-[760px] flex-col bg-white shadow-2xl">
        <header className="grid gap-4 border-b border-line px-5 pt-5 sm:px-6 sm:pt-6">
          <div className="flex items-start justify-between gap-4">
            {home ? (
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[12px] font-semibold text-muted">
                  <span className="rounded-md bg-[#f4f6f5] px-2 py-0.5 text-ink">{kindShort[home.kind]}</span>
                  {home.sdaCategory && <span>{sdaLabel[home.sdaCategory]}</span>}
                  {home.status === "archived" && <span className="rounded-md bg-[#f1f3f2] px-2 py-0.5">Archived</span>}
                </div>
                <h2 className="m-0 mt-2 text-[21px]! font-semibold! leading-7">{home.name}</h2>
                <p className="m-0 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
                  {(home.addressLine || home.suburb) && <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{[home.addressLine, [home.suburb, home.state, home.postcode].filter(Boolean).join(" ")].filter(Boolean).join(", ")}</span>}
                  {home.phone && <a href={`tel:${home.phone.replace(/\s+/g, "")}`} className="inline-flex items-center gap-1 text-muted no-underline hover:text-ink"><Phone className="size-3.5" />{home.phone}</a>}
                  {home.managerName && <span className="inline-flex items-center gap-1"><UserRound className="size-3.5" />{home.managerName}</span>}
                </p>
              </div>
            ) : <div className="grid flex-1 gap-2"><Skeleton className="h-5 w-24" /><Skeleton className="h-7 w-2/3" /><Skeleton className="h-4 w-1/2" /></div>}
            <div className="flex shrink-0 items-center gap-1.5">
              {home && manage && <button type="button" className="secondary-button" onClick={() => setDialog({ kind: "edit" })}><Pencil className="size-3.5" />Edit</button>}
              <button type="button" className="icon-button max-sm:size-11!" aria-label="Close" onClick={onClose}><X className="size-4" /></button>
            </div>
          </div>
          {home && (
            <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Fact label="Rooms filled"><span className="tabular-nums">{home.occupied} of {home.rooms - home.unavailable}</span>{home.unavailable ? <small className="block text-[11.5px] font-normal text-muted">{home.unavailable} not on offer</small> : null}</Fact>
              <Fact label="Rent a week"><span className="tabular-nums">{money.format(home.weeklyRent)}</span>{home.vacantRent ? <small className="block text-[11.5px] font-normal text-[#c2440c]">{money.format(home.vacantRent)} unlet</small> : null}</Fact>
              <Fact label="Lease">{home.leaseEndsOn ? <><span className={home.leaseState === "ending" ? "text-[#8a6a12]" : home.leaseState === "ended" ? "text-[#c44d63]" : ""}>Ends {showDate(home.leaseEndsOn, home.today)}</span><small className="block text-[11.5px] font-normal text-muted">{leaseLabel[home.leaseState]} · {relative(home.leaseEndsOn, home.today)}</small></> : none}</Fact>
              <Fact label="Staffing">{home.staffing ?? none}</Fact>
            </dl>
          )}
          <nav className="-mb-px flex gap-1 overflow-x-auto" role="tablist">
            {tabs.map((item) => (
              <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 border-0 border-b-2 bg-transparent px-3 pb-3 pt-1 text-[13px] font-semibold transition-colors ${tab === item.id ? "border-[#343b30] text-ink" : "border-transparent text-muted hover:text-ink"}`}>
                <item.Icon className="size-3.5" />{item.label}{item.count !== undefined && <span className={`rounded-full px-1.5 text-[11px] ${item.id === "notes" ? "bg-[#fbf3d9] text-[#8a6a12]" : "bg-[#f1f3f2] text-muted"}`}>{item.count}</span>}
              </button>
            ))}
          </nav>
        </header>

        <div className="grid content-start gap-4 overflow-y-auto p-5 sm:p-6">
          {query.isLoading ? <div className="grid gap-3">{[0, 1, 2].map((row) => <Skeleton key={row} className="h-24 w-full" />)}</div>
            : query.isError || !home ? <p role="alert" className="m-0 rounded-xl border border-warning/30 bg-warning/5 p-4 text-[13.5px] text-copy">{problem(query.error, "This home could not be opened.")}</p>
            : tab === "rooms" ? (
              <>
                {manage && home.status === "active" && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="m-0 text-[12.5px] text-muted">{home.vacant ? `${home.vacant} empty ${home.vacant === 1 ? "room" : "rooms"}` : "Every room on offer is filled or booked"}{home.movingOut ? ` · ${home.movingOut} moving out soon` : ""}</p>
                    <div className="flex gap-2">
                      <button type="button" className="secondary-button" onClick={() => setDialog({ kind: "room" })}><Plus className="size-3.5" />Add room</button>
                      {home.roomList.length > 0 && <button type="button" className="secondary-button" onClick={() => setDialog({ kind: "move-in" })}><DoorOpen className="size-3.5" />Move someone in</button>}
                    </div>
                  </div>
                )}
                {home.roomList.length === 0 ? <p className="m-0 rounded-xl border border-dashed border-[#dfe4e1] p-6 text-center text-[13px] text-muted">No rooms yet. Add the bedrooms people live in.</p> : (
                  <ul className="m-0 grid list-none gap-2.5 p-0">{home.roomList.map((room) => (
                    <RoomCard key={room.id} home={home} room={room} manage={manage && home.status === "active"} onEdit={() => setDialog({ kind: "room", room })} onMoveIn={() => setDialog({ kind: "move-in", room })} onMoveOut={() => setDialog({ kind: "move-out", room })} />
                  ))}</ul>
                )}
              </>
            ) : tab === "notes" ? <Notes home={home} onSaved={saved} />
            : tab === "documents" ? <Documents home={home} manage={manage} onChanged={refresh} />
            : tab === "history" ? <HistoryTab home={home} manage={manage} onSaved={saved} />
            : (
              <div className="grid gap-5">
                <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-3.5 rounded-xl bg-canvas p-4 sm:grid-cols-3">
                  <Fact label="Kind">{kindShort[home.kind]}{home.sdaCategory ? ` · ${sdaLabel[home.sdaCategory]}` : ""}</Fact>
                  <Fact label="House leader">{home.managerName ?? none}</Fact>
                  <Fact label="Phone">{home.phone ?? none}</Fact>
                  <Fact label="Landlord or SDA provider">{home.landlord ?? none}</Fact>
                  <Fact label="Lease starts">{home.leaseStartsOn ? showDate(home.leaseStartsOn) : none}</Fact>
                  <Fact label="Lease ends">{home.leaseEndsOn ? showDate(home.leaseEndsOn) : none}</Fact>
                </dl>
                <section className="grid gap-2"><h3 className="m-0 text-[12px]! font-semibold! uppercase tracking-[.06em] text-muted">Features</h3>
                  {home.features.length ? <div className="flex flex-wrap gap-1.5">{home.features.map((feature) => <span key={feature} className="rounded-md bg-[#f1f3f2] px-2 py-1 text-[12.5px] font-medium text-ink">{feature}</span>)}</div> : <p className="m-0 text-[13px] text-muted">None recorded.</p>}
                </section>
                <section className="grid gap-2"><h3 className="m-0 flex items-center gap-1.5 text-[12px]! font-semibold! uppercase tracking-[.06em] text-muted"><KeyRound className="size-3.5" />Getting in and house rules</h3>
                  <p className="m-0 whitespace-pre-wrap text-[13.5px] leading-6 text-copy">{home.accessNotes ?? <span className="text-muted">Nothing recorded yet.</span>}</p>
                </section>
                {openIssues > 0 && <button type="button" onClick={() => setTab("notes")} className="flex items-center gap-2 rounded-xl border border-[#ecdcae] bg-[#fdf8e7] p-3 text-left text-[13px] text-[#6f5510]"><Wrench className="size-4 shrink-0" />{openIssues} maintenance or safety {openIssues === 1 ? "note is" : "notes are"} still open.</button>}
                {manage && (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-line p-3.5">
                    <span className="text-[12.5px] leading-5 text-muted">{home.status === "archived" ? "Archived homes keep their history and documents, and are hidden from the list." : "Stopped running this home? Archive it once everyone has moved out. Its history is kept."}</span>
                    <button type="button" className="secondary-button shrink-0" disabled={archive.isPending} onClick={() => archive.mutate(home.status === "archived" ? "active" : "archived")}>{home.status === "archived" ? <><ArchiveRestore className="size-3.5" />Restore</> : <><Archive className="size-3.5" />Archive</>}</button>
                  </div>
                )}
                <p className="m-0 flex items-center gap-1.5 text-[12px] text-muted"><CalendarClock className="size-3.5" />Last changed {new Date(home.updatedAt).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p>
              </div>
            )}
        </div>
      </aside>

      {home && dialog?.kind === "edit" && <HomeFormModal home={home} onClose={() => setDialog(undefined)} onSaved={(next) => close(next, "Home saved.")} />}
      {home && dialog?.kind === "room" && <RoomModal home={home} room={dialog.room} onClose={() => setDialog(undefined)} onSaved={(next) => close(next, dialog.room ? "Room saved." : "Room added.")} />}
      {home && dialog?.kind === "move-in" && <MoveInModal home={home} room={dialog.room} onClose={() => setDialog(undefined)} onSaved={(next) => close(next, "Move-in saved.")} />}
      {home && dialog?.kind === "move-out" && <MoveOutModal home={home} room={dialog.room} onClose={() => setDialog(undefined)} onSaved={(next) => close(next, "Move-out saved.")} />}
    </div>
  );
}
