import { useState } from "react";
import { Directory } from "../features/participants/live/Directory";
import { ParticipantRecordPage } from "../features/participants/live/Record";

/** Participants in real-data mode: the directory, and a full-page record opened from a row. */
export function LiveParticipants({ role }: { role: string }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const open = (id: string | null) => { setSelectedId(id); window.scrollTo({ top: 0 }); document.querySelector("main")?.scrollTo?.({ top: 0 }); };
  return selectedId ? <ParticipantRecordPage key={selectedId} id={selectedId} role={role} onBack={() => open(null)} /> : <Directory role={role} onOpen={open} />;
}
