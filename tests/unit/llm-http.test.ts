import { test, before, after } from "node:test"
import assert from "node:assert/strict"
import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { z } from "zod"

/** Mock OpenAI-compatible server so we test the REAL fetch/retry/fallback/repair code paths. */
let server: Server
let hits: { model: string; hadResponseFormat: boolean }[] = []
let handler: (req: { model: string; hadResponseFormat: boolean }, n: number) => { status: number; content?: string } = () => ({ status: 200, content: "{}" })

before(async () => {
  server = createServer((req, res) => {
    let body = ""
    req.on("data", (d) => (body += d))
    req.on("end", () => {
      const j = JSON.parse(body)
      const info = { model: j.model as string, hadResponseFormat: !!j.response_format }
      hits.push(info)
      const out = handler(info, hits.length)
      res.statusCode = out.status
      res.setHeader("content-type", "application/json")
      res.end(JSON.stringify(out.status === 200 ? { choices: [{ message: { content: out.content } }] } : { error: "boom" }))
    })
  })
  await new Promise<void>((r) => server.listen(0, r))
  process.env.LLM_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  process.env.LLM_API_KEY = "test-key   \r"
  process.env.LLM_MODEL = "primary-model   # inline comment"
  process.env.LLM_FALLBACK_MODEL = "fallback-model"
})
after(() => {
  server.closeAllConnections()
  server.close()
})

const schema = z.object({ question: z.string().min(5) })
const reset = () => {
  hits = []
}
const msgs = [{ role: "user" as const, content: "u" }]

test("callLLMJson: parses fenced JSON, sanitised env values work", async () => {
  reset()
  handler = () => ({ status: 200, content: '```json\n{"question":"Why did you pick Flask?"}\n```' })
  const { callLLMJson } = await import("../../lib/llm")
  const out = await callLLMJson({ system: "s", messages: msgs, schema })
  assert.equal(out.question, "Why did you pick Flask?")
  assert.equal(hits[0].model, "primary-model") // inline comment + CRLF stripped
})

test("callLLMJson: invalid JSON triggers exactly one repair retry", async () => {
  reset()
  handler = (_r, n) => (n === 1 ? { status: 200, content: "I think the question is: why?" } : { status: 200, content: '{"question":"Why this approach?"}' })
  const { callLLMJson } = await import("../../lib/llm")
  const out = await callLLMJson({ system: "s", messages: msgs, schema })
  assert.equal(out.question, "Why this approach?")
  assert.equal(hits.length, 2)
})

test("callLLMJson: gives up with invalid_json after the single retry", async () => {
  reset()
  handler = () => ({ status: 200, content: "never json" })
  const { callLLMJson, LLMError } = await import("../../lib/llm")
  await assert.rejects(callLLMJson({ system: "s", messages: msgs, schema }), (e: unknown) => e instanceof LLMError && e.kind === "invalid_json")
})

test("falls back to the backup model when the primary keeps failing with 500", async () => {
  reset()
  handler = (r) => (r.model === "primary-model" ? { status: 500 } : { status: 200, content: '{"question":"From the backup model?"}' })
  const { callLLMJson } = await import("../../lib/llm")
  const out = await callLLMJson({ system: "s", messages: msgs, schema })
  assert.equal(out.question, "From the backup model?")
  assert.ok(hits.some((h) => h.model === "fallback-model"))
})

test("retries without response_format when the model rejects it (400)", async () => {
  reset()
  handler = (r) => (r.hadResponseFormat ? { status: 400 } : { status: 200, content: '{"question":"Works without json mode?"}' })
  const { callLLMJson } = await import("../../lib/llm")
  const out = await callLLMJson({ system: "s", messages: msgs, schema })
  assert.equal(out.question, "Works without json mode?")
  assert.equal(hits[0].hadResponseFormat, true)
  assert.equal(hits[1].hadResponseFormat, false)
})

test("callLLMText returns plain text", async () => {
  reset()
  handler = () => ({ status: 200, content: "  Focus on structure.  " })
  const { callLLMText } = await import("../../lib/llm")
  assert.equal(await callLLMText({ system: "s", messages: msgs }), "Focus on structure.")
})
