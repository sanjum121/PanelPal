import { NextResponse } from "next/server"
import { ApiError, dbError, errorResponse, parseBody, requireUser } from "@/lib/api"
import { ProjectSaveSchema } from "@/lib/schemas"

export const runtime = "nodejs"

/** POST {id?, profile} -> create or update the user's project (validated, length-capped). */
export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser()
    const { id, profile } = await parseBody(request, ProjectSaveSchema)

    if (id) {
      const { data, error } = await supabase
        .from("projects")
        .update({ title: profile.title, profile_json: profile, updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("user_id", user.id)
        .select("id")
        .maybeSingle()
      if (error) throw dbError(error)
      if (!data) throw new ApiError(404, "Project not found.", "not_found")
      return NextResponse.json({ id: data.id })
    }

    const { data, error } = await supabase
      .from("projects")
      .insert({ user_id: user.id, title: profile.title, profile_json: profile })
      .select("id")
      .single()
    if (error) throw dbError(error)
    return NextResponse.json({ id: data.id }, { status: 201 })
  } catch (e) {
    return errorResponse(e)
  }
}
