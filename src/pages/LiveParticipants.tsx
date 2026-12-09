import { useState } from "react";
import { Directory } from "../features/participants/live/Directory";
import { ParticipantRecordPage } from "../features/participants/live/Record";
import type { RecordTab } from "../features/participants/live/sections";

const recordTabs: RecordTab[] = ["overview", "plan", "shifts", "schedules", "documents", "contacts", "agreements", "notes", "timeline"];
/** `#/participants?id=…&tab=plan` (from Leads, Plan budgets or a notification) opens that record, on that tab. */
function linked() {
  const query = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
  const id = query.get("id");
  const tab = query.get("tab") as RecordTab | null;
  return { id: id && /^[0-9a-f-]{36}$/i.test(id) ? id : null, tab: tab && recordTabs.includes(tab) ? tab : undefined };
}

/** Participants in real-data mode: the directory, and a full-page record opened from a row. */
export function LiveParticipants({ role }: { role: string }) {
  const [start] = useState(linked);
  const [selectedId, setSelectedId] = useState<string | null>(start.id);
  const open = (id: string | null) => { setSelectedId(id); window.scrollTo({ top: 0 }); document.querySelector("main")?.scrollTo?.({ top: 0 }); };
  return selectedId ? <ParticipantRecordPage key={selectedId} id={selectedId} role={role} initialTab={selectedId === start.id ? start.tab : undefined} onBack={() => open(null)} /> : <Directory role={role} onOpen={open} />;
}
