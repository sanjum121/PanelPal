import { ApiError } from "@/lib/api"
import { limits } from "@/lib/env"
import { createAdminClient } from "@/lib/supabase/admin"

type Kind = "sessions" | "llm"

interface UsageRow {
  sessions_started: number
  llm_calls: number
}

function today(): string {
  return new Date().toISOString().slice(0, 10) // UTC day, matches `current_date` in Postgres
}

async function readUsage(userId: string): Promise<UsageRow> {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from("usage")
    .select("sessions_started, llm_calls")
    .eq("user_id", userId)
    .eq("day", today())
    .maybeSingle()
  if (error) {
    console.error("[ratelimit] read failed", error)
    throw new ApiError(500, "Could not check your daily limit. Please try again.", "ratelimit")
  }
  return { sessions_started: data?.sessions_started ?? 0, llm_calls: data?.llm_calls ?? 0 }
}

async function writeUsage(userId: string, row: UsageRow) {
  const admin = createAdminClient()
  const { error } = await admin
    .from("usage")
    .upsert({ user_id: userId, day: today(), ...row }, { onConflict: "user_id,day" })
  if (error) console.error("[ratelimit] write failed", error)
}

/**
 * Check the per-user daily limit and, if allowed, count this action.
 * Throws a friendly 429 ApiError when the limit is reached.
 */
export async function consume(userId: string, kind: Kind): Promise<void> {
  const usage = await readUsage(userId)

  if (kind === "sessions") {
    const limit = limits.dailySessions()
    if (usage.sessions_started >= limit) {
      throw new ApiError(
        429,
        `You've used all ${limit} practice sessions for today. Great effort! Your limit resets at midnight UTC. You can still review past sessions and your dashboard.`,
        "limit_sessions"
      )
    }
    await writeUsage(userId, { ...usage, sessions_started: usage.sessions_started + 1 })
    return
  }

  const limit = limits.dailyLlmCalls()
  if (usage.llm_calls >= limit) {
    throw new ApiError(
      429,
      "The AI examiner is resting for today (daily usage limit reached). Please come back tomorrow.",
      "limit_llm"
    )
  }
  await writeUsage(userId, { ...usage, llm_calls: usage.llm_calls + 1 })
}
