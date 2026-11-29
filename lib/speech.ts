/**
 * Browser speech helpers (client-side only).
 *  - Text to speech:  window.speechSynthesis
 *  - Speech to text:  Web Speech API (SpeechRecognition / webkitSpeechRecognition), Chrome/Edge/Safari
 * Everything degrades gracefully: callers can always fall back to typing.
 */
import type { Language } from "@/lib/types"

/* ---- minimal typings (TypeScript's lib.dom does not ship SpeechRecognition) ---- */
interface SRAlternative {
  transcript: string
}
interface SRResult {
  readonly isFinal: boolean
  readonly length: number
  [index: number]: SRAlternative
}
interface SREvent {
  readonly resultIndex: number
  readonly results: { readonly length: number; [index: number]: SRResult }
}
interface SRErrorEvent {
  readonly error: string
}
interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: SREvent) => void) | null
  onerror: ((e: SRErrorEvent) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type SRConstructor = new () => SpeechRecognitionLike

function getRecognitionCtor(): SRConstructor | null {
  if (typeof window === "undefined") return null
  const w = window as unknown as { SpeechRecognition?: SRConstructor; webkitSpeechRecognition?: SRConstructor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const isSpeechRecognitionSupported = () => getRecognitionCtor() !== null
export const isSpeechSynthesisSupported = () => typeof window !== "undefined" && "speechSynthesis" in window

/** Chrome's recogniser copes better with code-switching under an Indian-English model than under US English. */
export function recognitionLang(language: Language): string {
  return language === "ur-en" ? "en-IN" : "en-US"
}

/* ------------------------------------------------------------------ */
/* Microphone permission preflight                                     */
/* ------------------------------------------------------------------ */

export type MicStatus = "ok" | "denied" | "no-device" | "unsupported"

export async function checkMicrophone(): Promise<MicStatus> {
  if (!isSpeechRecognitionSupported()) return "unsupported"
  if (!navigator.mediaDevices?.getUserMedia) return "unsupported"
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    stream.getTracks().forEach((t) => t.stop())
    return "ok"
  } catch (err) {
    const name = err instanceof DOMException ? err.name : ""
    if (name === "NotFoundError" || name === "OverconstrainedError") return "no-device"
    return "denied"
  }
}

/* ------------------------------------------------------------------ */
/* Text to speech                                                      */
/* ------------------------------------------------------------------ */

function pickVoice(lang: string): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices()
  const prefix = lang.split("-")[0].toLowerCase()
  return (
    voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(prefix))
  )
}

export function speak(text: string, opts: { language?: Language; rate?: number; onStart?: () => void; onEnd?: () => void } = {}) {
  if (!isSpeechSynthesisSupported()) {
    opts.onEnd?.()
    return
  }
  const synth = window.speechSynthesis
  synth.cancel()
  const lang = opts.language === "ur-en" ? "en-IN" : "en-US"
  const u = new SpeechSynthesisUtterance(text)
  u.lang = lang
  u.rate = opts.rate ?? 0.97
  const voice = pickVoice(lang)
  if (voice) u.voice = voice
  u.onstart = () => opts.onStart?.()
  u.onend = () => opts.onEnd?.()
  u.onerror = () => opts.onEnd?.()
  synth.speak(u)
  // Chrome occasionally leaves the queue paused after a cancel().
  if (synth.paused) synth.resume()
}

export function cancelSpeech() {
  if (isSpeechSynthesisSupported()) window.speechSynthesis.cancel()
}

/* ------------------------------------------------------------------ */
/* Speech to text                                                      */
/* ------------------------------------------------------------------ */

export type RecognizerError = "not-allowed" | "no-device" | "network" | "unsupported" | "other"

export interface RecognizerOptions {
  language: Language
  /** Full transcript so far (final + interim). */
  onTranscript: (text: string) => void
  /** A fatal problem: the caller should offer Text mode. */
  onError: (e: RecognizerError) => void
  /** Detected a pause in speech, with its length in seconds. */
  onPause?: (seconds: number) => void
  onEnd?: () => void
}

export interface Recognizer {
  start(): void
  /** Stop and keep what was heard. */
  stop(): void
  /** Replace the text the recogniser will build on (used when the student edits the transcript). */
  setBase(text: string): void
}

/** Gap between speech events that counts as a pause. */
const PAUSE_MS = 1500

/**
 * Continuous recogniser that survives Chrome's automatic stop-after-silence by restarting itself,
 * keeps everything said so far, and reports pauses.
 */
export function createRecognizer(opts: RecognizerOptions): Recognizer {
  const Ctor = getRecognitionCtor()
  let rec: SpeechRecognitionLike | null = null
  let running = false
  let fatal = false
  let latest = "" // full transcript so far (what the UI shows)
  let base = "" // transcript carried over from earlier recogniser sessions / manual edits
  let lastActivity = 0
  let spoke = false

  const emit = (sessionText: string) => {
    latest = (base + " " + sessionText).replace(/\s+/g, " ").trim()
    opts.onTranscript(latest)
  }

  const build = (): SpeechRecognitionLike | null => {
    if (!Ctor) return null
    const r = new Ctor()
    r.lang = recognitionLang(opts.language)
    r.continuous = true
    r.interimResults = true
    r.maxAlternatives = 1

    r.onresult = (e) => {
      const now = Date.now()
      if (spoke && lastActivity && now - lastActivity > PAUSE_MS) opts.onPause?.((now - lastActivity) / 1000)
      lastActivity = now
      spoke = true

      let text = ""
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript + " "
      emit(text)
    }

    r.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return // harmless
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        fatal = true
        opts.onError("not-allowed")
      } else if (e.error === "audio-capture") {
        fatal = true
        opts.onError("no-device")
      } else if (e.error === "network") {
        fatal = true
        opts.onError("network")
      } else {
        opts.onError("other")
      }
    }

    r.onend = () => {
      if (running && !fatal) {
        // Chrome ends sessions by itself after silence; keep listening. A new session starts with
        // an empty result list, so everything heard so far becomes the base text.
        setTimeout(() => {
          if (!running || fatal) return
          try {
            base = latest
            rec = build()
            rec?.start()
          } catch {
            running = false
            opts.onEnd?.()
          }
        }, 150)
      } else {
        running = false
        opts.onEnd?.()
      }
    }
    return r
  }

  return {
    start() {
      if (!Ctor) {
        opts.onError("unsupported")
        return
      }
      fatal = false
      running = true
      spoke = false
      lastActivity = 0
      base = latest
      rec = build()
      try {
        rec?.start()
      } catch {
        running = false
        opts.onError("other")
      }
    },
    stop() {
      running = false
      try {
        rec?.stop()
      } catch {
        /* already stopped */
      }
    },
    setBase(text: string) {
      latest = text
      base = text
    },
  }
}
