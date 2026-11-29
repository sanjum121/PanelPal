import { NextResponse } from "next/server"
import { dbError, errorResponse, parseBody, requireUser } from "@/lib/api"
import { loadSession } from "@/lib/server-data"
import { FeedbackSchema } from "@/lib/schemas"

export const runtime = "nodejs"

/** POST {sessionId, useful, comment?}: the one-question "Was this useful?" form. */
export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser()
    const input = await parseBody(request, FeedbackSchema)
    await loadSession(supabase, input.sessionId, user.id)
    const { error } = await supabase
      .from("feedback")
      .upsert({ user_id: user.id, session_id: input.sessionId, useful: input.useful, comment: input.comment || null }, { onConflict: "user_id,session_id" })
    if (error) throw dbError(error)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
