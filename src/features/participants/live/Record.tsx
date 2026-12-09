import { useQuery } from "@tanstack/react-query";
import { RemoveParticipant } from "../../people/RemovePerson";
import { openRosterFor } from "../../roster/components/RosterFilter";
import { Archive, ArrowLeft, CalendarPlus, CalendarSearch, Cake, Hash, Mail, Phone, RefreshCw, StickyNote, TriangleAlert, UploadCloud, UserRoundPen, UserRoundX } from "lucide-react";
import { useState } from "react";
import { api } from "../../../api";
import { Skeleton } from "../../../components/Skeleton";
import { can, canAccessPage } from "../../../config/product";
import { ScheduleList } from "../../schedules/ScheduleList";
import { ApiError, liveApi } from "../../../liveApi";
import { DocumentsTab } from "./Documents";
import { EditDetailsModal } from "./forms";
import { AgreementsTab, ContactsTab, NotesTab, OverviewTab, PlanTab, RecordRail, ShiftsTab, TimelineTab, type RecordTab } from "./sections";
import { ageFrom, canManageParticipants, formatDate, formatNdis, fullName, initialsOf, isWorkspaceAdmin, navigate, plural, StatusPill } from "./shared";

function BackLink({ onBack }: { onBack: () => void }) {
  return <button type="button" onClick={onBack} className="mb-4 inline-flex items-center gap-1.5 border-0 bg-transparent p-0 text-[13px] font-semibold text-ink hover:underline"><ArrowLeft size={15} />All participants</button>;
}

function RecordSkeleton({ onBack }: { onBack: () => void }) {
  return (
    <section className="pinned-workspace-page" role="status" aria-label="Loading participant record" aria-busy="true">
      <BackLink onBack={onBack} />
      <div className="mb-5 flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-white p-5"><Skeleton className="size-16 rounded-full" /><div className="grid flex-1 gap-2.5"><Skeleton className="h-6 w-56" /><Skeleton className="h-3.5 w-80 max-w-full" /></div><Skeleton className="h-9 w-28 rounded-lg" /><Skeleton className="h-9 w-28 rounded-lg" /></div>
      <Skeleton className="mb-5 h-10 w-[min(640px,100%)] rounded-[10px]" />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid content-start gap-5">{[168, 220, 180].map((height) => <div key={height} className="grid content-start gap-3 rounded-2xl border border-line bg-white p-5" style={{ minHeight: height }}><Skeleton className="h-4 w-32" /><Skeleton className="h-8 w-44" /><Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-2/3" /></div>)}</div>
        <div className="grid content-start gap-5">{[260, 150].map((height) => <div key={height} className="grid content-start gap-3 rounded-2xl border border-line bg-white p-5" style={{ minHeight: height }}><Skeleton className="h-4 w-28" /><Skeleton className="h-12 w-full rounded-xl" /><Skeleton className="h-12 w-full rounded-xl" /></div>)}</div>
      </div>
    </section>
  );
}

/** One participant's full record: header, alerts, and a tab per part of the record. */
export function ParticipantRecordPage({ id, role, onBack, initialTab }: { id: string; role: string; onBack: () => void; initialTab?: RecordTab }) {
  const session = useQuery({ queryKey: ["me"], queryFn: api.me, staleTime: 60_000 });
  const record = useQuery({ queryKey: ["participant-record", id], queryFn: () => liveApi.participantRecord(id), retry: (count, error) => !(error instanceof ApiError && [403, 404].includes(error.status)) && count < 2 });
  const [tab, setTab] = useState<RecordTab>(initialTab ?? "overview");
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [pickerRequest, setPickerRequest] = useState(0);
  const [noteRequest, setNoteRequest] = useState(0);
  const activeRole = session.data?.role ?? role;
  const subject = session.data ?? { role: activeRole };
  const canManage = canManageParticipants(subject);
  const canRoster = canAccessPage(session.data ?? { role: activeRole }, "roster");

  if (record.isLoading) return <RecordSkeleton onBack={onBack} />;
  if (record.isError || !record.data) {
    const status = record.error instanceof ApiError ? record.error.status : 0;
    const gone = status === 404; const denied = status === 403;
    return (
      <section className="pinned-workspace-page">
        <BackLink onBack={onBack} />
        <div role="alert" className="grid place-items-center gap-2 rounded-2xl border border-line bg-white px-6 py-16 text-center">
          <span className={`grid size-12 place-items-center rounded-full ${gone || denied ? "bg-[#f4f7f5] text-muted" : "bg-[#fbe6ea] text-[#c44d63]"}`}><UserRoundX className="size-5" /></span>
          <strong className="text-sm font-semibold text-ink">{gone ? "This participant is no longer on file" : denied ? "Your role cannot open participant records" : "We couldn’t load this record"}</strong>
          <p className="m-0 max-w-[44ch] text-[13px] text-muted">{gone ? "The record may have been removed, or the link is out of date." : denied ? "Ask a workspace owner or administrator if you need access." : "Check your connection and try again."}</p>
          <div className="mt-2 flex gap-2"><button className="secondary-button" onClick={onBack}>Back to participants</button>{!gone && !denied && <button className="primary-button" onClick={() => record.refetch()}><RefreshCw size={15} />Try again</button>}</div>
        </div>
      </section>
    );
  }

  const data = record.data;
  const { participant } = data;
  const name = fullName(participant);
  const age = ageFrom(participant.dateOfBirth);
  const openNotes = () => { setTab("notes"); setNoteRequest((value) => value + 1); };
  const openUpload = () => { setTab("documents"); setPickerRequest((value) => value + 1); };
  const tabs: Array<[RecordTab, string, number | undefined]> = [
    ["overview", "Overview", undefined], ["plan", "Plan & funding", data.plans.length], ["shifts", "Shifts", data.available.shifts ? data.shifts.length : undefined], ...(canRoster && subject.role !== "support_worker" ? [["schedules", "Repeating schedules", undefined] as [RecordTab, string, undefined]] : []), ["documents", "Documents", data.documents.length],
    ["contacts", "Contacts", data.contacts.length], ["agreements", "Agreements", data.agreements.length], ["notes", "Notes", data.notes.length], ["timeline", "Timeline", undefined],
  ];

  return (
    <section className="pinned-workspace-page">
      <BackLink onBack={onBack} />

      <header className="mb-5 rounded-2xl border border-line bg-white p-5">
        <div className="flex flex-wrap items-start gap-x-5 gap-y-4">
          <span className="grid size-16 shrink-0 place-items-center rounded-full bg-pine-800 text-[20px] font-semibold tracking-[-.02em] text-white">{initialsOf(name)}</span>
          <div className="min-w-0 flex-1 basis-[280px]">
            <p className="m-0 mb-1 text-[12.5px] font-medium text-muted">Participant record</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5"><h1 className="m-0 text-[26px]! font-semibold! leading-[1.15]! tracking-[-.03em]! text-ink">{name}</h1><StatusPill status={participant.status} /></div>
            <ul className="m-0 mt-2.5 flex list-none flex-wrap gap-x-5 gap-y-1.5 p-0 text-[13px] text-copy">
              {participant.preferredName && participant.preferredName !== participant.firstName && <li className="flex items-center gap-1.5"><span className="text-muted">Known as</span><strong className="font-semibold text-ink">{participant.preferredName}</strong></li>}
              <li className="flex items-center gap-1.5"><Hash size={13} className="text-muted" /><span className="text-muted">NDIS</span><span className="font-medium text-ink tabular-nums">{formatNdis(participant.ndisNumber)}</span></li>
              <li className="flex items-center gap-1.5"><Cake size={13} className="text-muted" />{age !== undefined ? <><span className="font-medium text-ink">{age} years old</span><span className="text-muted">· born {formatDate(participant.dateOfBirth)}</span></> : <span className="text-muted">Date of birth not recorded</span>}</li>
              {participant.phone && <li className="flex items-center gap-1.5"><Phone size={13} className="text-muted" /><a className="text-ink no-underline hover:underline" href={`tel:${participant.phone.replace(/\s+/g, "")}`}>{participant.phone}</a></li>}
              {participant.email && <li className="flex min-w-0 items-center gap-1.5"><Mail size={13} className="shrink-0 text-muted" /><a className="truncate text-ink no-underline hover:underline" href={`mailto:${participant.email}`}>{participant.email}</a></li>}
            </ul>
          </div>
          {(canManage || canRoster) && <div className="flex flex-wrap items-center gap-2">
            {canManage && <button className="secondary-button" onClick={() => setEditing(true)}><UserRoundPen size={15} />Edit details</button>}
            {canManage && data.available.notes && <button className="secondary-button" onClick={openNotes}><StickyNote size={15} />Add note</button>}
            {canManage && data.available.documents && <button className="secondary-button" onClick={openUpload}><UploadCloud size={15} />Upload document</button>}
            {canRoster && <button className="secondary-button" onClick={() => openRosterFor({ participants: [{ id: participant.id, name }] })}><CalendarSearch size={15} />See on roster</button>}
            {canManage && <button className="secondary-button text-danger" onClick={() => setRemoving(true)}><Archive size={15} />{participant.status === "exited" ? "Closed" : "Remove"}</button>}
            {canRoster && participant.status === "active" && <button className="primary-button" onClick={() => navigate({ page: "roster", action: "create-shift" })}><CalendarPlus size={15} />Create shift</button>}
          </div>}
        </div>
        {!canManage && <p className="m-0 mt-4 rounded-lg bg-[#f4f7f5] px-3.5 py-2.5 text-[12.5px] text-muted">You have read-only access to this record.</p>}
      </header>

      {participant.criticalAlerts.length > 0 && (
        <div role="alert" className="mb-5 flex gap-3.5 rounded-2xl border border-[#f0c2cb] bg-[#fbe6ea] px-5 py-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#c44d63] text-white"><TriangleAlert className="size-[18px]" /></span>
          <div className="min-w-0">
            <strong className="block text-[14px] font-semibold text-[#8f2f44]">{plural(participant.criticalAlerts.length, "critical alert")} · read before providing support</strong>
            <ul className="m-0 mt-1.5 grid list-none gap-1 p-0">{participant.criticalAlerts.map((alert) => <li key={alert} className="flex gap-2 text-[13.5px] font-medium leading-5 text-[#8f2f44]"><span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-[#c44d63]" /><span className="break-words">{alert}</span></li>)}</ul>
          </div>
        </div>
      )}

      <div role="tablist" aria-label="Record sections" className="workspace-tabs">
        {tabs.map(([tabId, label, count]) => <button key={tabId} role="tab" id={`record-tab-${tabId}`} aria-selected={tab === tabId} className={tab === tabId ? "active" : ""} onClick={() => setTab(tabId)}>{label}{count !== undefined && <span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${tab === tabId ? "bg-[#f4f6f5] text-ink" : "bg-white/70 text-muted"}`}>{count}</span>}</button>)}
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div role="tabpanel" aria-labelledby={`record-tab-${tab}`} className="min-w-0">
          {tab === "overview" && <OverviewTab record={data} canManage={canManage} canRoster={canRoster} onTab={setTab} onAddNote={openNotes} />}
          {tab === "plan" && <PlanTab record={data} canManage={canManage} />}
          {tab === "shifts" && <ShiftsTab record={data} canManage={canManage} canRoster={canRoster} />}
          {tab === "schedules" && <section aria-label="Repeating schedules" className="grid gap-3"><p className="m-0 text-[13px] text-muted">Support that happens every week or every second week. The roster adds these shifts for the weeks ahead and gives each to the usual worker when they can take it.</p><ScheduleList participantId={participant.id} canManage={can(subject, "roster", "manage")} showParticipant={false} compact /></section>}
          {tab === "documents" && <DocumentsTab record={data} canManage={canManage} pickerRequest={pickerRequest} />}
          {tab === "contacts" && <ContactsTab record={data} canManage={canManage} />}
          {tab === "agreements" && <AgreementsTab record={data} canManage={canManage} />}
          {tab === "notes" && <NotesTab record={data} canManage={canManage} viewer={{ id: session.data?.id, admin: isWorkspaceAdmin(subject) }} focusRequest={noteRequest} />}
          {tab === "timeline" && <TimelineTab record={data} canManage={canManage} />}
        </div>
        <RecordRail record={data} canRoster={canRoster} onTab={setTab} />
      </div>

      {editing && <EditDetailsModal participant={participant} onClose={() => setEditing(false)} />}
      {removing && <RemoveParticipant id={participant.id} onClose={() => setRemoving(false)} onDone={(deleted) => { if (deleted) onBack(); }} />}
    </section>
  );
}
