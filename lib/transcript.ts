import { STAGE_LABELS } from "@/lib/prompts"
import { effectiveTurns, flowTurns } from "@/lib/flow"
import type { ProjectProfile, VideoMetrics } from "@/lib/schemas"
import type { SessionRow, TurnRow } from "@/lib/types"

function metricsLine(t: TurnRow): string {
  const m = t.metrics_json
  if (!m) return ""
  const bits = [`${m.word_count} words`, `${m.filler_count} filler words`]
  if (m.wpm) bits.push(`${m.wpm} WPM`)
  if (m.pause_count !== undefined) bits.push(`${m.pause_count} pauses`)
  const v: VideoMetrics | null = t.video_metrics_json
  if (v) bits.push(`eye contact estimate ${v.eye_contact_pct}%`, `head steadiness ${v.head_steadiness}`, `face in frame ${v.face_in_frame_pct}%`)
  return bits.join(", ")
}

/** Plain-text transcript used as context for the post-feedback chat. */
export function sessionTranscript(session: SessionRow, turns: TurnRow[]): string {
  const lines: string[] = [
    `Exam mode: ${session.mode}. Difficulty: ${session.difficulty}. Persona: ${session.persona}. Practice mode used: ${session.practice_mode}. Language: ${session.language}.`,
  ]
  const answered = turns.filter((t) => t.answer && t.scores_json).sort((a, b) => a.idx - b.idx)
  answered.forEach((t, i) => {
    const s = t.scores_json!
    lines.push(
      `--- Turn ${i + 1}${t.retry_of ? " (RETRY of an earlier attempt)" : ""}${t.is_followup ? " (follow-up)" : ""} [${STAGE_LABELS[t.stage ?? ""] ?? t.stage ?? "question"}]`,
      `Question: ${t.question}`,
      `Answer: ${t.answer}`,
      `Scores (1-5): clarity ${s.clarity}, structure ${s.structure}, relevance ${s.relevance}`,
      `Examiner comment: ${s.comment}`,
      `Stronger answer outline: ${s.better_outline.join(" | ")}`,
      `Delivery: ${metricsLine(t) || "n/a"}`
    )
  })
  return lines.join("\n")
}

/** Markdown "question bank" export for revision. */
export function questionBankMarkdown(session: SessionRow, profile: ProjectProfile | null, turns: TurnRow[]): string {
  const date = new Date(session.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
  const out: string[] = [
    `# Question bank: ${profile?.title ?? "Practice session"}`,
    "",
    `_Practice session on ${date} (${session.mode.toUpperCase()}, ${session.difficulty}). Practice feedback only, not a grade prediction._`,
    "",
  ]

  const used = effectiveTurns(turns)
  const main = flowTurns(turns)
  main.forEach((t, i) => {
    const best = used.find((u) => u.id === t.id || u.retry_of === t.id) ?? t
    out.push(`## ${i + 1}. ${t.question}`, "")
    out.push(`*${STAGE_LABELS[t.stage ?? ""] ?? t.stage ?? "Question"}${t.is_followup ? " (follow-up)" : ""}*`, "")
    if (best.scores_json) {
      const s = best.scores_json
      out.push(`**Your scores:** clarity ${s.clarity}/5, structure ${s.structure}/5, relevance ${s.relevance}/5`, "")
      out.push(`**Examiner comment:** ${s.comment}`, "")
      out.push("**Outline for a stronger answer:**", ...s.better_outline.map((p) => `- ${p}`), "")
    } else {
      out.push("_Not answered in this session._", "")
    }
  })
  return out.join("\n")
}
