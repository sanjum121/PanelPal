import { NextResponse } from "next/server"
import { dbError, errorResponse, requireUser } from "@/lib/api"

export const runtime = "nodejs"

/** DELETE a project (its sessions and turns cascade). */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { supabase, user } = await requireUser()
    const { id } = await ctx.params
    const { error } = await supabase.from("projects").delete().eq("id", id).eq("user_id", user.id)
    if (error) throw dbError(error)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
