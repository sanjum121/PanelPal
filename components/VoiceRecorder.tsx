"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { createRecognizer, type Recognizer, type RecognizerError } from "@/lib/speech"
import type { Language } from "@/lib/types"

interface Props {
  language: Language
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
}

/** Big record/stop button wrapped around the browser's SpeechRecognition. Editing the transcript is handled by the parent. */
export function VoiceRecorder({ language, value, onChange, disabled, onStart, onStop, onPause, onFatalError }: Props) {
  const [recording, setRecording] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const recRef = useRef<Recognizer | null>(null)
  const cb = useRef({ onChange, onStart, onStop, onPause, onFatalError })

  useEffect(() => {
    cb.current = { onChange, onStart, onStop, onPause, onFatalError }
  }, [onChange, onStart, onStop, onPause, onFatalError])

  // Create the recogniser once per language.
  useEffect(() => {
    const rec = createRecognizer({
      language,
      onTranscript: (t) => cb.current.onChange(t),
      onPause: (s) => cb.current.onPause(s),
      onError: (e) => {
        setRecording(false)
        cb.current.onFatalError(e)
      },
      onEnd: () => setRecording(false),
    })
    recRef.current = rec
    return () => rec.stop()
  }, [language])

  // Keep the recogniser's base text in sync when the student edits the transcript by hand.
  useEffect(() => {
    if (!recording) recRef.current?.setBase(value)
  }, [value, recording])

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
      recRef.current.stop()
      setRecording(false)
      cb.current.onStop()
    } else {
      recRef.current.setBase(value)
      recRef.current.start()
      setRecording(true)
      cb.current.onStart()
    }
  }

  const mm = String(Math.floor(elapsed / 60)).padStart(1, "0")
  const ss = String(elapsed % 60).padStart(2, "0")

  return (
    <div className="flex items-center gap-4">
      <Button
        type="button"
        onClick={toggle}
        disabled={disabled}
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
        ) : value ? (
          <p className="text-slate-600">Recording stopped. Edit the transcript if needed, or press Speak to add more.</p>
        ) : (
          <p className="text-slate-600">Press Speak, answer out loud, then Stop.</p>
        )}
      </div>
    </div>
  )
}
