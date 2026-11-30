import { NextResponse } from "next/server"
import { errorResponse, parseBody, requireUser } from "@/lib/api"
import { callLLMText } from "@/lib/llm"
import { buildTransliterateUser, TRANSLITERATE_SYSTEM } from "@/lib/prompts"
import { consume } from "@/lib/ratelimit"
import { TransliterateRequestSchema } from "@/lib/schemas"
import { tidyRomanReply } from "@/lib/translit"

export const runtime = "nodejs"
export const maxDuration = 30

/**
 * POST {text, hint?} -> {text}. Turns the Urdu-script text the browser's Urdu recogniser produced into clean Roman Urdu,
 * restoring English words to their real spelling. Called once per recording (when the student presses Stop).
 * If anything goes wrong the browser keeps its instant rule-based Roman Urdu, so this can never lose an answer.
 */
export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser()
    const { text, hint } = await parseBody(request, TransliterateRequestSchema)
    await consume(supabase, user.id, "llm")
    const reply = await callLLMText({
      system: TRANSLITERATE_SYSTEM,
      messages: [{ role: "user", content: buildTransliterateUser(text, hint) }],
      temperature: 0.1,
      maxTokens: 1500,
      timeoutMs: 20000,
    })
    return NextResponse.json({ text: tidyRomanReply(reply, text) })
  } catch (e) {
    return errorResponse(e)
  }
}
