import "server-only"
import { createClient } from "@supabase/supabase-js"
import { SUPABASE_URL, serverEnv } from "@/lib/env"

/**
 * Service-role client. BYPASSES Row Level Security, so it is only used for:
 *  - the usage/rate-limit counters (users must not be able to edit them), and
 *  - reading a publicly shared, scores-only summary by its secret token.
 * Never import this from client code.
 */
export function createAdminClient() {
  const key = serverEnv("SUPABASE_SERVICE_ROLE_KEY")
  if (!SUPABASE_URL || !key) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured.")
  }
  return createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } })
}
