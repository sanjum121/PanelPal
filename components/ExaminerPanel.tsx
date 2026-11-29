"use client"

import { useEffect } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { STAGE_LABELS } from "@/lib/prompts"
import { cancelSpeech, isSpeechSynthesisSupported, speak } from "@/lib/speech"
import type { Language, PracticeMode } from "@/lib/types"

interface Props {
  turnId: string
  question: string
  stage: string | null
  isFollowup: boolean
  isRetry: boolean
  number: number
  total: number
  practiceMode: PracticeMode
  language: Language
  muted: boolean
  onToggleMute: () => void
}

/**
 * The examiner's question. It is ALWAYS shown as text (captions); in Voice/Video modes it is also
 * read aloud automatically, with replay and mute controls.
 */
export function ExaminerPanel({ turnId, question, stage, isFollowup, isRetry, number, total, practiceMode, language, muted, onToggleMute }: Props) {
  const voice = practiceMode !== "text"
  const canSpeak = voice && isSpeechSynthesisSupported()

  useEffect(() => {
    if (!canSpeak || muted) return
    const t = setTimeout(() => speak(question, { language }), 250)
    return () => {
      clearTimeout(t)
      cancelSpeech()
    }
    // Speak once per question (turnId), not on every re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turnId, canSpeak, muted])

  return (
    <Card className="border-blue-200 bg-white">
      <CardContent className="space-y-3 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">
            Question {Math.min(number, total)} of {total}
          </Badge>
          {stage && <Badge variant="outline">{STAGE_LABELS[stage] ?? stage}</Badge>}
          {isFollowup && <Badge variant="warning">Follow-up</Badge>}
          {isRetry && <Badge variant="success">Retry</Badge>}
        </div>
        <p className="text-xl font-medium leading-relaxed text-slate-900" aria-live="polite">
          {question}
        </p>
        {canSpeak && (
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => speak(question, { language })}>
              🔊 Replay question
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-pressed={muted}
              onClick={() => {
                if (!muted) cancelSpeech()
                onToggleMute()
              }}
            >
              {muted ? "Unmute examiner" : "Mute examiner"}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
