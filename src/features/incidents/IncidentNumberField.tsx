import { useQuery } from "@tanstack/react-query";
import { Check, Hash, Siren } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { incidentsApi } from "../../liveApi";
import { timeOnly } from "./model";
import { ReportIncidentModal } from "./ReportIncident";

export const INCIDENT_NUMBER = /^INC-\d{4}-\d{4,}$/;

/**
 * Asked in a shift note when an incident happened: the incident report number. Reports already filed for this shift
 * can be picked; a number can be typed; or the incident can be reported there and then, which fills the number in.
 */
export function IncidentNumberField({ shiftId, noteId, value, onChange, error }: { shiftId?: string; noteId?: string; value: string; onChange: (value: string) => void; error?: string }) {
  const [reporting, setReporting] = useState(false);
  const filed = useQuery({ queryKey: ["shift-incidents", shiftId], queryFn: () => incidentsApi.forShift(shiftId!), enabled: Boolean(shiftId), staleTime: 30_000, retry: false });
  const typed = value.trim().toUpperCase();
  const looksRight = !typed || INCIDENT_NUMBER.test(typed);

  return (
    <div className="pop-in grid gap-2.5 border-t border-[#f0c2cb] pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-ink">Incident report number</span>
        <button type="button" onClick={() => setReporting(true)} disabled={!shiftId} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border-0 bg-[#c44d63] px-3 text-[12.5px] font-semibold text-[#fff] transition-colors hover:bg-[#ab3f54] disabled:opacity-50 max-sm:min-h-11"><Siren className="size-4" />Report it now</button>
      </div>
      {(filed.data?.length ?? 0) > 0 && (
        <div className="grid gap-1.5">
          <span className="text-[12px] text-muted">Already reported for this shift:</span>
          <div className="flex flex-wrap gap-1.5">
            {filed.data!.map((incident) => {
              const on = typed === incident.number;
              return <button key={incident.id} type="button" aria-pressed={on} onClick={() => onChange(on ? "" : incident.number)} title={incident.summary}
                className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-semibold transition-colors ${on ? "border-[#c44d63] bg-[#c44d63] text-[#fff]" : "border-[#f0c2cb] bg-white text-[#a53a50] hover:bg-[#fdf2f4]"}`}>
                {on && <Check className="size-3.5" />}<span className="font-mono">{incident.number}</span><span className={`truncate font-normal ${on ? "text-white/85" : "text-muted"}`}>· {incident.summary.slice(0, 40)} · {timeOnly.format(new Date(incident.occurredAt))}</span>
              </button>;
            })}
          </div>
        </div>
      )}
      <label className="flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-2.5 focus-within:border-[#aab3ae] max-sm:h-11" style={error || !looksRight ? { borderColor: "#c44d63" } : undefined}>
        <Hash className="size-4 text-muted" />
        <input className="min-w-0 flex-1 border-0 bg-transparent font-mono text-[13px] uppercase outline-0 placeholder:font-sans placeholder:normal-case" value={value} maxLength={20} onChange={(event) => onChange(event.target.value.toUpperCase())} placeholder="e.g. INC-2026-0001" aria-label="Incident report number" aria-invalid={Boolean(error) || !looksRight} />
        {typed && looksRight && <Check className="size-4 text-[#16815e]" aria-label="Looks right" />}
      </label>
      {error ? <p role="alert" className="m-0 text-[12.5px] font-medium text-[#a53a50]">{error}</p>
        : !looksRight ? <p className="m-0 text-[12.5px] text-[#a53a50]">Incident numbers look like INC-2026-0001.</p>
        : !typed && <p className="m-0 text-[12px] leading-5 text-muted">No number yet? Report it now and the number is filled in here. If someone else is reporting it, you can add the number later.</p>}
      {/* Outside the note's own form, and its events stopped here, so sending the report never submits the note. */}
      {reporting && shiftId && createPortal(<div onSubmit={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}><ReportIncidentModal shiftId={shiftId} noteId={noteId} forNote onClose={() => setReporting(false)} onReported={(incident) => onChange(incident.number)} /></div>, document.body)}
    </div>
  );
}
