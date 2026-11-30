/**
 * Browser speech-to-text helpers (client-side only), built on the Web Speech API
 * (SpeechRecognition / webkitSpeechRecognition: Chrome, Edge, Safari).
 * Everything degrades gracefully: callers can always fall back to typing.
 *
 * NOTE: the examiner no longer speaks questions aloud. Questions are shown as text only.
 */
import type { Language } from "@/lib/types"
import { urduToRoman } from "./translit"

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

/* ------------------------------------------------------------------ */
/* Speech languages                                                    */
/* ------------------------------------------------------------------ */

export interface SpeechLang {
  id: string
  label: string
}

/**
 * What the student SPEAKS. The browser engine uses one language model per recording. The Urdu model
 * (ur-PK) is the right one for Urdu AND for mixed Urdu + English speech: it accepts English words inside Urdu
 * sentences. It returns Urdu script, which createRecognizer() converts to Roman Urdu (English letters) before
 * the transcript is shown, so the student never sees Urdu script. Switch the menu between recordings to change language.
 */
export const SPEECH_LANGS: SpeechLang[] = [
  { id: "en-US", label: "English" },
  { id: "en-IN", label: "English (South-Asian accent)" },
  { id: "ur-PK", label: "Urdu + English mixed (shown in English letters)" },
]

/** Sensible default for each examiner language setting. */
export function defaultSpeechLang(language: Language): string {
  return language === "ur-en" ? "ur-PK" : "en-US"
}

/* ------------------------------------------------------------------ */
/* Microphone permission preflight                                     */
/* ------------------------------------------------------------------ */

export type MicStatus = "ok" | "denied" | "no-device" | "unsupported" | "insecure"

export async function checkMicrophone(): Promise<MicStatus> {
  if (typeof window !== "undefined" && window.isSecureContext === false) return "insecure"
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
/* Speech to text                                                      */
/* ------------------------------------------------------------------ */

export type RecognizerError = "not-allowed" | "no-device" | "network" | "unsupported" | "language" | "other"

export interface RecognizerOptions {
  /** BCP-47 language the student speaks, e.g. "en-US" or "ur-PK". */
  lang: string
  /** Full transcript so far (finished + in-progress words). */
  onTranscript: (text: string) => void
  /** A fatal problem: the caller should offer Text mode. */
  onError: (e: RecognizerError) => void
  /** Detected a pause in speech, with its length in seconds. */
  onPause?: (seconds: number) => void
  onEnd?: () => void
}

export interface Recognizer {
  start(): void
  /** Stop listening and keep everything heard. */
  stop(): void
  /** Replace the transcript the recogniser builds on (used when the student edits the text by hand). */
  setBase(text: string): void
  /** Exactly what the engine heard in the current recording, before any conversion (Urdu script for ur-PK). */
  getRaw(): string
}

/** Gap between speech events that counts as a pause. */
const PAUSE_MS = 1500

/** Transient "network" errors from the browser's speech service are retried this many times in a row before giving up. */
const MAX_NETWORK_RETRIES = 3

const join = (a: string, b: string) => {
  const x = a.trim()
  const y = b.trim()
  return x && y ? `${x} ${y}` : x || y
}

/**
 * Continuous recogniser that:
 *  - counts every FINISHED result exactly once (by its index), so nothing is ever duplicated,
 *    including the late result that arrives right after Stop and results re-sent by some browsers;
 *  - survives Chrome's automatic stop-after-silence by restarting itself;
 *  - reports pauses.
 */
export function createRecognizer(opts: RecognizerOptions): Recognizer {
  const Ctor = getRecognitionCtor()
  let rec: SpeechRecognitionLike | null = null
  let running = false
  let fatal = false
  let committed = "" // finished text (plus manual edits)
  let interim = "" // words still being recognised
  let lastActivity = 0
  let spoke = false
  let networkRetries = 0
  let rawCommitted = "" // engine output of this recording, unconverted
  let rawInterim = ""

  // The Urdu model answers in Urdu script; show Roman Urdu (English letters) instead. Other languages pass through.
  const roman = opts.lang.toLowerCase().startsWith("ur")
  const fix = (t: string) => (roman ? urduToRoman(t) : t)

  const emit = () => opts.onTranscript(join(committed, interim))

  /**
   * Start a fresh recogniser session with no delay. The old 150 ms wait threw away whatever the student said
   * in that gap (the first word or two after every automatic restart). If the browser is not ready yet
   * (it throws InvalidStateError while the old session is still closing) retry in 40 ms steps.
   */
  const restart = (attempt = 0) => {
    if (!running || fatal) return
    try {
      rec = build()
      rec?.start()
    } catch {
      if (attempt < 8) setTimeout(() => restart(attempt + 1), 40)
      else {
        running = false
        opts.onEnd?.()
      }
    }
  }
  const build = (): SpeechRecognitionLike | null => {
    if (!Ctor) return null
    const r = new Ctor()
    r.lang = opts.lang
    r.continuous = true
    r.interimResults = true
    r.maxAlternatives = 1
    let lastFinalIndex = -1 // per recogniser session: finished results already added

    r.onresult = (e) => {
      networkRetries = 0
      const now = Date.now()
      if (spoke && lastActivity && now - lastActivity > PAUSE_MS) opts.onPause?.((now - lastActivity) / 1000)
      lastActivity = now
      spoke = true

      let pending = ""
      let pendingRaw = ""
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]
        const text = res[0]?.transcript ?? ""
        if (res.isFinal) {
          if (i > lastFinalIndex) {
            committed = join(committed, fix(text))
            rawCommitted = join(rawCommitted, text)
            lastFinalIndex = i
          }
        } else {
          pending += text
          pendingRaw += text
        }
      }
      rawInterim = pendingRaw.trim()
      interim = fix(pending.trim())
      emit()
    }

    r.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return // harmless (onend restarts the session)
      if (e.error === "network" && running && networkRetries < MAX_NETWORK_RETRIES) {
        networkRetries++ // transient hiccup of the speech service: keep listening instead of failing
        return
      }
      fatal = true
      if (e.error === "not-allowed" || e.error === "service-not-allowed") opts.onError("not-allowed")
      else if (e.error === "audio-capture") opts.onError("no-device")
      else if (e.error === "network") opts.onError("network")
      else if (e.error === "language-not-supported") opts.onError("language")
      else {
        fatal = false
        opts.onError("other")
      }
    }

    r.onend = () => {
      // Whatever was still in progress becomes part of the text.
      if (interim) {
        committed = join(committed, interim)
        interim = ""
        emit()
      }
      if (rawInterim) {
        rawCommitted = join(rawCommitted, rawInterim)
        rawInterim = ""
      }
      if (running && !fatal) {
        // Chrome ends sessions by itself after silence (or a network blip); keep listening (a new session starts clean).
        restart()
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
      networkRetries = 0
      running = true
      spoke = false
      lastActivity = 0
      interim = ""
      rawCommitted = ""
      rawInterim = ""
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
      committed = text.trim()
      interim = ""
    },
    getRaw() {
      return join(rawCommitted, rawInterim)
    },
  }
}
