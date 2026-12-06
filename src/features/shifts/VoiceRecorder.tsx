import { Mic, MicOff, Square, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatDuration } from "../shift-notes/shared";

export const MAX_RECORDING_SECONDS = 600;
export interface Recording { blob: Blob; url: string; seconds: number }
type Status = "idle" | "requesting" | "recording" | "recorded" | "error";

function pickMimeType() {
  if (typeof MediaRecorder === "undefined") return undefined;
  for (const type of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]) {
    try { if (MediaRecorder.isTypeSupported(type)) return type; } catch { /* older browsers throw */ }
  }
  return "";
}

/**
 * Records one voice note with MediaRecorder: live timer and input level, a 10-minute cap, and a playable result.
 * Microphone refusal and unsupported browsers become a plain-language message, never an exception.
 */
export function useVoiceRecorder() {
  const [status, setStatus] = useState<Status>("idle");
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState("");
  const [recording, setRecording] = useState<Recording | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const started = useRef(0);
  const timer = useRef(0);
  const frame = useRef(0);
  const audioContext = useRef<AudioContext | null>(null);

  const release = useCallback(() => {
    window.clearInterval(timer.current);
    cancelAnimationFrame(frame.current);
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    void audioContext.current?.close().catch(() => {});
    audioContext.current = null;
    setLevel(0);
  }, []);

  const stop = useCallback(() => { if (recorder.current?.state === "recording") recorder.current.stop(); }, []);

  const start = useCallback(async () => {
    setError("");
    const mimeType = pickMimeType();
    if (mimeType === undefined || !navigator.mediaDevices?.getUserMedia) {
      setStatus("error"); setError("This browser can’t record audio. Type your note instead, or try Chrome, Edge, Firefox or Safari."); return;
    }
    setStatus("requesting");
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (problem) {
      const name = (problem as DOMException)?.name;
      setStatus("error");
      setError(name === "NotAllowedError" || name === "SecurityError"
        ? "Microphone access was blocked. Allow the microphone for this site in your browser’s address bar, then try again — or type your note."
        : name === "NotFoundError" ? "No microphone was found. Connect one and try again, or type your note." : "The microphone couldn’t be started. Type your note, or try again.");
      return;
    }
    chunks.current = [];
    const media = new MediaRecorder(stream.current, mimeType ? { mimeType } : undefined);
    recorder.current = media;
    media.ondataavailable = (event) => { if (event.data.size) chunks.current.push(event.data); };
    media.onstop = () => {
      const elapsed = Math.min(MAX_RECORDING_SECONDS, (Date.now() - started.current) / 1000);
      const blob = new Blob(chunks.current, { type: (media.mimeType || mimeType || "audio/webm").split(";")[0] });
      release();
      if (!blob.size) { setStatus("error"); setError("Nothing was recorded. Check your microphone and try again."); return; }
      setRecording((previous) => { if (previous) URL.revokeObjectURL(previous.url); return { blob, url: URL.createObjectURL(blob), seconds: Math.round(elapsed) }; });
      setStatus("recorded");
    };
    // Input level for the pulse: a small analyser on the live stream.
    try {
      const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Context) {
        const context = new Context();
        audioContext.current = context;
        const analyser = context.createAnalyser();
        analyser.fftSize = 512;
        context.createMediaStreamSource(stream.current).connect(analyser);
        const data = new Uint8Array(analyser.fftSize);
        const tick = () => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (const value of data) sum += ((value - 128) / 128) ** 2;
          setLevel(Math.min(1, Math.sqrt(sum / data.length) * 4));
          frame.current = requestAnimationFrame(tick);
        };
        tick();
      }
    } catch { /* level meter is decorative */ }
    started.current = Date.now();
    setSeconds(0);
    timer.current = window.setInterval(() => {
      const elapsed = (Date.now() - started.current) / 1000;
      setSeconds(Math.floor(elapsed));
      if (elapsed >= MAX_RECORDING_SECONDS) media.stop();
    }, 250);
    media.start(1000);
    setStatus("recording");
  }, [release]);

  const discard = useCallback(() => {
    setRecording((previous) => { if (previous) URL.revokeObjectURL(previous.url); return null; });
    setStatus("idle"); setSeconds(0); setError("");
  }, []);

  // Leaving the page mid-recording releases the microphone; the blob URL is revoked too.
  useEffect(() => () => { if (recorder.current?.state === "recording") { recorder.current.onstop = null; recorder.current.stop(); } release(); }, [release]);
  useEffect(() => () => { if (recording) URL.revokeObjectURL(recording.url); }, [recording]);

  return { status, seconds, level, error, recording, start, stop, discard };
}

export function VoiceRecorderPanel({ voice, disabled = false, children }: { voice: ReturnType<typeof useVoiceRecorder>; disabled?: boolean; children?: React.ReactNode }) {
  const { status, seconds, level, error, recording } = voice;
  const remaining = MAX_RECORDING_SECONDS - seconds;
  return (
    <div className={`rounded-2xl border p-3.5 transition-colors duration-300 ${status === "recording" ? "border-[#aab3ae] bg-[#f4f6f5]" : "border-line bg-[#fbfcfb]"}`}>
      {status === "recording" ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="relative grid size-12 shrink-0 place-items-center">
            <span aria-hidden className="absolute inset-0 rounded-full bg-brand-500/25 transition-transform duration-100 motion-reduce:hidden" style={{ transform: `scale(${1 + level * 0.9})` }} />
            <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-brand-500/20 motion-reduce:hidden" />
            <span className="relative grid size-12 place-items-center rounded-full bg-brand-600 text-white"><Mic className="size-5" /></span>
          </span>
          <div className="min-w-0 flex-1">
            <strong className="block text-[13.5px] font-semibold text-ink" aria-live="off">Recording · <span className="tabular-nums">{formatDuration(seconds)}</span></strong>
            <span className="mt-1 flex h-4 items-end gap-[3px]" aria-hidden>{Array.from({ length: 18 }, (_, index) => <i key={index} className="w-[3px] rounded-full bg-brand-500 transition-[height] duration-100" style={{ height: `${Math.max(12, Math.min(100, level * 100 * (0.55 + Math.abs(Math.sin(index * 1.7 + seconds)) * 0.6)))}%` }} />)}</span>
            {remaining <= 60 && <span className="mt-1 block text-[11.5px] font-semibold text-warning">Stops automatically in {remaining}s (10-minute limit)</span>}
          </div>
          <button type="button" className="primary-button min-h-11!" onClick={voice.stop}><Square className="fill-current" />Stop</button>
        </div>
      ) : status === "recorded" && recording ? (
        <div className="grid gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#f1eafa] text-[#7a4bb5]"><Mic className="size-4" /></span>
            <strong className="mr-auto text-[13px] font-semibold text-ink">Voice note · {formatDuration(recording.seconds)}</strong>
            <button type="button" className="secondary-button max-sm:min-h-11" onClick={voice.start} disabled={disabled}><Mic />Re-record</button>
            <button type="button" className="icon-button max-sm:size-11! hover:text-danger!" aria-label="Discard recording" onClick={voice.discard} disabled={disabled}><Trash2 /></button>
          </div>
          <audio controls src={recording.url} className="h-10 w-full" />
          {children}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <span className={`grid size-10 shrink-0 place-items-center rounded-full ${status === "error" ? "bg-[#fbe6ea] text-[#c44d63]" : "bg-[#eceeed] text-ink"}`}>{status === "error" ? <MicOff className="size-4" /> : <Mic className="size-4" />}</span>
          <div className="min-w-0 flex-1">
            <strong className="block text-[13px] font-semibold text-ink">Record a voice note</strong>
            <span className={`block text-[12px] leading-5 ${status === "error" ? "text-danger" : "text-muted"}`} role={status === "error" ? "alert" : undefined}>{status === "error" ? error : "Speak naturally — up to 10 minutes. You can play it back before sending."}</span>
          </div>
          <button type="button" className="primary-button min-h-11!" onClick={voice.start} disabled={disabled || status === "requesting"}><Mic />{status === "requesting" ? "Allow microphone…" : status === "error" ? "Try again" : "Start recording"}</button>
        </div>
      )}
    </div>
  );
}
