import { NextResponse } from "next/server"
import { ApiError, dbError, errorResponse, parseBody, requireUser } from "@/lib/api"
import { effectiveTurns, overallScores } from "@/lib/flow"
import { LLMError, callLLMJson } from "@/lib/llm"
import { SUMMARY_SYSTEM, STAGE_LABELS, buildSummaryUser } from "@/lib/prompts"
import { consume } from "@/lib/ratelimit"
import { SummaryLLMSchema, SummaryRequestSchema, type Summary } from "@/lib/schemas"
import { loadSession, loadTurns } from "@/lib/server-data"
import type { TurnRow } from "@/lib/types"

export const runtime = "nodejs"
export const maxDuration = 60

/** Rule-based summary used only when the AI is unavailable (e.g. daily quota reached), so a session can always be completed. */
function fallbackSummary(used: TurnRow[]): { strengths: string[]; improvements: string[]; practice_plan: string[] } {
  const avg = (t: TurnRow) => ((t.scores_json?.clarity ?? 0) + (t.scores_json?.structure ?? 0) + (t.scores_json?.relevance ?? 0)) / 3
  const sorted = [...used].sort((a, b) => avg(b) - avg(a))
  const label = (t: TurnRow) => STAGE_LABELS[t.stage ?? ""] ?? "a question"
  const strengths = sorted.slice(0, 3).map((t) => `Your answer on "${label(t)}" scored best (${avg(t).toFixed(1)}/5). ${t.scores_json?.comment ?? ""}`.trim())
  const weakest = sorted.slice(-3).reverse()
  const improvements = weakest.map((t) => `Revisit "${label(t)}" (${avg(t).toFixed(1)}/5): ${t.scores_json?.better_outline?.[0] ?? "add a clear claim, reasoning and an example."}`)
  return {
    strengths: strengths.length ? strengths : ["You completed the session. That's the hardest part."],
    improvements: improvements.length ? improvements : ["Answer more questions to get specific suggestions."],
    practice_plan: [
      "Re-answer your lowest-scoring question out loud using the suggested outline.",
      "Practise opening each answer with a one-sentence claim, then reasoning, then an example from your project.",
      "Run another session in a stricter difficulty or with the Skeptic persona.",
    ],
  }
}

/** POST {sessionId, force?} -> completes the session and returns/saves the summary (cached once generated). */
export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser()
    const { sessionId, force } = await parseBody(request, SummaryRequestSchema)
    const session = await loadSession(supabase, sessionId, user.id)

    if (session.summary_json && !force) {
      if (!session.completed_at) {
        await supabase.from("sessions").update({ completed_at: new Date().toISOString() }).eq("id", sessionId).eq("user_id", user.id)
      }
      return NextResponse.json(session.summary_json)
    }

    const turns = await loadTurns(supabase, sessionId)
    const used = effectiveTurns(turns)
    if (used.length === 0) throw new ApiError(400, "Answer at least one question before finishing the session.", "no_answers")

    // Scores are computed here from stored evaluations, never by the LLM and never from the client.
    const { clarity, structure, relevance, answered } = overallScores(turns)

    let text: { strengths: string[]; improvements: string[]; practice_plan: string[] }
    let fallback = false
    try {
      await consume(supabase, user.id, "llm")
      text = await callLLMJson({
        system: SUMMARY_SYSTEM,
        messages: [
          {
            role: "user",
            content: buildSummaryUser(
              used.map((t) => ({
                stage: t.stage,
                question: t.question,
                answer: t.answer,
                clarity: t.scores_json!.clarity,
                structure: t.scores_json!.structure,
                relevance: t.scores_json!.relevance,
                comment: t.scores_json!.comment,
              }))
            ),
          },
        ],
        schema: SummaryLLMSchema,
        temperature: 0.4,
        maxTokens: 1300,
      })
    } catch (e) {
      if (e instanceof LLMError || (e instanceof ApiError && e.status === 429)) {
        console.warn("[summary] AI unavailable, using rule-based summary:", e.message)
        text = fallbackSummary(used)
        fallback = true
      } else {
        throw e
      }
    }

    const summary: Summary = {
      overall: { clarity, structure, relevance },
      ...text,
      answered,
      generated_at: new Date().toISOString(),
      ...(fallback ? { fallback: true } : {}),
    }

    const { error } = await supabase
      .from("sessions")
      .update({ summary_json: summary, completed_at: session.completed_at ?? new Date().toISOString() })
      .eq("id", sessionId)
      .eq("user_id", user.id)
    if (error) throw dbError(error)

    return NextResponse.json(summary)
  } catch (e) {
    return errorResponse(e)
  }
}
