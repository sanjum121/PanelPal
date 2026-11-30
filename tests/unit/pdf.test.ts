import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { extractPdfText, selectRelevantText } from "../../lib/pdf"

test("extractPdfText reads a real PDF", async () => {
  const text = await extractPdfText(readFileSync("tests/fixtures/sample-fyp.pdf"))
  assert.match(text, /Smart Irrigation/)
  assert.match(text, /random forest/i)
  assert.match(text, /91 percent/)
})

test("selectRelevantText keeps short docs intact and trims long ones while keeping key sections", () => {
  assert.equal(selectRelevantText("short doc"), "short doc")
  const filler = "lorem ipsum dolor sit amet ".repeat(400)
  const long = `Title\n\nAbstract\n${filler}\n\n2. Methodology\nWe used random forests.\n${filler}\n\n3. Results\nAccuracy 91 percent.\n${filler}\n`
  const out = selectRelevantText(long, 12000)
  assert.ok(out.length <= 12500)
  assert.match(out, /Methodology/)
  assert.match(out, /Results/)
})
