import { useMutation, useQuery } from "@tanstack/react-query";
import { Mic, Sparkles, Undo2 } from "lucide-react";
import { forwardRef, useImperativeHandle, useRef, useState, type FormEvent, type TextareaHTMLAttributes } from "react";
import { isMockMode } from "../api";
import { useDictation } from "../features/assistant/useDictation";
import { ApiError, liveApi } from "../liveApi";

/** What is being written, so the tidy-up knows how to treat it. "note" is a record about a participant. */
export type AssistKind = "general" | "job" | "note";

/**
 * A text box for descriptions and notes that can be dictated and tidied before saving.
 *
 * It takes the same props as a `<textarea>` and works the same way in a form (controlled or not), so it
 * is a drop-in replacement. Speaking adds to what is already there; "Improve my writing" rewrites for clarity
 * without changing the facts, and can be undone. Nothing is saved until the person submits the form.
 */
export const AssistedTextarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { kind?: AssistKind; tidy?: boolean }>(function AssistedTextarea({ kind = "general", tidy = true, onInput, ...props }, forwarded) {
  const box = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(forwarded, () => box.current as HTMLTextAreaElement);
  const [length, setLength] = useState(() => String(props.value ?? props.defaultValue ?? "").trim().length);
  const [before, setBefore] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "info" | "bad"; text: string } | null>(null);

  // Set the text the way typing does, so forms and controlled parents both see the change.
  const write = (text: string) => {
    const element = box.current;
    if (!element) return;
    const next = props.maxLength ? text.slice(0, props.maxLength) : text;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(element, next);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  };

  const typedBefore = useRef("");
  const voice = useDictation((heard) => write(`${typedBefore.current}${heard}`));
  const toggleVoice = () => {
    if (voice.listening) { voice.stop(); return; }
    const current = box.current?.value.trim() ?? "";
    typedBefore.current = current ? `${current} ` : "";
    setMessage(null); voice.start();
  };

  const status = useQuery({ queryKey: ["assistant-status"], queryFn: liveApi.assistantStatus, enabled: tidy && !isMockMode, staleTime: 60_000, retry: false });
  const canTidy = tidy && !isMockMode && Boolean(kind === "note" ? status.data?.tidy?.notes : status.data?.tidy?.general);
  // Notes about participants can only be sent for tidying once the organisation has approved AI for them.
  const needsApproval = tidy && !isMockMode && kind === "note" && Boolean(status.data?.tidy?.general) && !status.data?.tidy?.notes;
  const tidyUp = useMutation({
    mutationFn: (text: string) => liveApi.tidyText(text, kind),
    onMutate: () => { if (voice.listening) voice.stop(); setMessage(null); },
    onSuccess: (result, original) => {
      if (!result.changed) { setMessage({ tone: "info", text: "This already reads clearly." }); return; }
      setBefore(original); write(result.text);
      setMessage({ tone: "info", text: "Improved. Check it still says what you mean, or undo." });
    },
    onError: (cause) => setMessage({ tone: "bad", text: cause instanceof ApiError ? cause.message : "Could not improve this just now. Your text has not been changed." }),
  });
  const undo = () => { if (before !== null) { write(before); setBefore(null); setMessage(null); } };
  const locked = props.disabled || props.readOnly;
  const note = voice.problem ? { tone: "bad" as const, text: voice.problem } : voice.listening ? { tone: "info" as const, text: "Listening… just talk, and your words appear here." } : message;

  return (
    <span className="grid gap-1.5">
      <textarea ref={box} {...props} onInput={(event: FormEvent<HTMLTextAreaElement>) => { setLength(event.currentTarget.value.trim().length); onInput?.(event); }} />
      {!locked && (voice.supported || canTidy || needsApproval) && (
        <span className="flex flex-wrap items-center gap-1.5 text-[12px] font-medium">
          {voice.supported && <button type="button" onClick={toggleVoice} aria-pressed={voice.listening} className={`relative inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 transition-colors ${voice.listening ? "border-danger/30 bg-danger/10 text-danger" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>{voice.listening && <span aria-hidden className="absolute inset-0 animate-ping rounded-lg bg-danger/15" />}<Mic className="relative size-3.5" /><span className="relative">{voice.listening ? "Stop listening" : "Speak to type"}</span></button>}
          {canTidy && <button type="button" onClick={() => tidyUp.mutate(box.current?.value ?? "")} disabled={tidyUp.isPending || length < 3} title="Sage fixes spelling, grammar and wording without changing what you said. You can undo it." className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[#dfe4e1] bg-[#f4f6f5] px-2.5 text-ink transition-colors hover:border-[#cfd6d2] disabled:cursor-not-allowed disabled:opacity-50"><Sparkles className={`size-3.5 ${tidyUp.isPending ? "animate-pulse" : ""}`} />{tidyUp.isPending ? "Improving…" : "Improve my writing"}</button>}
          {needsApproval && <button type="button" disabled title="Your organisation has not approved AI for notes about participants. An administrator can switch this on." className="inline-flex min-h-8 cursor-not-allowed items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 text-muted opacity-70"><Sparkles className="size-3.5" />Improve my writing<span className="font-normal">· needs approval</span></button>}
          {before !== null && <button type="button" onClick={undo} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 text-copy hover:border-[#c3ccc7]"><Undo2 className="size-3.5" />Undo</button>}
          {note && <span role="status" className={`font-normal ${note.tone === "bad" ? "text-danger" : "text-muted"}`}>{note.text}</span>}
        </span>
      )}
    </span>
  );
});
