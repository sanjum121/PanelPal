import { NextResponse } from "next/server"
import { ApiError, dbError, errorResponse, parseBody, requireUser } from "@/lib/api"
import { callLLMText } from "@/lib/llm"
import { buildChatSystem } from "@/lib/prompts"
import { consume } from "@/lib/ratelimit"
import { ChatRequestSchema } from "@/lib/schemas"
import { loadSession, loadTurns } from "@/lib/server-data"
import { sessionTranscript } from "@/lib/transcript"

export const runtime = "nodejs"
export const maxDuration = 60

/** Maximum student messages per session (server-enforced). */
export const CHAT_LIMIT = 10

/** GET ?sessionId=... -> saved conversation + how many questions are left. */
export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireUser()
    const sessionId = new URL(request.url).searchParams.get("sessionId") ?? ""
    await loadSession(supabase, sessionId, user.id)
    const { data, error } = await supabase
      .from("chat_messages")
      .select("id, role, content, created_at")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: true })
    if (error) throw dbError(error)
    const used = (data ?? []).filter((m) => m.role === "user").length
    return NextResponse.json({ messages: data ?? [], remaining: Math.max(0, CHAT_LIMIT - used), limit: CHAT_LIMIT })
  } catch (e) {
    return errorResponse(e)
  }
}

/** POST {sessionId, message} -> {reply, remaining}. Context = this session's transcript + scores. */
export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser()
    const { sessionId, message } = await parseBody(request, ChatRequestSchema)
    const session = await loadSession(supabase, sessionId, user.id)

    const { data: history, error: hErr } = await supabase
      .from("chat_messages")
      .select("role, content")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: true })
    if (hErr) throw dbError(hErr)

    const usedQuestions = (history ?? []).filter((m) => m.role === "user").length
    if (usedQuestions >= CHAT_LIMIT) {
      throw new ApiError(429, `You've used all ${CHAT_LIMIT} questions for this session's chat. Start a new session to keep practising!`, "chat_limit")
    }

    const turns = await loadTurns(supabase, sessionId)
    const transcript = sessionTranscript(session, turns)

    await consume(supabase, user.id, "llm")
    const reply = await callLLMText({
      system: buildChatSystem(transcript),
      messages: [
        ...(history ?? []).slice(-6).map((m) => ({ role: m.role as "user" | "assistant", content: m.content.slice(0, 1500) })),
        { role: "user", content: message },
      ],
      temperature: 0.4,
      maxTokens: 700,
    })

    const { error: iErr } = await supabase.from("chat_messages").insert([
      { session_id: sessionId, user_id: user.id, role: "user", content: message },
      { session_id: sessionId, user_id: user.id, role: "assistant", content: reply },
    ])
    if (iErr) throw dbError(iErr)

    return NextResponse.json({ reply, remaining: CHAT_LIMIT - usedQuestions - 1 })
  } catch (e) {
    return errorResponse(e)
  }
}
