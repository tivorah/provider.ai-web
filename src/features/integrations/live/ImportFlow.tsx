import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Download, FileSpreadsheet, RefreshCw, Search, Sparkles, TriangleAlert, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { CountUp } from "../../../components/CountUp";
import { Pagination, usePagination } from "../../../components/Pagination";
import { Select } from "../../../components/Select";
import { ApiError, integrationsApi, type ImportEntity, type ImportPreview, type ImportRow, type ImportRowState, type ImportSource, type IntegrationItem } from "../../../liveApi";
import type { Page } from "../../../types";

/** About 2 MB of text: the most the server will read in one file. */
const MAX_FILE_CHARACTERS = 2_000_000;
/** How each kind of record is talked about, where it lands, and what its table shows. `columns` is for kinds that are not people. */
const words: Record<ImportEntity, { one: string; many: string; title: string; page: Page; open: string; list: string; everything: string; landed: string; columns?: [string, string, string, string]; refresh: string[] }> = {
  participants: { one: "participant", many: "participants", title: "Participants", page: "participants", open: "Open Participants", list: "client list", everything: "Everyone", landed: "They are in Participants now, marked active.", refresh: ["participants"] },
  workers: { one: "team member", many: "team members", title: "Team members", page: "people", open: "Open Workforce", list: "staff list", everything: "Everyone", landed: "They are in Workforce now, marked active.", refresh: ["employees", "workers"] },
  shifts: { one: "shift", many: "shifts", title: "Shifts", page: "roster", open: "Open Roster", list: "roster or shift list", everything: "Every shift", landed: "They are on the roster as drafts. Publish them when you are ready for workers to see them.", columns: ["Participant", "Date", "Time", "Worker"], refresh: ["shifts"] },
  support_rates: { one: "support rate", many: "support rates", title: "Support rates", page: "finance", open: "Open Accounting & payroll", list: "price list", everything: "Every rate", landed: "They are in Accounting & payroll, under Set-up.", columns: ["Support", "Item number", "Rate", "GST"], refresh: ["finance"] },
  pay_rates: { one: "pay rate", many: "pay rates", title: "Pay rates", page: "finance", open: "Open Accounting & payroll", list: "pay rate list", everything: "Every rate", landed: "They are in Accounting & payroll, under Set-up.", columns: ["Team member", "Email", "Pay rate", "Classification"], refresh: ["finance"] },
};
/** Coloured words, not filled badges: easier to scan down a long list. */
const states: Record<ImportRowState, { label: string; colour: string }> = {
  new: { label: "New", colour: "text-[#16815e]" },
  possible: { label: "Check first", colour: "text-[#a8690c]" },
  update: { label: "Would change", colour: "text-[#2a78d6]" },
  exists: { label: "Already here", colour: "text-muted" },
  imported: { label: "Brought in", colour: "text-muted" },
  incomplete: { label: "Can’t bring in", colour: "text-[#c44d63]" },
};
const filters: Array<"all" | ImportRowState> = ["all", "new", "possible", "update", "exists", "imported", "incomplete"];
const selectable = (row: ImportRow) => row.state === "new" || row.state === "possible" || row.state === "update";
const nameOf = (row: ImportRow) => row.title ?? `${row.firstName ?? ""} ${row.lastName ?? ""}`.trim();
/** Hand the browser a file to save. */
function saveFile(name: string, text: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  link.download = name; document.body.append(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
const problem = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);
const count = (amount: number, entity: ImportEntity) => `${amount} ${amount === 1 ? words[entity].one : words[entity].many}`;
const birthday = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/**
 * Bring records in from one source: choose what, check what would come across, then bring the chosen ones in.
 * Nothing is saved until the last step, and the server reads the source again then, so the list cannot be tampered with.
 * `only` narrows what is offered (the Roster screen offers shifts, Finance offers rates); `onDone` is told once something was brought in.
 */
export function ImportFlow({ item, only, onDone }: { item: IntegrationItem; only?: ImportEntity[]; onDone?: (entity: ImportEntity, added: number) => void }) {
  const queryClient = useQueryClient();
  const isFile = item.connect.kind === "file";
  const offered = useMemo(() => item.imports.filter((option) => !only || only.includes(option.entity)), [item.imports, only]);
  const [entity, setEntity] = useState<ImportEntity>((offered[0] ?? item.imports[0]!).entity);
  const people = !words[entity].columns;
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [mapping, setMapping] = useState<Record<string, string | null> | undefined>();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<"all" | ImportRowState>("all");
  const [find, setFind] = useState("");
  const [fileError, setFileError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [matching, setMatching] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  const preview = useMutation({
    mutationFn: (source: ImportSource) => integrationsApi.preview(item.id, source),
    onSuccess: (data) => {
      setSelected(new Set(data.rows.filter((row) => row.state === "new").map((row) => row.externalId)));
      setFilter("all");
      // Open the column matching when something we cannot do without was not found, since nothing can come across until it is.
      const found = data.file?.mapping;
      const unmatched = Boolean(found) && data.file!.fields.some((field) => field.required && !found![field.name]) && !found!.fullName;
      if (found && (unmatched || (data.rows.length > 0 && data.rows.every((row) => row.state === "incomplete")))) setMatching(true);
    },
  });
  const template = useMutation({ mutationFn: () => integrationsApi.template(item.id, entity), onSuccess: (sheet) => saveFile(sheet.filename, sheet.csv) });
  // Sage suggests which column is which. It only fills in the matching below: the preview is read again and nothing is saved.
  const arrange = useMutation({
    mutationFn: () => integrationsApi.arrange(item.id, entity, file!),
    onSuccess: (result) => { setMapping(result.mapping); setMatching(true); preview.mutate(source({ mapping: result.mapping })); },
  });
  const source = (overrides: Partial<ImportSource> = {}): ImportSource => ({ entity, ...(file ? { file } : {}), ...(mapping ? { mapping } : {}), ...overrides });
  const run = useMutation({
    mutationFn: () => integrationsApi.run(item.id, source(), [...selected]),
    onSuccess: (result) => { for (const key of ["integrations", "dashboard", "notifications", "analytics", ...words[entity].refresh]) void queryClient.invalidateQueries({ queryKey: [key] }); onDone?.(entity, result.added); },
  });
  const startAgain = () => { preview.reset(); run.reset(); arrange.reset(); setFile(null); setMapping(undefined); setSelected(new Set()); setFileError(""); setMatching(false); setFind(""); };
  const choose = (next: ImportEntity) => { if (next === entity) return; setEntity(next); setMapping(undefined); run.reset(); arrange.reset(); template.reset(); if (file) preview.mutate({ entity: next, file }); else preview.reset(); };
  // The guidance beside the template download: which columns we read and which are required.
  const [guide, setGuide] = useState<{ entity: ImportEntity; note: string; columns: { heading: string; required: boolean; hint?: string }[] } | null>(null);
  useEffect(() => {
    if (!isFile) return;
    let current = true;
    integrationsApi.template(item.id, entity).then((sheet) => { if (current) setGuide({ entity, note: sheet.note, columns: sheet.columns }); }).catch(() => undefined);
    return () => { current = false; };
  }, [isFile, item.id, entity]);

  const read = async (chosen?: File) => {
    if (!chosen) return;
    setFileError("");
    if (/\.(xlsx?|numbers|ods)$/i.test(chosen.name)) return setFileError("That is a spreadsheet workbook. Open it and use File → Save as (or Export) → CSV, then upload the CSV file.");
    const text = await chosen.text();
    if (text.length > MAX_FILE_CHARACTERS) return setFileError("That file is too large (over about 2 MB). Split it into smaller files.");
    if (!text.trim()) return setFileError("That file is empty.");
    const next = { name: chosen.name, text };
    setFile(next); setMapping(undefined); run.reset();
    preview.mutate({ entity, file: next });
  };
  const drop = (event: DragEvent) => { event.preventDefault(); setDragging(false); void read(event.dataTransfer.files[0]); };
  const rematch = (field: string, column: string) => {
    const next = { ...(mapping ?? preview.data?.file?.mapping ?? {}), [field]: column || null };
    setMapping(next); preview.mutate(source({ mapping: next }));
  };

  const data: ImportPreview | undefined = preview.data;
  const rows = useMemo(() => {
    const term = find.trim().toLowerCase();
    return (data?.rows ?? []).filter((row) => (filter === "all" || row.state === filter) && (!term || `${nameOf(row)} ${row.email ?? ""} ${row.ndisNumber ?? ""} ${(row.cells ?? []).join(" ")}`.toLowerCase().includes(term)));
  }, [data, filter, find]);
  const { pageItems, pagination } = usePagination(rows, 10);
  const canPick = rows.filter(selectable);
  const allPicked = canPick.length > 0 && canPick.every((row) => selected.has(row.externalId));
  const toggle = (id: string) => setSelected((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const toggleAll = () => setSelected((current) => { const next = new Set(current); for (const row of canPick) if (allPicked) next.delete(row.externalId); else next.add(row.externalId); return next; });

  // Done: say what happened, in numbers.
  if (run.isSuccess) {
    const result = run.data;
    return (
      <section className="grid justify-items-center gap-3 rounded-2xl border border-[#cfe9dc] bg-[#f3fbf7] px-6 py-8 text-center" role="status">
        <svg viewBox="0 0 56 56" className="size-16" aria-hidden><circle cx="28" cy="28" r="24" fill="#e3f5ec" /><circle className="tick-circle" cx="28" cy="28" r="24" fill="none" stroke="#16815e" strokeWidth="2.5" strokeLinecap="round" transform="rotate(-90 28 28)" /><path className="tick-mark" d="M18 29l7 7 13-15" fill="none" stroke="#16815e" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <h3 className="m-0 text-[20px]! font-semibold!"><CountUp value={String(result.added)} /> {result.added === 1 ? words[entity].one : words[entity].many} brought in</h3>
        <p className="m-0 max-w-[44ch] text-[13.5px] leading-6 text-copy">
          {result.added ? words[entity].landed : "Nothing new was added."}
          {result.skipped > 0 && ` ${result.skipped} skipped because someone had already added them.`}
          {result.failed > 0 && ` ${result.failed} could not be saved; check them and try again.`}
          {entity === "workers" && result.added > 0 && " They do not have a sign-in yet: invite each person from Team & access when you are ready."}
        </p>
        <div className="mt-1 flex flex-wrap justify-center gap-2">
          <button className="secondary-button" onClick={startAgain}>Bring in more</button>
          <button className="primary-button" onClick={() => window.dispatchEvent(new CustomEvent("provider-navigate", { detail: words[entity].page }))}>{words[entity].open}<ArrowRight className="size-4" /></button>
        </div>
      </section>
    );
  }

  return (
    <section className="grid gap-4">
      <div>
        <h3 className="m-0 text-[15px]! font-semibold!">Bring your data in</h3>
        <p className="m-0 mt-1 text-[13px] leading-6 text-muted">Check what would come across first. Nothing is saved until you press the button at the end.</p>
      </div>

      {offered.length > 1 && (
        <div role="radiogroup" aria-label="What to bring in" className={`grid grid-cols-2 gap-2 ${offered.length > 2 ? "sm:grid-cols-3" : ""}`}>
          {offered.map((option) => (
            <button key={option.entity} type="button" role="radio" aria-checked={entity === option.entity} disabled={run.isPending} onClick={() => choose(option.entity)}
              className={`rounded-xl border px-4 py-3 text-left transition-colors ${entity === option.entity ? "border-brand-600 bg-[#f4f6f5]" : "border-line bg-white hover:border-[#c3ccc7]"}`}>
              <strong className="block text-[13.5px] font-semibold text-ink">{words[option.entity].title}</strong>
              <small className="mt-0.5 block text-[12px] text-muted">from {option.from.toLowerCase()}</small>
            </button>
          ))}
        </div>
      )}

      {isFile && !file && (
        <div onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={drop}
          className={`grid justify-items-center gap-2 rounded-2xl border-2 border-dashed px-6 py-9 text-center transition-colors ${dragging ? "border-brand-500 bg-[#f4f6f5]" : "border-[#cfd6d2] bg-[#fbfcfb]"}`}>
          <span className="grid size-12 place-items-center rounded-full bg-white text-ink shadow-sm"><Upload className="size-5" /></span>
          <strong className="text-[14px] font-semibold text-ink">Drop your {words[entity].one} list here</strong>
          <p className="m-0 max-w-[46ch] text-[12.5px] leading-5 text-muted">A CSV file with a heading row. Most systems have an Export button on their {words[entity].list}. The file is read once and not kept.</p>
          <button type="button" className="secondary-button mt-1" onClick={() => picker.current?.click()}>Choose a file</button>
          <input ref={picker} type="file" accept=".csv,text/csv" className="sr-only" aria-label="Choose a CSV file" onChange={(event) => { void read(event.target.files?.[0]); event.target.value = ""; }} />
        </div>
      )}
      {isFile && !file && (
        <div className="grid gap-3 rounded-xl border border-line bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0"><strong className="block text-[13.5px] font-semibold text-ink">Starting from scratch? Use our format</strong><p className="m-0 mt-0.5 max-w-[52ch] text-[12.5px] leading-5 text-muted">Download the template, fill it in, and it comes in with nothing to match. Any other layout works too: we match the columns for you.</p></div>
            <button type="button" className="secondary-button shrink-0" disabled={template.isPending} onClick={() => template.mutate()}><Download className="size-4" />{template.isPending ? "Preparing…" : "Download our template"}</button>
          </div>
          {guide?.entity === entity ? (
            <>
              <ul className="stagger m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="Columns in our template">
                {guide.columns.map((column) => <li key={column.heading} title={column.hint} className="rounded-md border border-line bg-[#fbfcfb] px-2 py-1 text-[12px] text-copy">{column.heading}{column.required && <span className="ml-1 font-semibold text-ink">required</span>}</li>)}
              </ul>
              <p className="m-0 text-[12px] leading-5 text-muted">{guide.note}</p>
            </>
          ) : <span aria-hidden className="shimmer block h-7 rounded-md" />}
          {template.isError && <p role="alert" className="m-0 text-[12.5px] font-medium text-[#a83c52]">{problem(template.error, "The template could not be downloaded. Try again.")}</p>}
        </div>
      )}
      {fileError && <p role="alert" className="m-0 flex gap-2 rounded-lg border border-[#f0c7cf] bg-[#fdf3f5] p-3 text-[12.5px] leading-5 text-[#a83c52]"><TriangleAlert className="mt-0.5 size-4 shrink-0" />{fileError}</p>}

      {isFile && file && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-[#fbfcfb] px-4 py-3">
          <span className="flex min-w-0 items-center gap-2.5 text-[13px] text-ink"><FileSpreadsheet className="size-4 shrink-0 text-[#2f8f5b]" /><span className="truncate font-medium">{file.name}</span></span>
          <button type="button" className="border-0 bg-transparent p-0 text-[12.5px] font-semibold text-ink" onClick={startAgain} disabled={run.isPending}>Use a different file</button>
        </div>
      )}

      {!isFile && !data && !preview.isPending && (
        <button type="button" className="primary-button justify-self-start" onClick={() => preview.mutate(source())}><Search className="size-4" />See what’s in {item.name}</button>
      )}

      {preview.isPending && (
        <div role="status" aria-label="Reading" className="grid gap-2.5 rounded-xl border border-line p-4">
          <p className="m-0 text-[13px] font-medium text-ink">Reading {isFile ? file?.name : item.name}…</p>
          <div className="import-bar"><span /></div>
          {Array.from({ length: 4 }, (_, index) => <span key={index} aria-hidden className="shimmer block h-9 rounded-lg" />)}
        </div>
      )}
      {preview.isError && (
        <p role="alert" className="m-0 flex gap-2 rounded-lg border border-[#f0c7cf] bg-[#fdf3f5] p-3 text-[12.5px] leading-5 text-[#a83c52]"><TriangleAlert className="mt-0.5 size-4 shrink-0" /><span>{problem(preview.error, "That could not be read. Try again.")} {!isFile && <button type="button" className="border-0 bg-transparent p-0 font-semibold underline" onClick={() => preview.mutate(source())}>Try again</button>}</span></p>
      )}

      {data && !preview.isPending && (
        <>
          {data.file && (
            <div className="rounded-xl border border-line">
              <button type="button" aria-expanded={matching} onClick={() => setMatching((open) => !open)} className="flex w-full items-center justify-between gap-3 border-0 bg-transparent px-4 py-3 text-left">
                <span><strong className="block text-[13px] font-semibold text-ink">Column matching</strong><small className="text-[12px] text-muted">{Object.values(data.file.mapping).filter(Boolean).length} of your {data.file.columns.length} columns {Object.values(data.file.mapping).filter(Boolean).length === 1 ? "is" : "are"} being used</small></span>
                <span className="text-[12.5px] font-semibold text-ink">{matching ? "Hide" : "Change"}</span>
              </button>
              {matching && item.arrange && file && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-[#f4f6f5] px-4 py-3">
                  <p className="m-0 max-w-[52ch] text-[12.5px] leading-5 text-copy"><strong className="font-semibold text-ink">Not sure which column is which?</strong> Sage can arrange them for you. Sage sees your column headings only, never the rows. You still check everything below before anything is saved.</p>
                  <button type="button" className="primary-button shrink-0" disabled={arrange.isPending || run.isPending} onClick={() => arrange.mutate()}><Sparkles className={`size-4 ${arrange.isPending ? "animate-pulse" : ""}`} />{arrange.isPending ? "Arranging…" : "Arrange with Sage"}</button>
                  {arrange.isSuccess && <p role="status" className="m-0 w-full text-[12.5px] font-medium text-[#16815e]">{arrange.data.suggested ? `Sage matched ${arrange.data.suggested} ${arrange.data.suggested === 1 ? "column" : "columns"}. Check them below, then look at the list.` : "Sage could not improve on the matching below."}</p>}
                  {arrange.isError && <p role="alert" className="m-0 w-full text-[12.5px] font-medium text-[#a83c52]">{problem(arrange.error, "Sage could not arrange the columns just now. Match them yourself below.")}</p>}
                </div>
              )}
              {matching && (
                <div className="grid gap-3 border-t border-line p-4 sm:grid-cols-2">
                  {data.file.fields.map((field) => (
                    <label key={field.name} className="grid gap-1.5 text-[12px] font-semibold text-ink"><span>{field.label}{field.required && <span className="ml-1.5 font-semibold text-ink">required</span>}</span>
                      <Select size="sm" ariaLabel={field.label} value={data.file!.mapping[field.name] ?? ""} onChange={(column) => rematch(field.name, column)} options={[{ value: "", label: "Not in this file" }, ...data.file!.columns.map((column) => ({ value: column, label: column }))]} />
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-1 gap-y-2" role="tablist" aria-label="Show">
            {filters.filter((key) => key === "all" || data.counts[key] > 0).map((key) => (
              <button key={key} type="button" role="tab" aria-selected={filter === key} onClick={() => setFilter(key)}
                className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${filter === key ? "border-ink bg-ink text-[#fff]" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>
                {key === "all" ? words[entity].everything : states[key].label} <span className={filter === key ? "opacity-70" : "text-muted"}>{key === "all" ? data.rows.length : data.counts[key]}</span>
              </button>
            ))}
            {data.rows.length > 10 && (
              <label className="ml-auto flex h-8 min-w-0 items-center gap-2 rounded-lg border border-[#d5dcd8] bg-white px-2.5 max-sm:w-full">
                <Search className="size-3.5 text-[#9a9d94]" /><input className="min-w-0 flex-1 border-0 bg-transparent text-[12.5px] outline-0" value={find} onChange={(event) => setFind(event.target.value)} placeholder={people ? "Find a name…" : "Find…"} aria-label={people ? "Find a name" : "Find in this list"} />
              </label>
            )}
          </div>

          <div className="overflow-hidden rounded-xl border border-line">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-left text-[13px]">
                <thead><tr className="border-b border-line bg-[#fbfcfb] text-[11.5px] uppercase tracking-[.04em] text-muted">
                  <th className="w-10 px-3 py-2.5"><input type="checkbox" className="size-4" aria-label={people ? "Choose everyone shown" : "Choose everything shown"} checked={allPicked} disabled={!canPick.length || run.isPending} onChange={toggleAll} /></th>
                  {(words[entity].columns ?? ["Name", entity === "participants" ? "NDIS number · Born" : "Job title", "Contact"]).map((heading) => <th key={heading} className="px-2 py-2.5 font-semibold">{heading}</th>)}
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                </tr></thead>
                <tbody className="stagger">
                  {pageItems.map((row) => (
                    <tr key={row.externalId} className={`border-b border-[#eef2f0] last:border-0 ${selectable(row) ? "" : "bg-[#fcfdfc]"}`}>
                      <td className="px-3 py-2.5 align-top"><input type="checkbox" className="size-4" aria-label={`Bring in ${nameOf(row)}`} checked={selected.has(row.externalId)} disabled={!selectable(row) || run.isPending} onChange={() => toggle(row.externalId)} /></td>
                      <td className="px-2 py-2.5 align-top"><span className={`font-medium ${selectable(row) ? "text-ink" : "text-muted"}`}>{nameOf(row) || "No name"}</span>{row.note && <small className="mt-0.5 block text-[11.5px] leading-4 text-[#a8690c]">{row.note}</small>}</td>
                      {people ? (
                        <>
                          <td className="whitespace-nowrap px-2 py-2.5 align-top text-copy">{entity === "participants" ? [row.ndisNumber, row.dateOfBirth && birthday.format(new Date(row.dateOfBirth))].filter(Boolean).join(" · ") || "—" : row.jobTitle ?? "—"}</td>
                          <td className="px-2 py-2.5 align-top text-copy"><span className="block max-w-[200px] truncate">{row.email ?? row.phone ?? "—"}</span></td>
                        </>
                      ) : (row.cells ?? []).slice(0, 3).map((cell, index) => <td key={index} className="px-2 py-2.5 align-top text-copy"><span className="block max-w-[190px] truncate" title={cell}>{cell || "—"}</span></td>)}
                      <td className="px-3 py-2.5 align-top"><span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[12.5px] font-semibold ${states[row.state].colour}`}><i aria-hidden className="size-1.5 rounded-full bg-current" />{states[row.state].label}</span>{row.reason && <small className="mt-0.5 block text-[11.5px] leading-4 text-muted">{row.reason}</small>}</td>
                    </tr>
                  ))}
                  {!rows.length && <tr><td colSpan={6} className="px-4 py-8 text-center text-[13px] text-muted">{data.rows.length ? (people ? "Nobody matches that." : "Nothing matches that.") : `No ${words[entity].many} were found in ${isFile ? "this file" : item.name}.`}</td></tr>}
                </tbody>
              </table>
            </div>
            <Pagination {...pagination} label={words[entity].many} />
          </div>

          {data.counts.update > 0 && <p className="m-0 rounded-lg border border-[#cfe0f6] bg-[#f4f8fd] p-3 text-[12.5px] leading-5 text-[#22508f]">{data.counts.update} {data.counts.update === 1 ? "rate is" : "rates are"} already here with different values. {data.counts.update === 1 ? "It is" : "They are"} not ticked: tick only the ones you want changed.</p>}
          {run.isError && <p role="alert" className="m-0 flex gap-2 rounded-lg border border-[#f0c7cf] bg-[#fdf3f5] p-3 text-[12.5px] leading-5 text-[#a83c52]"><TriangleAlert className="mt-0.5 size-4 shrink-0" />{problem(run.error, "They could not be brought in. Nothing was changed; try again.")}</p>}
          {run.isPending && <div role="status" className="grid gap-2"><p className="m-0 text-[13px] font-medium text-ink">Bringing in {count(selected.size, entity)}…</p><div className="import-bar"><span /></div></div>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="m-0 text-[12.5px] text-muted" aria-live="polite">{selected.size ? `${count(selected.size, entity)} chosen` : people ? "Nobody chosen yet" : "Nothing chosen yet"}</p>
            <div className="flex flex-wrap gap-2">
              {!isFile && <button type="button" className="secondary-button" disabled={run.isPending} onClick={() => preview.mutate(source())}><RefreshCw className="size-4" />Check again</button>}
              <button type="button" className="primary-button" disabled={!selected.size || run.isPending} onClick={() => run.mutate()}>Bring in {count(selected.size, entity)}<ArrowRight className="size-4" /></button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
