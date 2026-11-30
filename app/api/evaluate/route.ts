import { NextResponse } from "next/server"
import { ApiError, dbError, errorResponse, parseBody, requireUser } from "@/lib/api"
import { decideFollowup, flowTurns, trailingFollowups } from "@/lib/flow"
import { callLLMJson } from "@/lib/llm"
import { buildMetrics } from "@/lib/metrics"
import { EVALUATION_SYSTEM, buildEvaluationUser } from "@/lib/prompts"
import { consume } from "@/lib/ratelimit"
import { AnswerSubmissionSchema, EvaluationSchema } from "@/lib/schemas"
import { loadProfile, loadSession, loadTurns } from "@/lib/server-data"
import type { StoredEvaluation } from "@/lib/types"

export const runtime = "nodejs"
export const maxDuration = 60

/**
 * POST {turnId, answer, metrics, video_metrics?} -> evaluation.
 * The server (never the client) computes counts/rates, scores the answer, applies the
 * difficulty-based follow-up rule and the 2-follow-up cap, then saves everything on the turn.
 */
export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser()
    const body = await parseBody(request, AnswerSubmissionSchema)

    const { data: turn, error: tErr } = await supabase.from("turns").select("*").eq("id", body.turnId).maybeSingle()
    if (tErr) throw dbError(tErr)
    if (!turn) throw new ApiError(404, "Question not found.", "not_found")
    if (turn.answer != null) throw new ApiError(409, "This question has already been answered.", "already_answered")

    const session = await loadSession(supabase, turn.session_id, user.id)
    const profile = await loadProfile(supabase, session.project_id, user.id)
    const turns = await loadTurns(supabase, session.id)

    // Only metrics that apply to the practice mode actually used are kept.
    const metrics = buildMetrics(body.answer, session.practice_mode, body.metrics)
    const video = session.practice_mode === "video" ? (body.video_metrics ?? null) : null

    await consume(supabase, user.id, "llm")
    const raw = await callLLMJson({
      system: EVALUATION_SYSTEM,
      messages: [
        {
          role: "user",
          content: buildEvaluationUser({
            profile,
            question: turn.question,
            answer: body.answer,
            practiceMode: session.practice_mode,
            language: session.language,
            mode: session.mode,
            difficulty: session.difficulty,
          }),
        },
      ],
      schema: EvaluationSchema,
      temperature: 0.2,
      maxTokens: 1200,
    })

    // Follow-up decision: retries never trigger follow-ups; otherwise difficulty rule + cap of 2.
    let needsFollowup = false
    if (!turn.retry_of) {
      const upToHere = flowTurns(turns).filter((t) => t.idx <= turn.idx)
      needsFollowup = decideFollowup(raw, session.difficulty, trailingFollowups(upToHere))
    }

    const evaluation: StoredEvaluation = { ...raw, needs_followup: needsFollowup }

    const { data: saved, error: uErr } = await supabase
      .from("turns")
      .update({ answer: body.answer, scores_json: evaluation, metrics_json: metrics, video_metrics_json: video })
      .eq("id", turn.id)
      .is("answer", null) // guards against a double submit overwriting the first evaluation
      .select("id")
      .maybeSingle()
    if (uErr) throw dbError(uErr)
    if (!saved) throw new ApiError(409, "This question has already been answered.", "already_answered")

    // For retries, also return the earlier attempt so the UI can show the improvement.
    let previous: StoredEvaluation | null = null
    if (turn.retry_of) {
      const earlier = turns
        .filter((t) => (t.id === turn.retry_of || t.retry_of === turn.retry_of) && t.id !== turn.id && t.scores_json)
        .sort((a, b) => b.idx - a.idx)[0]
      previous = earlier?.scores_json ?? null
    }

    return NextResponse.json({ evaluation, needs_followup: needsFollowup, metrics, video_metrics: video, previous })
  } catch (e) {
    return errorResponse(e)
  }
}
