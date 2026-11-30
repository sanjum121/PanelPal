import type { SupabaseClient } from "@supabase/supabase-js"
import { ApiError, dbError } from "@/lib/api"
import { ProjectProfileSchema, type ProjectProfile } from "@/lib/schemas"
import type { SessionRow, TurnRow } from "@/lib/types"

/** Load a session the user owns (RLS + explicit check). 404 if missing or not theirs. */
export async function loadSession(supabase: SupabaseClient, sessionId: string, userId: string): Promise<SessionRow> {
  const { data, error } = await supabase.from("sessions").select("*").eq("id", sessionId).eq("user_id", userId).maybeSingle()
  if (error) throw dbError(error)
  if (!data) throw new ApiError(404, "Session not found.", "not_found")
  return data as SessionRow
}

export async function loadTurns(supabase: SupabaseClient, sessionId: string): Promise<TurnRow[]> {
  const { data, error } = await supabase.from("turns").select("*").eq("session_id", sessionId).order("idx", { ascending: true })
  if (error) throw dbError(error)
  return (data ?? []) as TurnRow[]
}

export async function loadProfile(supabase: SupabaseClient, projectId: string | null, userId: string): Promise<ProjectProfile> {
  if (!projectId) throw new ApiError(404, "This session's project no longer exists.", "not_found")
  const { data, error } = await supabase.from("projects").select("profile_json").eq("id", projectId).eq("user_id", userId).maybeSingle()
  if (error) throw dbError(error)
  if (!data) throw new ApiError(404, "Project not found.", "not_found")
  const parsed = ProjectProfileSchema.safeParse(data.profile_json)
  if (!parsed.success) throw new ApiError(500, "The saved project profile is invalid. Please edit and re-save it.", "bad_profile")
  return parsed.data
}
