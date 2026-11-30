import { NextResponse } from "next/server"
import type { z } from "zod"
import { createClient } from "@/lib/supabase/server"
import { LLMError } from "@/lib/llm"

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string
  ) {
    super(message)
  }
}

interface DbErrorLike {
  message?: string
  code?: string
}

/** Turn a Supabase/PostgREST error into an ApiError with a helpful message. */
export function dbError(error: DbErrorLike | null | undefined, fallback = "Database error"): ApiError {
  console.error("[db]", error)
  const code = error?.code
  if (code === "42P01" || code === "PGRST205" || code === "42703" || code === "PGRST204") {
    return new ApiError(
      500,
      "The database schema is out of date. Run supabase/schema.sql in the Supabase SQL editor.",
      "schema"
    )
  }
  return new ApiError(500, fallback, "db")
}

export function errorResponse(e: unknown): NextResponse {
  if (e instanceof ApiError) {
    return NextResponse.json({ error: e.message, code: e.code }, { status: e.status })
  }
  if (e instanceof LLMError) {
    const status = e.kind === "config" ? 500 : 502
    console.error("[llm]", e.kind, e.message)
    // In development also return the technical reason so problems are easy to diagnose.
    const detail = process.env.NODE_ENV !== "production" ? e.message : undefined
    return NextResponse.json({ error: e.userMessage, code: e.kind, detail }, { status })
  }
  console.error("[api]", e)
  const detail = process.env.NODE_ENV !== "production" && e instanceof Error ? e.message : undefined
  return NextResponse.json({ error: "Something went wrong on our side. Please try again.", detail }, { status: 500 })
}

/** Resolve the signed-in user for a route handler; throws 401 otherwise. */
export async function requireUser() {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) {
    throw new ApiError(401, "Please sign in to continue.", "unauthorized")
  }
  return { supabase, user: data.user }
}

/** Parse + validate a JSON request body. */
export async function parseBody<T>(req: Request, schema: z.ZodType<T>): Promise<T> {
  let raw: unknown
  try {
    raw = await req.json()
  } catch {
    throw new ApiError(400, "Request body must be valid JSON.", "bad_json")
  }
  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    const where = first?.path?.length ? ` (${first.path.join(".")})` : ""
    throw new ApiError(400, `Invalid request${where}: ${first?.message ?? "bad input"}`, "validation")
  }
  return parsed.data
}
