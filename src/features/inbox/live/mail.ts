import { useEffect, useState } from "react";
import type { MailAddress, MailFolder, MailMessage, MailSummary } from "../../../liveApi";

/** An email in a list, remembering which mailbox it came from. */
export type Row = MailSummary & { mailboxId: string };
export interface ListPage { items: Row[]; cursors: Record<string, string | null>; problems: Record<string, string> }
export interface ComposeStart { mailboxId: string; to: string; cc: string; subject: string; quote?: { id: string; mode: "reply" | "forward"; summary: string } }

export const folderNames: Record<MailFolder, string> = { inbox: "Inbox", starred: "Starred", sent: "Sent", drafts: "Drafts", archive: "Archive", trash: "Bin" };
export const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
export const who = (person: MailAddress) => person.name || person.address || "Unknown sender";
export const full = (person: MailAddress) => (person.name ? `${person.name} <${person.address}>` : person.address);
export const initials = (person: MailAddress) => (who(person).match(/\b[\p{L}\p{N}]/gu) ?? ["?"]).slice(0, 2).join("").toUpperCase();

const time = new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit" });
const dayMonth = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short" });
const dated = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric" });
const long = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
/** "9:14 am" today, "12 Nov" this year, "12 Nov 2024" before that. */
export function shortDate(iso: string, now = new Date()) {
  const date = new Date(iso);
  if (date.toDateString() === now.toDateString()) return time.format(date);
  return date.getFullYear() === now.getFullYear() ? dayMonth.format(date) : dated.format(date);
}
export const longDate = (iso: string) => long.format(new Date(iso));
export const fileSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : bytes >= 1024 ? `${Math.round(bytes / 1024)} KB` : bytes ? `${bytes} B` : "");

const addressPattern = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;
/** What someone typed into "To": addresses separated by commas, semicolons or spaces. Returns the ones that are not addresses, too. */
export function readAddresses(text: string) {
  const parts = text.split(/[,;\s]+/).map((part) => part.trim().replace(/^<|>$/g, "")).filter(Boolean);
  return { good: [...new Set(parts.filter((part) => addressPattern.test(part)).map((part) => part.toLowerCase()))], bad: parts.filter((part) => !addressPattern.test(part)) };
}
const prefixed = (prefix: string, subject: string) => (new RegExp(`^${prefix}:`, "i").test(subject.trim()) ? subject.trim() : `${prefix}: ${subject.trim()}`);
/** The starting point for a reply, a reply to everyone, or a forward. */
export function startFrom(message: MailMessage, mailboxId: string, mine: string, mode: "reply" | "replyAll" | "forward"): ComposeStart {
  const me = mine.toLowerCase();
  const others = (people: MailAddress[]) => people.map((person) => person.address).filter((address) => address && address.toLowerCase() !== me);
  const summary = `${who(message.from)} · ${message.subject || "(no subject)"}`;
  if (mode === "forward") return { mailboxId, to: "", cc: "", subject: prefixed("Fwd", message.subject), quote: { id: message.id, mode: "forward", summary } };
  // Answering an email you sent yourself goes to the people you sent it to.
  const sentByMe = message.from.address.toLowerCase() === me;
  const to = sentByMe ? others(message.to) : [message.from.address, ...(mode === "replyAll" ? others(message.to) : [])].filter(Boolean);
  return { mailboxId, to: [...new Set(to)].join(", "), cc: mode === "replyAll" ? others(message.cc).join(", ") : "", subject: prefixed("Re", message.subject), quote: { id: message.id, mode: "reply", summary } };
}

/** Whether the email wants to load pictures from the internet (which tells the sender it was opened). */
export const hasRemotePictures = (html: string) => /<img\b[^>]*\bsrc\s*=\s*["']?\s*https?:/i.test(html) || /url\(\s*["']?\s*https?:/i.test(html) || /\bbackground\s*=\s*["']?\s*https?:/i.test(html);
/**
 * The page shown inside the locked frame. The frame itself is what keeps an email from running anything or
 * touching the app; this adds a rule that nothing may be loaded from the internet (pictures only once the
 * person asks), removes the tags an email could use to redirect or restyle the frame, and opens links in a new tab.
 */
export function emailPage(html: string, { pictures, dark }: { pictures: boolean; dark: boolean }) {
  const safe = html.replace(/<\s*(meta|base|link)\b[^>]*>/gi, "").replace(/<\s*(script|iframe|object|embed|frame|frameset)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, "").replace(/<\s*(script|iframe|object|embed|frame)\b[^>]*>/gi, "");
  const policy = `default-src 'none'; style-src 'unsafe-inline'; img-src data:${pictures ? " https:" : ""}; font-src data:`;
  // In the dark theme the whole app is shown inverted, so pictures are turned back to their real colours.
  const style = `html{color-scheme:light}body{margin:0;padding:18px 20px;font:14.5px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#1f2532;background:#fff;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{max-width:100%}a{color:#c2480a}blockquote{margin:0 0 0 .8ex;padding-left:1ex;border-left:2px solid #d5dcd8;color:#4b5563}pre{white-space:pre-wrap}${dark ? "img,video,svg image{filter:invert(1) hue-rotate(180deg)}" : ""}`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><base target="_blank"><style>${style}</style></head><body>${safe}</body></html>`;
}

/** Follows the app's light or dark theme. */
export function useDarkTheme() {
  const read = () => document.documentElement.dataset.theme === "dark";
  const [dark, setDark] = useState(read);
  useEffect(() => {
    const observer = new MutationObserver(() => setDark(read()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  return dark;
}

/** A value that only changes once typing has paused. */
export function useDebounced<T>(value: T, delay = 350) {
  const [settled, setSettled] = useState(value);
  useEffect(() => { const timer = window.setTimeout(() => setSettled(value), delay); return () => window.clearTimeout(timer); }, [value, delay]);
  return settled;
}

/** A file from the person's device as base64, ready to send. */
export const toBase64 = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});
