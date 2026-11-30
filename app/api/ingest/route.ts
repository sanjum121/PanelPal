import { NextResponse } from "next/server"
import { ApiError, errorResponse, requireUser } from "@/lib/api"
import { callLLMJson } from "@/lib/llm"
import { extractPdfText, selectRelevantText } from "@/lib/pdf"
import { INGEST_SYSTEM, buildIngestUser } from "@/lib/prompts"
import { consume } from "@/lib/ratelimit"
import { IngestProfileSchema } from "@/lib/schemas"

export const runtime = "nodejs"
export const maxDuration = 60

const MAX_PDF_BYTES = 8 * 1024 * 1024
const MIN_TEXT_CHARS = 80

/** POST multipart/form-data {file?: PDF, text?: string} -> ProjectProfile (nothing is stored here). */
export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireUser()

    let form: FormData
    try {
      form = await request.formData()
    } catch {
      throw new ApiError(400, "Send the PDF or text as form data.", "bad_form")
    }

    const file = form.get("file")
    const pasted = form.get("text")
    let content = ""

    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_PDF_BYTES) throw new ApiError(413, "That PDF is larger than 8 MB. Paste a summary instead.", "too_large")
      const buffer = Buffer.from(await file.arrayBuffer())
      if (buffer.subarray(0, 5).toString("latin1") !== "%PDF-") throw new ApiError(400, "That doesn't look like a PDF file.", "not_pdf")
      try {
        content = await extractPdfText(buffer)
      } catch (err) {
        console.error("[ingest] pdf parse failed", err)
        throw new ApiError(422, "We couldn't read that PDF (it may be scanned or protected). Paste a summary instead.", "pdf_unreadable")
      }
      if (content.trim().length < MIN_TEXT_CHARS) {
        throw new ApiError(422, "No readable text found in that PDF (it may be scanned images). Paste a summary instead.", "pdf_empty")
      }
      content = selectRelevantText(content)
    } else if (typeof pasted === "string" && pasted.trim()) {
      content = pasted.trim().slice(0, 14000)
      if (content.length < MIN_TEXT_CHARS) throw new ApiError(400, "Please paste a bit more detail (at least a few sentences).", "too_short")
    } else {
      throw new ApiError(400, "Upload a PDF or paste a project summary.", "no_input")
    }

    await consume(supabase, user.id, "llm")
    const profile = await callLLMJson({
      system: INGEST_SYSTEM,
      messages: [{ role: "user", content: buildIngestUser(content) }],
      schema: IngestProfileSchema,
      temperature: 0.2,
      maxTokens: 2200,
    })

    return NextResponse.json(profile)
  } catch (e) {
    return errorResponse(e)
  }
}
