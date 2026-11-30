import type { z } from "zod"
import { SITE_URL, serverEnv } from "@/lib/env"

/**
 * Provider-agnostic LLM wrapper (any OpenAI-compatible chat-completions API; OpenRouter by default).
 * Server-side only: the API key never reaches the browser.
 *
 *  - timeout + retry with backoff on 429/5xx/network errors
 *  - automatic fallback to LLM_FALLBACK_MODEL
 *  - JSON mode: tolerant extraction (code fences, prose around JSON), Zod validation,
 *    ONE repair retry that shows the model its validation errors
 */

export interface LLMMessage {
  role: "user" | "assistant"
  content: string
}

export interface LLMOptions {
  system: string
  messages: LLMMessage[]
  temperature?: number
  maxTokens?: number
  timeoutMs?: number
}

export type LLMErrorKind = "config" | "provider" | "timeout" | "invalid_json"

export class LLMError extends Error {
  constructor(
    message: string,
    public kind: LLMErrorKind,
    public status?: number
  ) {
    super(message)
    this.name = "LLMError"
  }

  /** Friendly text safe to show to students. */
  get userMessage(): string {
    switch (this.kind) {
      case "config":
        return "The AI examiner isn't configured yet (missing LLM settings on the server)."
      case "timeout":
        return "The AI examiner took too long to respond. Please try again."
      case "invalid_json":
        return "The AI examiner gave an unreadable response. Please try again."
      default:
        return "The AI examiner is temporarily unavailable. Please try again in a moment."
    }
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function config() {
  const apiKey = serverEnv("LLM_API_KEY")
  const model = serverEnv("LLM_MODEL")
  const fallback = serverEnv("LLM_FALLBACK_MODEL")
  const baseUrl = (serverEnv("LLM_BASE_URL") || "https://openrouter.ai/api/v1").replace(/\/+$/, "")
  if (!apiKey || !model) {
    throw new LLMError("LLM_API_KEY and LLM_MODEL must be set.", "config")
  }
  return { apiKey, model, fallback: fallback && fallback !== model ? fallback : "", baseUrl }
}

/** Pull a JSON object out of a model reply, tolerating ```json fences and surrounding prose. */
export function extractJson(raw: string): unknown {
  let s = raw.trim()
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence) s = fence[1].trim()

  try {
    return JSON.parse(s)
  } catch {
    /* fall through to brace matching */
  }

  const start = s.indexOf("{")
  if (start === -1) throw new Error("No JSON object found in the reply")
  let depth = 0
  let inString = false
  let escaped = false
  for (let i = start; i < s.length; i++) {
    const c = s[i]
    if (inString) {
      if (escaped) escaped = false
      else if (c === "\\") escaped = true
      else if (c === '"') inString = false
      continue
    }
    if (c === '"') inString = true
    else if (c === "{") depth++
    else if (c === "}") {
      depth--
      if (depth === 0) return JSON.parse(s.slice(start, i + 1))
    }
  }
  throw new Error("Unterminated JSON object in the reply")
}

interface RequestResult {
  ok: boolean
  status: number
  text: string
}

async function post(model: string, opts: LLMOptions, wantJson: boolean, jsonMode: boolean): Promise<RequestResult> {
  const { apiKey, baseUrl } = config()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 30000)

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": SITE_URL,
        "X-Title": "FYP Practicer",
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: opts.system }, ...opts.messages],
        temperature: opts.temperature ?? 0.5,
        max_tokens: opts.maxTokens ?? 800,
        ...(wantJson && jsonMode ? { response_format: { type: "json_object" } } : {}),
      }),
    })
    const body = await res.text()
    return { ok: res.ok, status: res.status, text: body }
  } finally {
    clearTimeout(timer)
  }
}

/** One model, with retries. Returns the assistant text or throws LLMError. */
async function runModel(model: string, opts: LLMOptions, wantJson: boolean): Promise<string> {
  let jsonMode = wantJson
  let lastError: LLMError = new LLMError("Unknown LLM failure", "provider")

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await post(model, opts, wantJson, jsonMode)

      if (res.ok) {
        const data = JSON.parse(res.text)
        const content: unknown = data?.choices?.[0]?.message?.content
        if (typeof content === "string" && content.trim()) return content
        lastError = new LLMError("Empty response from model", "provider", res.status)
      } else if ((res.status === 400 || res.status === 422) && jsonMode) {
        // Some models reject response_format. Retry immediately without it.
        jsonMode = false
        attempt--
        continue
      } else if (res.status === 429 || res.status >= 500) {
        lastError = new LLMError(`Provider error ${res.status}: ${res.text.slice(0, 200)}`, "provider", res.status)
      } else {
        // 4xx other than rate-limit: retrying the same model will not help.
        throw new LLMError(`Provider error ${res.status}: ${res.text.slice(0, 200)}`, "provider", res.status)
      }
    } catch (err) {
      if (err instanceof LLMError) {
        if (err.status && err.status < 500 && err.status !== 429) throw err
        lastError = err
      } else if (err instanceof Error && err.name === "AbortError") {
        lastError = new LLMError("LLM request timed out", "timeout")
      } else {
        lastError = new LLMError(err instanceof Error ? err.message : "Network error", "provider")
      }
    }
    await sleep(600 * 2 ** attempt)
  }
  throw lastError
}

/** Primary model, then fallback model. */
async function runWithFallback(opts: LLMOptions, wantJson: boolean): Promise<string> {
  const { model, fallback } = config()
  try {
    return await runModel(model, opts, wantJson)
  } catch (err) {
    if (!fallback) throw err
    console.warn(`[llm] ${model} failed (${err instanceof Error ? err.message : err}); trying fallback ${fallback}`)
    return await runModel(fallback, opts, wantJson)
  }
}

export async function callLLMText(opts: LLMOptions): Promise<string> {
  const text = await runWithFallback(opts, false)
  return text.trim()
}

/** Call the model and return a Zod-validated object. Retries once with the validation error. */
export async function callLLMJson<T>(opts: LLMOptions & { schema: z.ZodType<T> }): Promise<T> {
  const { schema, ...base } = opts

  const tryParse = (raw: string): { ok: true; value: T } | { ok: false; reason: string } => {
    let json: unknown
    try {
      json = extractJson(raw)
    } catch (e) {
      return { ok: false, reason: e instanceof Error ? e.message : "not valid JSON" }
    }
    const parsed = schema.safeParse(json)
    if (parsed.success) return { ok: true, value: parsed.data }
    const issues = parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ")
    return { ok: false, reason: issues }
  }

  const first = await runWithFallback(base, true)
  const firstTry = tryParse(first)
  if (firstTry.ok) return firstTry.value

  console.warn("[llm] invalid JSON on first try, retrying once:", firstTry.reason)
  const repaired = await runWithFallback(
    {
      ...base,
      temperature: 0.1,
      messages: [
        ...base.messages,
        { role: "assistant", content: first.slice(0, 4000) },
        {
          role: "user",
          content: `That reply was not valid. Problem: ${firstTry.reason}. Reply again with ONLY one valid JSON object that matches the requested format. No markdown, no commentary.`,
        },
      ],
    },
    true
  )
  const secondTry = tryParse(repaired)
  if (secondTry.ok) return secondTry.value

  console.error("[llm] invalid output after retry:", secondTry.reason, "| raw reply (first 500 chars):", repaired.slice(0, 500))
  throw new LLMError(`Invalid JSON after retry: ${secondTry.reason}`, "invalid_json")
}
