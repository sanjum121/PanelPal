import { test } from "node:test"
import assert from "node:assert/strict"
import type { SupabaseClient } from "@supabase/supabase-js"
import { consume } from "../../lib/ratelimit"
import { ApiError } from "../../lib/api"

/** Fake Supabase client exposing only rpc(), enough to exercise the no-service-role-key path. */
const fake = (result: { data: unknown; error: { code: string; message: string } | null }) =>
  ({ rpc: async () => result }) as unknown as SupabaseClient

// The user's real setup: no SUPABASE_SERVICE_ROLE_KEY at all.
delete process.env.SUPABASE_SERVICE_ROLE_KEY

test("allowed by the database function -> resolves (no service-role key needed)", async () => {
  await consume(fake({ data: true, error: null }), "u1", "sessions")
  await consume(fake({ data: true, error: null }), "u1", "llm")
})

test("limit reached -> friendly 429 for sessions and llm", async () => {
  await assert.rejects(consume(fake({ data: false, error: null }), "u1", "sessions"), (e: unknown) => e instanceof ApiError && e.status === 429 && e.code === "limit_sessions")
  await assert.rejects(consume(fake({ data: false, error: null }), "u1", "llm"), (e: unknown) => e instanceof ApiError && e.status === 429 && e.code === "limit_llm")
})

test("function not installed yet + no service key -> request is ALLOWED, never a 500", async () => {
  await consume(fake({ data: null, error: { code: "PGRST202", message: "function not found" } }), "u1", "sessions")
})
