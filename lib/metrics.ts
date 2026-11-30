import type { AnswerMetrics, PracticeMode } from "@/lib/types"

/**
 * Non-AI delivery metrics. Everything here is deterministic and runs on the answer text + timing.
 * These are practice guidance numbers, not judgements.
 */

export function countWords(text: string): number {
  const t = text.trim()
  return t ? t.split(/\s+/).length : 0
}

/* ----- filler words ------------------------------------------------- */

// Always counted as fillers when they appear as whole words.
const ALWAYS_FILLERS = /\b(?:u+m+|u+h+|hmm+|basically|actually|matlab|yaani|yani|haan|toh|bas)\b/gi
const YOU_KNOW = /\byou\s+know\b/gi

// Common Urdu-script fillers ("matlab", "yaani", "haan", "bas").
const URDU_FILLERS = new Set(["مطلب", "یعنی", "ہاں", "بس"])

// "like" and "so" are normal words most of the time, so they only count as fillers in
// filler-like positions (see isFillerLike / isFillerSo).
const WORD_LIKE = /\blike\b/gi
const WORD_SO = /\bso\b/gi

const LIKE_NOT_FILLER_BEFORE =
  /\b(?:i|you|we|they|he|she|would|to|do|don'?t|not|just|really|might|could|should|will|and|or|but|looks?|feels?|sounds?|seems?|is|are|was|were|be|been|much|something|nothing|anything|more|most|look|things)\s+$/i
const LIKE_NOT_FILLER_AFTER =
  /^\s+(?:a|an|the|this|that|these|those|to|how|what|it|him|her|them|us|me|my|our|your|their|using|doing|being|having|working|when|where|who|you|i|we|they)\b/i

const SO_NOT_FILLER_AFTER =
  /^\s+(?:that|as|much|many|far|long|good|well|on|forth|called|big|small|high|low|then|the|can|could|would|will|we\s+can|it\s+is)\b/i
const SO_NOT_FILLER_BEFORE = /\b(?:and|or|just|even|not|if|think|hope|why|is|was|are|were|been)\s+$/i

function sentenceStart(before: string): boolean {
  return before.trim() === "" || /[.!?,;:\n]\s*$/.test(before)
}

export function countFillers(text: string): { total: number; breakdown: Record<string, number> } {
  const lower = text.toLowerCase()
  const breakdown: Record<string, number> = {}
  const add = (word: string, n = 1) => {
    breakdown[word] = (breakdown[word] ?? 0) + n
  }

  for (const m of lower.matchAll(ALWAYS_FILLERS)) {
    const w = m[0].replace(/^u+m+$/, "um").replace(/^u+h+$/, "uh").replace(/^hmm+$/, "hmm").replace("yani", "yaani")
    add(w)
  }
  const youKnow = [...lower.matchAll(YOU_KNOW)].length
  if (youKnow) add("you know", youKnow)

  // Urdu script (\b word boundaries don't work for Arabic-script letters, so match whole tokens).
  for (const token of text.split(/[\s\u060C\u06D4.,!?\u061F:;"'()]+/)) {
    if (URDU_FILLERS.has(token)) add(token)
  }

  for (const m of lower.matchAll(WORD_LIKE)) {
    const i = m.index ?? 0
    const before = lower.slice(0, i)
    const after = lower.slice(i + 4)
    const surroundedByPauses = /[,.]\s*$/.test(before) || /^\s*,/.test(after)
    if (surroundedByPauses || (!LIKE_NOT_FILLER_BEFORE.test(before) && !LIKE_NOT_FILLER_AFTER.test(after))) add("like")
  }

  for (const m of lower.matchAll(WORD_SO)) {
    const i = m.index ?? 0
    const before = lower.slice(0, i)
    const after = lower.slice(i + 2)
    if (SO_NOT_FILLER_AFTER.test(after) || SO_NOT_FILLER_BEFORE.test(before)) continue
    // As a discourse marker "so" opens a sentence/clause ("So, we used...") or trails off ("..., so").
    if (sentenceStart(before) || /^\s*[,.]/.test(after)) add("so")
  }

  const total = Object.values(breakdown).reduce((a, b) => a + b, 0)
  return { total, breakdown }
}

/* ----- per-answer metrics ------------------------------------------- */

export interface AnswerTiming {
  duration_s?: number
  pause_count?: number
  longest_pause_s?: number
}

const round1 = (n: number) => Math.round(n * 10) / 10

/**
 * Build the metrics for an answer. Only metrics that apply to the practice mode are included:
 *  - text:  word count + filler words (typing speed says nothing about delivery)
 *  - voice: + duration, WPM, pauses
 *  - video: same as voice (video metrics are computed in the browser and stored separately)
 */
export function buildMetrics(answer: string, practiceMode: PracticeMode, timing: AnswerTiming = {}): AnswerMetrics {
  const word_count = countWords(answer)
  const { total } = countFillers(answer)
  const metrics: AnswerMetrics = {
    word_count,
    filler_count: total,
    filler_rate: word_count > 0 ? round1((total / word_count) * 100) : 0,
  }

  if (practiceMode !== "text") {
    const d = timing.duration_s
    if (typeof d === "number" && d > 0) {
      metrics.duration_s = round1(d)
      // WPM only means something once there is enough speech to measure.
      if (d >= 5 && word_count >= 5) metrics.wpm = Math.min(400, Math.round(word_count / (d / 60)))
    }
    if (typeof timing.pause_count === "number") metrics.pause_count = timing.pause_count
    if (typeof timing.longest_pause_s === "number") metrics.longest_pause_s = round1(timing.longest_pause_s)
  }
  return metrics
}

/* ----- friendly guidance (never judgements) --------------------------- */

export const WPM_COMFORT_RANGE: [number, number] = [110, 160]

export function wpmGuidance(wpm: number): string {
  const [lo, hi] = WPM_COMFORT_RANGE
  if (wpm < lo) return `${wpm} WPM. A bit slow; most listeners find ${lo}-${hi} WPM comfortable. Slow can be fine if you are being careful.`
  if (wpm > hi) return `${wpm} WPM. A bit fast; try pausing between points. ${lo}-${hi} WPM is comfortable for most panels.`
  return `${wpm} WPM, right in the comfortable ${lo}-${hi} range.`
}

export function fillerGuidance(rate: number, count: number): string {
  if (count === 0) return "No filler words detected."
  if (rate <= 3) return `${count} filler word${count === 1 ? "" : "s"} (${rate} per 100 words). That's low.`
  if (rate <= 7) return `${count} filler words (${rate} per 100 words). Try replacing them with a short silent pause.`
  return `${count} filler words (${rate} per 100 words). A deliberate pause is stronger than "um" or "like".`
}
