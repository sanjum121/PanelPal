import type { SupabaseClient } from "@supabase/supabase-js"
import { ApiError } from "@/lib/api"
import { limits, serverEnv } from "@/lib/env"
import { createAdminClient } from "@/lib/supabase/admin"

type Kind = "sessions" | "llm"

const sessionLimitError = (limit: number) =>
  new ApiError(
    429,
    `You've used all ${limit} practice sessions for today. Great effort! Your limit resets at midnight UTC. You can still review past sessions and your dashboard.`,
    "limit_sessions"
  )

const llmLimitError = () =>
  new ApiError(429, "The AI examiner is resting for today (daily usage limit reached). Please come back tomorrow.", "limit_llm")

let warned = false
const warnOnce = (msg: string) => {
  if (!warned) console.warn(msg)
  warned = true
}

/**
 * Preferred path: a SECURITY DEFINER database function (`consume_usage`) called as the signed-in
 * user. It can only touch that user's own counter, and the hard cap lives in the database, so no
 * service-role key is needed. Returns null when the function isn't installed yet.
 */
async function viaDatabaseFunction(supabase: SupabaseClient, kind: Kind, limit: number): Promise<boolean | null> {
  const { data, error } = await supabase.rpc("consume_usage", { p_kind: kind, p_limit: limit })
  if (error) {
    warnOnce(`[ratelimit] consume_usage() unavailable (${error.code}: ${error.message}). Re-run supabase/schema.sql to enable rate limiting.`)
    return null
  }
  return data === true
}

/** Fallback path when the service-role key is configured (older setup). */
async function viaServiceRole(userId: string, kind: Kind, limit: number): Promise<boolean | null> {
  if (!serverEnv("SUPABASE_SERVICE_ROLE_KEY")) return null
  try {
    const admin = createAdminClient()
    const day = new Date().toISOString().slice(0, 10)
    const { data, error } = await admin.from("usage").select("sessions_started, llm_calls").eq("user_id", userId).eq("day", day).maybeSingle()
    if (error) throw error
    const sessions = data?.sessions_started ?? 0
    const llm = data?.llm_calls ?? 0
    if ((kind === "sessions" ? sessions : llm) >= limit) return false
    const { error: wErr } = await admin
      .from("usage")
      .upsert({ user_id: userId, day, sessions_started: sessions + (kind === "sessions" ? 1 : 0), llm_calls: llm + (kind === "llm" ? 1 : 0) }, { onConflict: "user_id,day" })
    if (wErr) throw wErr
    return true
  } catch (err) {
    warnOnce(`[ratelimit] service-role path failed: ${err instanceof Error ? err.message : String(err)}`)
    return null
  }
}

/**
 * Check the per-user daily limit and count this action. Throws a friendly 429 when the limit is reached.
 * Rate limiting must never take the whole app down: if neither mechanism is available it logs a
 * warning and allows the action.
 */
export async function consume(supabase: SupabaseClient, userId: string, kind: Kind): Promise<void> {
  const limit = kind === "sessions" ? limits.dailySessions() : limits.dailyLlmCalls()

  let allowed = await viaDatabaseFunction(supabase, kind, limit)
  if (allowed === null) allowed = await viaServiceRole(userId, kind, limit)
  if (allowed === null) {
    warnOnce("[ratelimit] no rate-limit backend available; allowing the request.")
    return
  }
  if (!allowed) throw kind === "sessions" ? sessionLimitError(limit) : llmLimitError()
}
