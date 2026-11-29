/**
 * Environment helpers.
 *
 * .env files edited on Windows can contain CRLF line endings and inline
 * "# comments" after values (as in .env.example). Some loaders keep those as part of
 * the value, which silently breaks API keys and model names, so every value is
 * sanitised here before use.
 */
export function clean(value: string | undefined | null): string {
  if (!value) return ""
  return value
    .replace(/\r/g, "")
    .replace(/\s+#.*$/, "") // inline comment
    .trim()
    .replace(/^["']|["']$/g, "")
    .trim()
}

export function serverEnv(name: string): string {
  return clean(process.env[name])
}

export function intEnv(name: string, fallback: number): number {
  const n = parseInt(serverEnv(name), 10)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

// NEXT_PUBLIC_* must be referenced literally so Next.js can inline them in the browser bundle.
export const SUPABASE_URL = clean(process.env.NEXT_PUBLIC_SUPABASE_URL)
export const SUPABASE_ANON_KEY = clean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
export const SITE_URL = clean(process.env.NEXT_PUBLIC_SITE_URL) || "http://localhost:3000"

export const limits = {
  dailySessions: () => intEnv("DAILY_SESSION_LIMIT", 5),
  dailyLlmCalls: () => intEnv("DAILY_LLM_CALL_LIMIT", 200),
  maxQuestions: () => Math.min(intEnv("MAX_QUESTIONS_PER_SESSION", 8), 12),
}
