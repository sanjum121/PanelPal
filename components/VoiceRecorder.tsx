"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { api } from "@/lib/client-api"
import { hasUrduScript } from "@/lib/translit"
import { createRecognizer, SPEECH_LANGS, type Recognizer, type RecognizerError } from "@/lib/speech"

interface Props {
  /** Language the student speaks (BCP-47), e.g. "en-US" or "ur-PK". */
  lang: string
  onLangChange: (lang: string) => void
  /** Current transcript (editable by the parent before submit). */
  value: string
  onChange: (text: string) => void
  disabled?: boolean
  /** Recording started (first time per answer = start of the answer window). */
  onStart: () => void
  onStop: () => void
  /** A pause in speech was detected (seconds). */
  onPause: (seconds: number) => void
  /** Recogniser unusable: parent offers "Continue in Text mode". */
  onFatalError: (reason: RecognizerError) => void
  /** The question being answered; helps the spelling clean-up pick the right English words. */
  hint?: string
  /** True while the spelling clean-up after Stop is running (parent should block Submit). */
  onBusy?: (busy: boolean) => void
}

/** Big record/stop button wrapped around the browser's SpeechRecognition. Editing the transcript is handled by the parent. */
export function VoiceRecorder({ lang, onLangChange, value, onChange, disabled, onStart, onStop, onPause, onFatalError, hint, onBusy }: Props) {
  const [recording, setRecording] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [cleaning, setCleaning] = useState(false)
  const recRef = useRef<Recognizer | null>(null)
  const baseRef = useRef("") // text in the box when this recording started
  const valueRef = useRef(value)
  const mounted = useRef(true)
  const cb = useRef({ onChange, onStart, onStop, onPause, onFatalError, hint, onBusy })

  useEffect(() => {
    cb.current = { onChange, onStart, onStop, onPause, onFatalError, hint, onBusy }
    valueRef.current = value
  }, [onChange, onStart, onStop, onPause, onFatalError, hint, onBusy, value])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // One recogniser per spoken language.
  useEffect(() => {
    const rec = createRecognizer({
      lang,
      onTranscript: (t) => cb.current.onChange(t),
      onPause: (s) => cb.current.onPause(s),
      onError: (e) => {
        setRecording(false)
        cb.current.onFatalError(e)
      },
      onEnd: () => {
        setRecording(false)
        void polish(rec)
      },
    })
    recRef.current = rec

    /**
     * Urdu speech arrives as Urdu script (English words included, e.g. "ڈینٹل مینجمنٹ"). The live text is an instant
     * rule-based Roman Urdu; once the recording ends, one AI pass turns the original into properly spelled Roman Urdu.
     * If it fails or the student has already edited the text, the live text simply stays.
     */
    async function polish(r: Recognizer) {
      if (!lang.toLowerCase().startsWith("ur")) return
      const raw = r.getRaw()
      if (!hasUrduScript(raw)) return
      const shown = valueRef.current
      setCleaning(true)
      cb.current.onBusy?.(true)
      try {
        const res = await api<{ text: string }>("/api/transliterate", { method: "POST", json: { text: raw, hint: cb.current.hint } })
        const clean = res.text.trim()
        if (mounted.current && clean && valueRef.current === shown) {
          const base = baseRef.current.trim()
          const next = base ? `${base} ${clean}` : clean
          cb.current.onChange(next)
          r.setBase(next)
        }
      } catch {
        /* keep the live Roman Urdu */
      } finally {
        if (mounted.current) setCleaning(false)
        cb.current.onBusy?.(false)
      }
    }
    return () => rec.stop()
  }, [lang])

  useEffect(() => {
    if (!recording) return
    const t0 = Date.now() - elapsed * 1000
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - t0) / 1000)), 500)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording])

  const toggle = () => {
    if (!recRef.current) return
    if (recording) {
      // Only stop. The recogniser keeps (and de-duplicates) everything it heard,
      // including the final result that arrives just after Stop.
      recRef.current.stop()
      setRecording(false)
      cb.current.onStop()
    } else {
      // Build on whatever is in the box now (including manual edits).
      baseRef.current = value
      recRef.current.setBase(value)
      recRef.current.start()
      setRecording(true)
      cb.current.onStart()
    }
  }

  const mm = String(Math.floor(elapsed / 60))
  const ss = String(elapsed % 60).padStart(2, "0")

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4">
        <Button
          type="button"
          onClick={toggle}
          disabled={disabled || cleaning}
          aria-pressed={recording}
          aria-label={recording ? "Stop recording" : "Start recording your answer"}
          className={cn(
            "h-20 w-20 shrink-0 rounded-full text-base shadow-lg",
            recording ? "animate-pulse bg-red-600 hover:bg-red-700" : "bg-primary hover:bg-primary/90"
          )}
        >
          {recording ? "Stop" : "🎙️ Speak"}
        </Button>
        <div className="text-sm" aria-live="polite">
          {recording ? (
            <p className="font-medium text-red-700">
              Listening… {mm}:{ss}
            </p>
          ) : cleaning ? (
            <p className="text-slate-600" role="status">Fixing spelling…</p>
          ) : value ? (
            <p className="text-slate-600">Recording stopped. Edit the transcript if needed, or press Speak to add more.</p>
          ) : (
            <p className="text-slate-600">Press Speak, answer out loud in full sentences at a calm pace, then Stop.</p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label htmlFor="speech-lang" className="font-medium text-slate-700">
          I will speak in:
        </label>
        <select
          id="speech-lang"
          value={lang}
          disabled={recording}
          onChange={(e) => onLangChange(e.target.value)}
          className="h-9 rounded-md border border-input bg-white px-2 text-sm"
        >
          {SPEECH_LANGS.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
        {lang === "ur-PK" && (
          <span className="text-xs text-slate-500">
            Speak Urdu, or mix Urdu and English freely. Your words appear in English letters (Roman Urdu). If a word looks off, fix it in the box before you submit.
          </span>
        )}
      </div>
    </div>
  )
}
