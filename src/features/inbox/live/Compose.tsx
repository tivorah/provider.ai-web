import { useMutation } from "@tanstack/react-query";
import { Paperclip, Send, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AssistedTextarea } from "../../../components/AssistedTextarea";
import { Select } from "../../../components/Select";
import { ApiError, mailApi, type Mailbox, type MailOverview } from "../../../liveApi";
import { fileSize, notify, readAddresses, toBase64, type ComposeStart } from "./mail";

const row = "grid grid-cols-[52px_1fr] items-center gap-2 border-b border-line px-4 text-[12.5px] font-medium text-muted";
const input = "min-h-10 w-full border-0 bg-transparent px-0 text-[14px] text-ink outline-none placeholder:text-[#9aa1ab]";

/** The writing window: a new email, a reply or a forward. It floats over the inbox so the person can still read while they write. */
export function Compose({ start, mailboxes, limits, onClose, onSent }: { start: ComposeStart; mailboxes: Mailbox[]; limits: MailOverview["limits"]; onClose: () => void; onSent: () => void }) {
  const usable = mailboxes.filter((mailbox) => mailbox.status === "connected");
  const [from, setFrom] = useState(usable.some((mailbox) => mailbox.id === start.mailboxId) ? start.mailboxId : usable[0]?.id ?? "");
  const [to, setTo] = useState(start.to);
  const [cc, setCc] = useState(start.cc);
  const [bcc, setBcc] = useState("");
  const [more, setMore] = useState(Boolean(start.cc));
  const [subject, setSubject] = useState(start.subject);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [fault, setFault] = useState("");
  // A reply has to leave from the mailbox the original arrived in.
  const locked = Boolean(start.quote);
  const total = files.reduce((sum, file) => sum + file.size, 0);

  const send = useMutation({
    mutationFn: async () => {
      const recipients = { to: readAddresses(to), cc: readAddresses(cc), bcc: readAddresses(bcc) };
      const bad = [...recipients.to.bad, ...recipients.cc.bad, ...recipients.bcc.bad];
      if (bad.length) throw new Error(`“${bad[0]}” does not look like an email address.`);
      if (!recipients.to.good.length) throw new Error("Add at least one person to send to.");
      if (!text.trim() && !files.length && !start.quote) throw new Error("Write a message before sending.");
      const attachments = await Promise.all(files.map(async (file) => ({ name: file.name, type: file.type || "application/octet-stream", data: await toBase64(file) })));
      await mailApi.send(from, { to: recipients.to.good, cc: recipients.cc.good, bcc: recipients.bcc.good, subject: subject.trim(), text, attachments, ...(start.quote ? { quote: { id: start.quote.id, mode: start.quote.mode } } : {}) });
    },
    onMutate: () => setFault(""),
    onSuccess: () => { notify("Email sent."); onSent(); onClose(); },
    onError: (cause) => setFault(cause instanceof ApiError || cause instanceof Error ? cause.message : "The email could not be sent. Nothing was lost; try again."),
  });
  const submit = (event: FormEvent) => { event.preventDefault(); if (!send.isPending) send.mutate(); };
  const addFiles = (list: FileList | null) => {
    const next = [...files, ...Array.from(list ?? [])];
    if (next.length > limits.attachments) return setFault(`You can attach up to ${limits.attachments} files.`);
    if (next.reduce((sum, file) => sum + file.size, 0) > limits.attachmentBytes) return setFault(`Attachments can total up to ${fileSize(limits.attachmentBytes)}. For bigger files, share a link instead.`);
    setFault(""); setFiles(next);
  };
  const close = () => { if (send.isPending) return; if ((text.trim() || files.length) && !window.confirm("Discard this email? What you have written will be lost.")) return; onClose(); };

  return (
    <form onSubmit={submit} role="dialog" aria-label={start.quote ? "Write a reply" : "Write an email"} className="compose-window pop-in fixed bottom-0 right-6 z-[125] flex max-h-[min(720px,calc(100dvh-24px))] w-[min(620px,calc(100vw-32px))] flex-col overflow-hidden rounded-t-2xl border border-line bg-white shadow-[0_18px_60px_rgb(20_24_32/.28)] max-sm:inset-0 max-sm:right-0 max-sm:max-h-none max-sm:w-full max-sm:rounded-none">
      <header className="sage-dark flex items-center justify-between gap-3 px-4 py-3 text-[#fff]"><strong className="truncate text-[14px] font-semibold">{start.quote?.mode === "reply" ? "Reply" : start.quote?.mode === "forward" ? "Forward" : "New email"}</strong><button type="button" onClick={close} aria-label="Close without sending" className="grid size-8 place-items-center rounded-md border-0 bg-transparent text-[#fff]/80 transition-colors hover:bg-[#fff]/10 hover:text-[#fff] max-sm:size-11"><X className="size-4" /></button></header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {usable.length > 1 && <div className={row}>From<div className="py-1.5">{locked ? <span className="text-[14px] text-ink">{usable.find((mailbox) => mailbox.id === from)?.address}</span> : <Select ariaLabel="Send from" size="sm" value={from} onChange={setFrom} options={usable.map((mailbox) => ({ value: mailbox.id, label: mailbox.address }))} />}</div></div>}
        <label className={row}>To<span className="flex items-center gap-2"><input className={input} value={to} onChange={(event) => setTo(event.target.value)} placeholder="name@example.com, another@example.com" autoFocus={!start.to} autoComplete="off" spellCheck={false} aria-label="To" />{!more && <button type="button" onClick={() => setMore(true)} className="shrink-0 border-0 bg-transparent p-0 text-[12.5px] font-semibold text-ink hover:underline">Cc / Bcc</button>}</span></label>
        {more && <><label className={row}>Cc<input className={input} value={cc} onChange={(event) => setCc(event.target.value)} autoComplete="off" spellCheck={false} aria-label="Cc" /></label><label className={row}>Bcc<input className={input} value={bcc} onChange={(event) => setBcc(event.target.value)} autoComplete="off" spellCheck={false} aria-label="Bcc" /></label></>}
        <label className={row}>Subject<input className={input} value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={400} aria-label="Subject" /></label>
        <div className="grid gap-3 p-4">
          <AssistedTextarea kind="note" aria-label="Message" className="min-h-[190px] w-full resize-y rounded-lg border-0 bg-transparent px-2.5 py-2 text-[14.5px] leading-6 text-ink outline-none placeholder:text-[#9aa1ab]" value={text} maxLength={100_000} autoFocus={Boolean(start.to)} onChange={(event) => setText(event.target.value)} placeholder="Write your message…" />
          {start.quote && <p className="m-0 rounded-xl bg-canvas px-3.5 py-2.5 text-[12.5px] leading-5 text-muted"><strong className="font-semibold text-copy">{start.quote.mode === "reply" ? "Replying to" : "Forwarding"}:</strong> {start.quote.summary}. The original email is added underneath your message when it is sent.{start.quote.mode === "forward" && " Its attachments are not forwarded; download and attach any you need."}</p>}
          {files.length > 0 && <ul className="m-0 flex list-none flex-wrap gap-2 p-0">{files.map((file, index) => <li key={`${file.name}-${index}`} className="inline-flex max-w-full items-center gap-2 rounded-lg border border-line bg-canvas py-1.5 pl-2.5 pr-1 text-[12.5px] text-copy"><Paperclip className="size-3.5 shrink-0 text-muted" /><span className="truncate font-medium">{file.name}</span><span className="shrink-0 text-muted">{fileSize(file.size)}</span><button type="button" onClick={() => setFiles(files.filter((_, at) => at !== index))} aria-label={`Remove ${file.name}`} className="grid size-6 shrink-0 place-items-center rounded-md border-0 bg-transparent text-muted hover:bg-white hover:text-ink"><X className="size-3.5" /></button></li>)}</ul>}
          {fault && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 px-3 py-2 text-[13px] font-medium text-danger">{fault}</p>}
        </div>
      </div>
      <footer className="flex items-center gap-2 border-t border-line bg-[#fbfcfb] px-4 py-3">
        <button className="primary-button max-sm:min-h-11" disabled={send.isPending || !from}><Send />{send.isPending ? "Sending…" : "Send"}</button>
        <label className="secondary-button cursor-pointer max-sm:min-h-11"><Paperclip />Attach<input type="file" multiple className="sr-only" onChange={(event) => { addFiles(event.target.files); event.target.value = ""; }} /></label>
        <span className="ml-auto text-[12px] text-muted">{files.length ? `${fileSize(total)} of ${fileSize(limits.attachmentBytes)}` : ""}</span>
        <button type="button" className="border-0 bg-transparent p-0 text-[13px] font-medium text-muted hover:text-ink" onClick={close}>Discard</button>
      </footer>
    </form>
  );
}
