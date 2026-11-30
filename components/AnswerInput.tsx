"use client"

import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { countWords } from "@/lib/metrics"

interface Props {
  value: string
  onChange: (v: string) => void
  onSubmit: () => void
  submitting?: boolean
  /** Voice/Video: the textarea is the editable transcript. */
  transcriptMode?: boolean
  disabled?: boolean
  placeholder?: string
  onFirstInput?: () => void
}

const MAX = 6000

/** The answer box: typed answer in Text mode, editable transcript in Voice/Video mode. */
export function AnswerInput({ value, onChange, onSubmit, submitting, transcriptMode, disabled, placeholder, onFirstInput }: Props) {
  const words = countWords(value)
  const empty = value.trim().length === 0

  return (
    <div className="space-y-3">
      <label htmlFor="answer" className="text-sm font-medium text-slate-800">
        {transcriptMode ? "Your answer (live transcript, editable before you submit)" : "Your answer"}
      </label>
      <Textarea
        id="answer"
        dir="auto"
        value={value}
        maxLength={MAX}
        disabled={disabled || submitting}
        placeholder={placeholder ?? "Type your answer as you would say it to the panel…"}
        className="min-h-[150px]"
        onChange={(e) => {
          if (value === "" && e.target.value !== "") onFirstInput?.()
          onChange(e.target.value)
        }}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !empty && !submitting) onSubmit()
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs text-slate-500">
          {words} {words === 1 ? "word" : "words"} · Ctrl+Enter to submit
        </span>
        <Button type="button" onClick={onSubmit} disabled={empty || submitting || disabled}>
          {submitting ? "Evaluating…" : "Submit answer"}
        </Button>
      </div>
    </div>
  )
}
