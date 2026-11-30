import { stagesFor } from "@/lib/prompts"
import type { Difficulty, ExamMode, StoredEvaluation, TurnRow } from "@/lib/types"

export const MAX_FOLLOWUPS = 2

export type FlowTurn = Pick<
  TurnRow,
  "id" | "idx" | "stage" | "is_followup" | "retry_of" | "question" | "answer" | "scores_json"
>

/** Turns that form the main interview flow (retries are side attempts and are ignored here). */
export function flowTurns<T extends Pick<FlowTurn, "idx" | "retry_of">>(turns: T[]): T[] {
  return turns.filter((t) => !t.retry_of).sort((a, b) => a.idx - b.idx)
}

/** How many follow-ups in a row end at (and include) the given position of the flow. */
export function trailingFollowups(turns: Pick<FlowTurn, "is_followup">[]): number {
  let n = 0
  for (let i = turns.length - 1; i >= 0; i--) {
    if (turns[i].is_followup) n++
    else break
  }
  return n
}

export function averageOf(e: Pick<StoredEvaluation, "clarity" | "structure" | "relevance">): number {
  return (e.clarity + e.structure + e.relevance) / 3
}

/**
 * Final follow-up decision, applying the difficulty threshold and the cap of 2 per question.
 *  - friendly: only follow up when the model asks AND the answer is genuinely weak (min score <= 2)
 *  - standard: follow up when the model asks
 *  - strict:   follow up when the model asks, or when the average is below 3.5
 */
export function decideFollowup(
  evaluation: Pick<StoredEvaluation, "clarity" | "structure" | "relevance" | "needs_followup">,
  difficulty: Difficulty,
  followupsSoFar: number
): boolean {
  if (followupsSoFar >= MAX_FOLLOWUPS) return false
  const min = Math.min(evaluation.clarity, evaluation.structure, evaluation.relevance)
  switch (difficulty) {
    case "friendly":
      return evaluation.needs_followup && min <= 2
    case "strict":
      return evaluation.needs_followup || averageOf(evaluation) < 3.5
    default:
      return evaluation.needs_followup
  }
}

export type NextAction =
  | { type: "resume"; turn: FlowTurn }
  | { type: "followup"; stage: string; parent: FlowTurn }
  | { type: "main"; stage: string; number: number; total: number }
  | { type: "done"; total: number }

/**
 * Decide what the examiner does next, purely from the saved turns.
 * Making this a pure function of the DB state means a page refresh or double click can never
 * skip a question, duplicate one, or exceed the server-side cap.
 */
export function nextAction(allTurns: FlowTurn[], mode: ExamMode, maxQuestions: number): NextAction {
  const stages = stagesFor(mode, maxQuestions)
  const flow = flowTurns(allTurns)
  const last = flow[flow.length - 1]

  // 1. An unanswered question is already waiting: hand it back instead of creating another.
  if (last && last.answer == null) return { type: "resume", turn: last }

  const mainCount = flow.filter((t) => !t.is_followup).length

  // 2. The last answer needs a follow-up (decision was stored by /api/evaluate).
  if (last && last.scores_json?.needs_followup && trailingFollowups(flow) < MAX_FOLLOWUPS) {
    return { type: "followup", stage: last.stage ?? stages[Math.max(0, mainCount - 1)], parent: last }
  }

  // 3. Next main question, or finish.
  if (mainCount >= stages.length) return { type: "done", total: stages.length }
  return { type: "main", stage: stages[mainCount], number: mainCount + 1, total: stages.length }
}

/**
 * One turn per question for summaries: the latest answered attempt wins, so a retry
 * replaces the original in the overall scores.
 */
export function effectiveTurns<T extends FlowTurn>(turns: T[]): T[] {
  const answered = turns.filter((t) => t.answer && t.scores_json)
  const originals = flowTurns(answered)
  return originals.map((orig) => {
    const retries = answered.filter((t) => t.retry_of === orig.id).sort((a, b) => b.idx - a.idx)
    return retries[0] ?? orig
  })
}

export function overallScores(turns: FlowTurn[]) {
  const used = effectiveTurns(turns)
  if (!used.length) return { clarity: 0, structure: 0, relevance: 0, answered: 0 }
  const avg = (k: "clarity" | "structure" | "relevance") =>
    Math.round((used.reduce((a, t) => a + (t.scores_json?.[k] ?? 0), 0) / used.length) * 10) / 10
  return { clarity: avg("clarity"), structure: avg("structure"), relevance: avg("relevance"), answered: used.length }
}
