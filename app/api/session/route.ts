import { NextResponse } from "next/server"
import { ApiError, dbError, errorResponse, parseBody, requireUser } from "@/lib/api"
import { consume } from "@/lib/ratelimit"
import { SessionCreateSchema } from "@/lib/schemas"

export const runtime = "nodejs"

/** POST -> create a session after checking project ownership and the daily session limit. */
export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser()
    const input = await parseBody(request, SessionCreateSchema)

    const { data: project, error: pErr } = await supabase
      .from("projects")
      .select("id")
      .eq("id", input.projectId)
      .eq("user_id", user.id)
      .maybeSingle()
    if (pErr) throw dbError(pErr)
    if (!project) throw new ApiError(404, "Project not found.", "not_found")

    await consume(supabase, user.id, "sessions")

    const { data, error } = await supabase
      .from("sessions")
      .insert({
        user_id: user.id,
        project_id: input.projectId,
        mode: input.mode,
        difficulty: input.difficulty,
        persona: input.persona,
        language: input.language,
        practice_mode: input.practice_mode,
        requested_practice_mode: input.practice_mode,
        confidence_before: input.confidence_before,
        context_text: input.context_text || null,
      })
      .select("id")
      .single()
    if (error) throw dbError(error)

    return NextResponse.json({ id: data.id }, { status: 201 })
  } catch (e) {
    return errorResponse(e)
  }
}
