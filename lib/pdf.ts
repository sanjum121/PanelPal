import "server-only"

const SECTION_HEADINGS =
  /^\s*(?:\d+(?:\.\d+)*\.?\s*)?(abstract|introduction|problem statement|objectives?|methodology|methods?|system design|implementation|results?|evaluation|results and discussion|discussion|limitations?|conclusions?|future work|recommendations?)\b.*$/gim

/**
 * Keep the parts of a long report that matter for the profile (abstract, intro, method, results,
 * conclusion) within the size budget. Short documents are returned as-is.
 */
export function selectRelevantText(text: string, max = 12000): string {
  const t = text.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim()
  if (t.length <= max) return t

  const head = t.slice(0, 3500) // title page + abstract
  const matches = [...t.matchAll(SECTION_HEADINGS)]
  if (matches.length === 0) return t.slice(0, max)

  const budget = max - head.length
  const per = Math.max(700, Math.floor(budget / Math.min(matches.length, 8)))
  const seen = new Set<string>()
  const parts: string[] = [head]
  let used = head.length

  for (const m of matches) {
    const key = m[1].toLowerCase()
    if (seen.has(key) || m.index === undefined || m.index < 3500) continue
    seen.add(key)
    const slice = t.slice(m.index, m.index + per)
    if (used + slice.length > max) break
    parts.push(slice)
    used += slice.length
  }
  return parts.join("\n\n[...]\n\n")
}

export async function extractPdfText(buffer: Buffer): Promise<string> {
  // Dynamic import keeps pdf.js out of routes that never touch PDFs.
  const { PDFParse } = await import("pdf-parse")
  // On Vercel the pdf.js worker file is not copied next to the function, so every PDF fails.
  // getData() returns the worker embedded as a data: URL, which needs no file on disk.
  const { getData } = await import("pdf-parse/worker")
  PDFParse.setWorker(getData())
  const parser = new PDFParse({ data: new Uint8Array(buffer) })
  try {
    const result = await parser.getText()
    return result.text ?? ""
  } finally {
    await parser.destroy().catch(() => undefined)
  }
}
