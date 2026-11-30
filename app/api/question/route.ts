import { NextResponse } from "next/server"
import { ApiError, dbError, errorResponse, parseBody, requireUser } from "@/lib/api"
import { limits } from "@/lib/env"
import { flowTurns, nextAction, type FlowTurn } from "@/lib/flow"
import { callLLMJson } from "@/lib/llm"
import { buildQuestionSystem, buildQuestionUser, stagesFor } from "@/lib/prompts"
import { consume } from "@/lib/ratelimit"
import { QuestionLLMSchema, QuestionRequestSchema } from "@/lib/schemas"
import { loadProfile, loadSession, loadTurns } from "@/lib/server-data"
import type { TurnRow } from "@/lib/types"

export const runtime = "nodejs"
export const maxDuration = 60

function payload(turn: Pick<TurnRow, "id" | "question" | "stage" | "is_followup" | "retry_of">, number: number, total: number) {
  return {
    done: false as const,
    turnId: turn.id,
    question: turn.question,
    stage: turn.stage,
    isFollowup: turn.is_followup,
    retryOf: turn.retry_of,
    number,
    total,
  }
}

/**
 * POST {sessionId, retryTurnId?} -> the next question to ask.
 * The next step is derived purely from the saved turns, so refreshing the page can never skip,
 * duplicate, or exceed the cap of MAX_QUESTIONS_PER_SESSION main questions (enforced here, server-side).
 */
export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser()
    const { sessionId, retryTurnId } = await parseBody(request, QuestionRequestSchema)
    const session = await loadSession(supabase, sessionId, user.id)
    const turns = await loadTurns(supabase, sessionId)
    const maxQ = limits.maxQuestions()
    const total = stagesFor(session.mode, maxQ).length
    const nextIdx = (turns.at(-1)?.idx ?? 0) + 1

    /* ---- "Retry this question": same question again, original attempt is kept ---- */
    if (retryTurnId) {
      const original = turns.find((t) => t.id === retryTurnId)
      if (!original || !original.answer) throw new ApiError(400, "You can only retry a question you've answered.", "bad_retry")
      const rootId = original.retry_of ?? original.id
      const { data, error } = await supabase
        .from("turns")
        .insert({
          session_id: sessionId,
          idx: nextIdx,
          stage: original.stage,
          is_followup: original.is_followup,
          question: original.question,
          retry_of: rootId,
        })
        .select("id, question, stage, is_followup, retry_of")
        .single()
      if (error) throw dbError(error)
      const flow = flowTurns(turns)
      const root = flow.find((t) => t.id === rootId)
      const number = flow.filter((t) => !t.is_followup && (root ? t.idx <= root.idx : true)).length
      return NextResponse.json(payload(data as TurnRow, number, total))
    }

    /* ---- normal flow ---- */
    const action = nextAction(turns as FlowTurn[], session.mode, maxQ)

    if (action.type === "done") return NextResponse.json({ done: true, total: action.total })

    if (action.type === "resume") {
      const flow = flowTurns(turns)
      return NextResponse.json(payload(action.turn as TurnRow, flow.filter((t) => !t.is_followup).length, total))
    }

    const profile = await loadProfile(supabase, session.project_id, user.id)
    const flow = flowTurns(turns)
    const parent = action.type === "followup" ? action.parent : null

    await consume(supabase, user.id, "llm")
    const { question } = await callLLMJson({
      system: buildQuestionSystem(session),
      messages: [
        {
          role: "user",
          content: buildQuestionUser({
            profile,
            mode: session.mode,
            difficulty: session.difficulty,
            persona: session.persona,
            language: session.language,
            stage: action.stage,
            previousQuestions: flow.map((t) => t.question),
            contextText: session.context_text,
            followup: parent
              ? { question: parent.question, answer: parent.answer ?? "", reason: parent.scores_json?.followup_reason || "The answer was vague or unsupported." }
              : undefined,
          }),
        },
      ],
      schema: QuestionLLMSchema,
      temperature: 0.7,
      maxTokens: 500,
    })

    const { data, error } = await supabase
      .from("turns")
      .insert({
        session_id: sessionId,
        idx: nextIdx,
        stage: action.stage,
        is_followup: action.type === "followup",
        question,
      })
      .select("id, question, stage, is_followup, retry_of")
      .single()

    if (error) {
      // A concurrent request (double-click / two tabs) already created this turn: return it instead.
      if (error.code === "23505") {
        const fresh = await loadTurns(supabase, sessionId)
        const again = nextAction(fresh as FlowTurn[], session.mode, maxQ)
        if (again.type === "resume") {
          return NextResponse.json(payload(again.turn as TurnRow, flowTurns(fresh).filter((t) => !t.is_followup).length, total))
        }
      }
      throw dbError(error)
    }

    const mainCount = flow.filter((t) => !t.is_followup).length + (action.type === "main" ? 1 : 0)
    return NextResponse.json(payload(data as TurnRow, mainCount, total))
  } catch (e) {
    return errorResponse(e)
  }
}
