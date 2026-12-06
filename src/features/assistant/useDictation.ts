import { useCallback, useEffect, useRef, useState } from "react";

/** The parts of the browser speech recognition API this hook relies on (not in the standard TypeScript library). */
interface Recognition {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type RecognitionClass = new () => Recognition;
const recognitionClass = (): RecognitionClass | undefined => {
  const scope = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
};

const problems: Record<string, string> = {
  "not-allowed": "Microphone access is blocked. Allow it in your browser’s site settings to talk to Sage.",
  "service-not-allowed": "Voice input is not allowed in this browser.",
  "audio-capture": "No microphone was found.",
  network: "Voice input needs an internet connection.",
};

/**
 * Speak instead of type. While listening, `onText` receives everything heard so far, including the
 * words still being worked out, so the text appears as the person talks.
 */
export function useDictation(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState("");
  const recognition = useRef<Recognition | null>(null);
  const report = useRef(onText);
  report.current = onText;
  const supported = typeof window !== "undefined" && Boolean(recognitionClass());

  const stop = useCallback(() => { recognition.current?.stop(); }, []);
  const start = useCallback(() => {
    const Recogniser = recognitionClass();
    if (!Recogniser || recognition.current) return;
    setProblem("");
    const session = new Recogniser();
    session.lang = "en-AU";
    session.continuous = true;
    session.interimResults = true;
    let settled = "";
    session.onresult = (event) => {
      let pending = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) settled += result[0].transcript; else pending += result[0].transcript;
      }
      report.current(`${settled}${pending}`.replace(/\s+/g, " ").trimStart());
    };
    session.onerror = (event) => { if (event.error !== "no-speech" && event.error !== "aborted") setProblem(problems[event.error] ?? "Voice input stopped unexpectedly. Try again."); };
    session.onend = () => { recognition.current = null; setListening(false); };
    recognition.current = session;
    try { session.start(); setListening(true); } catch { recognition.current = null; setProblem("Voice input could not start. Try again."); }
  }, []);

  useEffect(() => () => { recognition.current?.abort(); }, []);
  return { supported, listening, problem, start, stop };
}
