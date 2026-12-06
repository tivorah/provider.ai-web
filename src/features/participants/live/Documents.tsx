import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert, CircleCheck, Download, File as FileIcon, FileImage, FileSpreadsheet, FileText, FolderOpen, LoaderCircle, Trash2, UploadCloud, X, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import { Select } from "../../../components/Select";
import { ApiError, liveApi } from "../../../liveApi";
import type { DocumentCategory, ParticipantDocument, ParticipantRecord } from "../../../types";
import { ConfirmModal } from "./forms";
import { Card, documentCategories, documentCategoryLabel, EmptyState, formatBytes, formatDate, notify, problemFrom, Unavailable, useRecordMutation } from "./shared";

/** Mirrors the API's rules so most mistakes are caught before any bytes are sent. The API still checks every file itself. */
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
const allowedExtensions = ["pdf", "png", "jpg", "jpeg", "webp", "txt", "csv", "doc", "docx", "xls", "xlsx"];
const acceptAttribute = allowedExtensions.map((extension) => `.${extension}`).join(",");
const extensionOf = (name: string) => /\.([A-Za-z0-9]{1,5})$/.exec(name)?.[1]?.toLowerCase() ?? "";

function precheck(file: File): string | undefined {
  if (!allowedExtensions.includes(extensionOf(file.name))) return "This file type is not accepted. Use PDF, Word, Excel, CSV, text or an image (PNG, JPG, WEBP).";
  if (file.size === 0) return "This file is empty.";
  if (file.size > MAX_DOCUMENT_BYTES) return `This file is ${formatBytes(file.size)}. Files can be up to 10 MB.`;
  return undefined;
}

function fileIcon(document: Pick<ParticipantDocument, "contentType">): { icon: LucideIcon; tone: string } {
  if (document.contentType.startsWith("image/")) return { icon: FileImage, tone: "bg-[#f1eafa] text-[#7a4bb5]" };
  if (document.contentType === "application/pdf") return { icon: FileText, tone: "bg-[#fbe6ea] text-[#c44d63]" };
  if (/sheet|excel|csv/.test(document.contentType)) return { icon: FileSpreadsheet, tone: "bg-[#e3f5ec] text-[#16815e]" };
  if (/word/.test(document.contentType)) return { icon: FileText, tone: "bg-[#e3f0fb] text-[#1a6fb0]" };
  return { icon: FileIcon, tone: "bg-[#f4f7f5] text-muted" };
}

interface UploadItem { key: string; name: string; size: number; category: DocumentCategory; progress: number; state: "uploading" | "done" | "failed"; error?: string }

/** Uploads run one at a time (the API rate-limits uploads) and report progress per file. */
function useUploads(participantId: string) {
  const queryClient = useQueryClient();
  const [items, setItems] = useState<UploadItem[]>([]);
  const chain = useRef(Promise.resolve());
  const patch = (key: string, change: Partial<UploadItem>) => setItems((current) => current.map((item) => (item.key === key ? { ...item, ...change } : item)));

  const add = useCallback((files: File[], category: DocumentCategory) => {
    const queued = files.slice(0, 20).map((file) => ({ file, item: { key: `${Date.now()}-${Math.random().toString(36).slice(2)}`, name: file.name, size: file.size, category, progress: 0, state: "uploading" as const, error: precheck(file) } }));
    setItems((current) => [...queued.map(({ item }) => (item.error ? { ...item, state: "failed" as const } : item)), ...current].slice(0, 30));
    for (const { file, item } of queued) {
      if (item.error) continue;
      chain.current = chain.current.then(async () => {
        try {
          const saved = await liveApi.uploadParticipantDocument(participantId, file, category, (share) => patch(item.key, { progress: share }));
          patch(item.key, { state: "done", progress: 1 });
          queryClient.invalidateQueries({ queryKey: ["participant-record", participantId] });
          notify(`${saved.name} uploaded.`);
        } catch (error) {
          const message = error instanceof ApiError && error.status === 413 ? "This file is larger than 10 MB." : error instanceof ApiError && error.status === 415 ? error.message : problemFrom(error, "The upload failed. Please try again.").message;
          patch(item.key, { state: "failed", error: message });
        }
      });
    }
    if (files.length > 20) notify("Only the first 20 files were added. Upload the rest in another batch.");
  }, [participantId, queryClient]);

  return { items, add, dismiss: (key: string) => setItems((current) => current.filter((item) => item.key !== key)), clearFinished: () => setItems((current) => current.filter((item) => item.state === "uploading")) };
}

export function DocumentsTab({ record, canManage, pickerRequest }: { record: ParticipantRecord; canManage: boolean; pickerRequest: number }) {
  const participantId = record.participant.id;
  const uploads = useUploads(participantId);
  const [category, setCategory] = useState<DocumentCategory>("other");
  const [dragging, setDragging] = useState(false);
  const [filter, setFilter] = useState<DocumentCategory | "all">("all");
  const [removing, setRemoving] = useState<ParticipantDocument>();
  const [removeError, setRemoveError] = useState<string>();
  const [downloading, setDownloading] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const remove = useRecordMutation(participantId, (document: ParticipantDocument) => liveApi.deleteParticipantDocument(participantId, document.id), (_result, document) => `${document.name} deleted.`);

  // The header's "Upload document" button lands here and opens the file picker.
  const handled = useRef(pickerRequest);
  useEffect(() => { if (pickerRequest !== handled.current) { handled.current = pickerRequest; input.current?.click(); } }, [pickerRequest]);

  if (!record.available.documents) return <Unavailable icon={FolderOpen} title="Documents are not switched on yet" body="This workspace’s database needs its latest update before files can be stored. Ask your administrator to apply it." />;

  const onDrop = (event: DragEvent<HTMLDivElement>) => { event.preventDefault(); setDragging(false); if (event.dataTransfer.files.length) uploads.add([...event.dataTransfer.files], category); };
  async function download(document: ParticipantDocument) {
    setDownloading(document.id);
    try {
      const blob = await liveApi.downloadParticipantDocument(participantId, document.id);
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement("a");
      link.href = url; link.download = document.name; link.rel = "noopener";
      window.document.body.appendChild(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (error) {
      notify(problemFrom(error, `We couldn’t download ${document.name}. Please try again.`).message);
    } finally { setDownloading(undefined); }
  }

  const used = documentCategories.filter((item) => record.documents.some((document) => document.category === item.value));
  const visible = filter === "all" ? record.documents : record.documents.filter((document) => document.category === filter);
  const finished = uploads.items.some((item) => item.state !== "uploading");

  return (
    <div className="grid gap-5">
      {canManage && (
        <Card>
          <div className="grid gap-4 p-5 lg:grid-cols-[minmax(0,1fr)_240px] lg:items-stretch">
            <div onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop}
              className={`grid place-items-center gap-1.5 rounded-xl border-2 border-dashed px-6 py-7 text-center transition-colors ${dragging ? "border-brand-500 bg-[#f4f6f5]" : "border-[#d5dcd8] bg-[#fbfcfb]"}`}>
              <span className="grid size-11 place-items-center rounded-full bg-white text-ink ring-1 ring-line"><UploadCloud className="size-5" /></span>
              <strong className="text-sm font-semibold text-ink">{dragging ? "Drop to upload" : "Drag files here"}</strong>
              <p className="m-0 text-[12.5px] text-muted">PDF, Word, Excel, CSV, text or images · up to 10 MB each</p>
              <button type="button" className="secondary-button mt-1.5" onClick={() => input.current?.click()}><UploadCloud size={15} />Choose files</button>
              <input ref={input} type="file" multiple accept={acceptAttribute} className="sr-only" aria-label="Choose files to upload" onChange={(event) => { if (event.target.files?.length) uploads.add([...event.target.files], category); event.target.value = ""; }} />
            </div>
            <div className="grid content-start gap-1.5 text-[12.5px] font-semibold text-ink">
              <span>File new uploads as</span>
              <Select ariaLabel="Document category" value={category} onChange={(next) => setCategory(next as DocumentCategory)} options={documentCategories} />
              <span className="mt-1 text-[12px] font-normal leading-5 text-muted">Files are stored privately with this record. Every upload, download and deletion is logged.</span>
            </div>
          </div>
          {uploads.items.length > 0 && (
            <div className="border-t border-line px-5 py-3">
              <div className="mb-2 flex items-center justify-between"><span className="text-[12px] font-semibold uppercase tracking-[.04em] text-muted">Uploads</span>{finished && <button type="button" className="border-0 bg-transparent text-[12.5px] font-medium text-ink hover:underline" onClick={uploads.clearFinished}>Clear finished</button>}</div>
              <ul className="m-0 grid list-none gap-2 p-0" aria-live="polite">
                {uploads.items.map((item) => (
                  <li key={item.key} className="flex items-center gap-3 rounded-xl border border-line px-3.5 py-2.5">
                    {item.state === "done" ? <CircleCheck className="size-4 shrink-0 text-[#16815e]" /> : item.state === "failed" ? <CircleAlert className="size-4 shrink-0 text-[#c44d63]" /> : <LoaderCircle className="size-4 shrink-0 animate-spin text-brand-600" />}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-3"><strong className="truncate text-[13px] font-medium text-ink">{item.name}</strong><span className="shrink-0 text-[12px] tabular-nums text-muted">{item.state === "uploading" ? `${Math.round(item.progress * 100)}%` : formatBytes(item.size)}</span></span>
                      {item.state === "failed"
                        ? <span role="alert" className="block text-[12px] text-[#c44d63]">{item.error}</span>
                        : <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-[#ebf0ed]" role="progressbar" aria-label={`Uploading ${item.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(item.progress * 100)}><i className={`block h-full rounded-full transition-[width] duration-200 ${item.state === "done" ? "bg-[#16815e]" : "bg-brand-500"}`} style={{ width: `${Math.max(4, item.progress * 100)}%` }} /></span>}
                    </span>
                    {item.state !== "uploading" && <button type="button" className="icon-button size-7!" aria-label={`Dismiss ${item.name}`} onClick={() => uploads.dismiss(item.key)}><X className="size-3.5" /></button>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      )}

      <Card title="Documents" count={record.documents.length} action={used.length > 1 ? <Select size="sm" className="w-[190px]" ariaLabel="Filter documents" value={filter} onChange={(next) => setFilter(next as typeof filter)} options={[{ value: "all", label: "All categories" }, ...used]} /> : undefined}>
        {record.documents.length === 0 ? (
          <EmptyState icon={FolderOpen} title="No documents yet" body={canManage ? "Upload the NDIS plan, signed service agreement, assessments and consent forms so they stay with the record." : "Nothing has been uploaded for this participant."} />
        ) : visible.length === 0 ? (
          <EmptyState icon={FolderOpen} title="Nothing in this category" compact action={<button className="secondary-button" onClick={() => setFilter("all")}>Show all documents</button>} />
        ) : (
          <ul className="m-0 list-none p-0">
            {visible.map((document) => {
              const { icon: Icon, tone } = fileIcon(document);
              return (
                <li key={document.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#ecf0ed] px-5 py-3 first:border-t-0">
                  <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tone}`}><Icon className="size-[18px]" /></span>
                  <span className="min-w-0 flex-1 basis-[220px]">
                    <strong className="block truncate text-[13.5px] font-semibold text-ink" title={document.name}>{document.name}</strong>
                    <span className="block truncate text-[12px] text-muted">{formatBytes(document.sizeBytes)} · {extensionOf(document.name).toUpperCase() || "File"} · Uploaded {formatDate(document.createdAt)}{document.uploadedByName ? ` by ${document.uploadedByName}` : ""}</span>
                  </span>
                  <span className="rounded-full bg-[#f1f5f3] px-2.5 py-1 text-[11.5px] font-semibold text-copy">{documentCategoryLabel(document.category)}</span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <button type="button" className="secondary-button" onClick={() => download(document)} disabled={downloading === document.id} aria-label={`Download ${document.name}`}>{downloading === document.id ? <LoaderCircle size={15} className="animate-spin" /> : <Download size={15} />}Download</button>
                    {canManage && <button type="button" className="icon-button" aria-label={`Delete ${document.name}`} onClick={() => { setRemoveError(undefined); setRemoving(document); }}><Trash2 className="size-4" /></button>}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {removing && <ConfirmModal title="Delete this document?" body={`“${removing.name}” is removed from this record and moved to Trash. You can put it back from Trash for 30 days; after that it is deleted for good.`} confirmLabel="Delete document" busy={remove.isPending} error={removeError} onClose={() => setRemoving(undefined)}
        onConfirm={() => remove.mutate(removing, { onSuccess: () => setRemoving(undefined), onError: (error) => setRemoveError(problemFrom(error, "We couldn’t delete this document.").message) })} />}
    </div>
  );
}
