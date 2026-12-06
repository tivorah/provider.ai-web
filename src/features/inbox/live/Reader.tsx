import { useMutation, useQuery } from "@tanstack/react-query";
import { Archive, ArrowLeft, Download, Forward, ImageOff, Inbox, MailOpen, Paperclip, Reply, ReplyAll, Star, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Skeleton } from "../../../components/Skeleton";
import { ApiError, mailApi, type MailAttachment, type Mailbox, type MailFolder, type MailMessage } from "../../../liveApi";
import { emailPage, fileSize, full, hasRemotePictures, initials, longDate, notify, useDarkTheme, who, type Row } from "./mail";

const tool = "inline-flex min-h-9 items-center gap-1.5 rounded-lg border-0 bg-transparent px-2.5 text-[13px] font-medium text-copy transition-colors hover:bg-canvas hover:text-ink disabled:opacity-50 max-sm:min-h-11 [&_svg]:size-4";

/** The email itself. HTML is drawn inside a locked frame: it cannot run scripts, read the app, or load anything from the internet unless the person asks for pictures. */
function Body({ message }: { message: MailMessage }) {
  const dark = useDarkTheme();
  const [pictures, setPictures] = useState(false);
  useEffect(() => setPictures(false), [message.id]);
  const page = useMemo(() => (message.html ? emailPage(message.html, { pictures, dark }) : ""), [message.html, pictures, dark]);
  if (!message.html) return <div className="min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap px-5 py-4 text-[14.5px] leading-6 text-ink [overflow-wrap:anywhere]">{message.text?.trim() || <span className="text-muted">This email has no text.</span>}</div>;
  return <>
    {!pictures && hasRemotePictures(message.html) && <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-canvas px-5 py-2.5 text-[12.5px] text-copy"><ImageOff className="size-4 shrink-0 text-muted" /><span>Pictures are hidden, so the sender is not told you opened this.</span><button type="button" onClick={() => setPictures(true)} className="border-0 bg-transparent p-0 font-semibold text-ink underline">Show pictures</button></p>}
    <iframe key={`${message.id}-${pictures}-${dark}`} title="Email content" sandbox="allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" srcDoc={page} className="min-h-[320px] w-full flex-1 border-0 bg-white" />
  </>;
}

function Attachments({ mailboxId, message }: { mailboxId: string; message: MailMessage }) {
  const download = useMutation({ mutationFn: (file: MailAttachment) => mailApi.download(mailboxId, message.id, file), onError: (cause) => notify(cause instanceof ApiError ? cause.message : "That file could not be downloaded.") });
  if (!message.attachments.length) return null;
  return <ul className="m-0 flex list-none flex-wrap gap-2 border-b border-line px-5 py-3">{message.attachments.map((file) => (
    <li key={file.id}><button type="button" disabled={download.isPending && download.variables?.id === file.id} onClick={() => download.mutate(file)} title={`Download ${file.name}`} className="group inline-flex max-w-[260px] items-center gap-2 rounded-lg border border-line bg-white px-2.5 py-1.5 text-left text-[12.5px] text-copy transition-colors hover:border-[#cfd6d2] hover:bg-[#f4f6f5] max-sm:min-h-11"><Paperclip className="size-3.5 shrink-0 text-muted" /><span className="min-w-0 truncate font-medium text-ink">{file.name}</span><span className="shrink-0 text-muted">{fileSize(file.size)}</span><Download className="size-3.5 shrink-0 text-ink" /></button></li>
  ))}</ul>;
}

export interface ReaderActions { change: (row: Row, change: { read?: boolean; starred?: boolean; folder?: "inbox" | "archive" | "trash" }) => void; compose: (message: MailMessage, mode: "reply" | "replyAll" | "forward") => void; back: () => void }

/** The reading pane: one email, with everything that can be done to it. */
export function Reader({ row, mailbox, folder, actions }: { row: Row; mailbox: Mailbox; folder: MailFolder; actions: ReaderActions }) {
  const message = useQuery({ queryKey: ["mail", "message", row.mailboxId, row.id], queryFn: () => mailApi.read(row.mailboxId, row.id), staleTime: 5 * 60_000, retry: false });
  const shown = message.data;
  const elsewhere = folder === "trash" || folder === "archive";
  return (
    <article className="step-in flex min-h-0 min-w-0 flex-1 flex-col" aria-label="Email">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-line px-2 py-1.5">
        <button type="button" className={`${tool} lg:hidden`} onClick={actions.back}><ArrowLeft />Back</button>
        <button type="button" className={tool} disabled={!shown} onClick={() => shown && actions.compose(shown, "reply")}><Reply />Reply</button>
        <button type="button" className={tool} disabled={!shown} onClick={() => shown && actions.compose(shown, "replyAll")}><ReplyAll /><span className="max-sm:sr-only">Reply all</span></button>
        <button type="button" className={tool} disabled={!shown} onClick={() => shown && actions.compose(shown, "forward")}><Forward /><span className="max-sm:sr-only">Forward</span></button>
        <span className="mx-1 h-5 w-px bg-line max-sm:hidden" />
        {elsewhere ? <button type="button" className={tool} title="Move to inbox" onClick={() => actions.change(row, { folder: "inbox" })}><Inbox /><span className="max-2xl:sr-only">Move to inbox</span></button>
          : mailbox.folders.includes("archive") && folder !== "sent" && folder !== "drafts" && <button type="button" className={tool} title="Archive" onClick={() => actions.change(row, { folder: "archive" })}><Archive /><span className="max-2xl:sr-only">Archive</span></button>}
        {folder !== "trash" && <button type="button" className={tool} title="Delete (moves to the bin)" onClick={() => actions.change(row, { folder: "trash" })}><Trash2 /><span className="max-2xl:sr-only">Delete</span></button>}
        <button type="button" className={`${tool} ml-auto`} aria-pressed={row.starred} title={row.starred ? "Remove star" : "Add star"} onClick={() => actions.change(row, { starred: !row.starred })}><Star className={row.starred ? "fill-[#e8a317] text-[#e8a317]" : ""} /><span className="sr-only">{row.starred ? "Remove star" : "Add star"}</span></button>
        <button type="button" className={tool} title="Mark as unread" onClick={() => { actions.change(row, { read: false }); actions.back(); }}><MailOpen /><span className="sr-only">Mark as unread</span></button>
      </div>
      <header className="border-b border-line px-5 py-4">
        <h2 className="m-0 text-[19px]! font-semibold! leading-snug! tracking-[-.01em] [overflow-wrap:anywhere]">{row.subject || "(no subject)"}</h2>
        <div className="mt-3 flex items-start gap-3">
          <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-pine-900 text-[13px] font-semibold text-[#fff]">{initials(row.from)}</span>
          <div className="min-w-0 flex-1 text-[13px] leading-5">
            <p className="m-0 flex flex-wrap items-baseline justify-between gap-x-3"><strong className="font-semibold text-ink [overflow-wrap:anywhere]">{who(row.from)}{row.from.name && <span className="ml-1.5 font-normal text-muted">{row.from.address}</span>}</strong><time className="shrink-0 text-[12.5px] text-muted" dateTime={row.date}>{longDate(row.date)}</time></p>
            <p className="m-0 text-muted [overflow-wrap:anywhere]">To {(shown?.to ?? row.to).map(full).join(", ") || mailbox.address}{shown?.cc.length ? <> · Cc {shown.cc.map(full).join(", ")}</> : null}</p>
          </div>
        </div>
      </header>
      {message.isLoading ? <div className="grid gap-3 p-5" aria-busy><Skeleton className="h-4 w-2/3 rounded" /><Skeleton className="h-4 w-full rounded" /><Skeleton className="h-4 w-5/6 rounded" /><Skeleton className="h-40 w-full rounded-xl" /></div>
        : message.isError || !shown ? <div role="alert" className="m-5 rounded-xl border border-warning/30 bg-warning/5 p-4 text-[13.5px] leading-6 text-copy"><strong className="font-semibold text-ink">This email could not be opened.</strong> {message.error instanceof ApiError ? message.error.message : "Try again in a moment."} <button type="button" className="border-0 bg-transparent p-0 font-semibold text-ink underline" onClick={() => message.refetch()}>Try again</button></div>
        : <><Attachments mailboxId={row.mailboxId} message={shown} /><Body message={shown} /></>}
    </article>
  );
}
