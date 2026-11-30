import { randomBytes } from "node:crypto"
import { NextResponse } from "next/server"
import { ApiError, dbError, errorResponse, parseBody, requireUser } from "@/lib/api"
import { loadSession } from "@/lib/server-data"
import { SessionPatchSchema } from "@/lib/schemas"
import { PRACTICE_MODE_RANK } from "@/lib/types"

export const runtime = "nodejs"

/**
 * PATCH {practice_mode?, confidence_after?, share?}
 *  - practice_mode may only move DOWN (video -> voice -> text): graceful downgrade when camera/mic fails
 *  - share=true creates a revocable public, scores-only link; share=false revokes it
 */
export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { supabase, user } = await requireUser()
    const { id } = await ctx.params
    const patch = await parseBody(request, SessionPatchSchema)
    const session = await loadSession(supabase, id, user.id)

    const update: Record<string, unknown> = {}

    if (patch.practice_mode) {
      if (PRACTICE_MODE_RANK[patch.practice_mode] > PRACTICE_MODE_RANK[session.practice_mode]) {
        throw new ApiError(400, "A session can only switch to a simpler practice mode, not a richer one.", "bad_mode")
      }
      update.practice_mode = patch.practice_mode
    }
    if (patch.confidence_after !== undefined) update.confidence_after = patch.confidence_after
    if (patch.share !== undefined) {
      update.share_token = patch.share ? (session.share_token ?? randomBytes(18).toString("base64url")) : null
    }

    const { data, error } = await supabase
      .from("sessions")
      .update(update)
      .eq("id", id)
      .eq("user_id", user.id)
      .select("practice_mode, confidence_after, share_token")
      .single()
    if (error) throw dbError(error)
    return NextResponse.json(data)
  } catch (e) {
    return errorResponse(e)
  }
}

/** DELETE one session (turns and chat cascade). */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { supabase, user } = await requireUser()
    const { id } = await ctx.params
    const { error } = await supabase.from("sessions").delete().eq("id", id).eq("user_id", user.id)
    if (error) throw dbError(error)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
