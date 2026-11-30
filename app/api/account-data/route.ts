import { NextResponse } from "next/server"
import { dbError, errorResponse, requireUser } from "@/lib/api"

export const runtime = "nodejs"

/** DELETE all of the SIGNED-IN user's projects, sessions, turns, chats and feedback. */
export async function DELETE() {
  try {
    const { supabase, user } = await requireUser()
    // Sessions first (turns/chat cascade), then projects, then feedback. Always scoped to this user.
    for (const table of ["sessions", "projects", "feedback"] as const) {
      const { error } = await supabase.from(table).delete().eq("user_id", user.id)
      if (error) throw dbError(error)
    }
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
