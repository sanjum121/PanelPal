import { test } from "node:test"
import assert from "node:assert/strict"
import { buildMetrics, countFillers, countWords } from "../../lib/metrics"

test("countWords handles whitespace and empty input", () => {
  assert.equal(countWords(""), 0)
  assert.equal(countWords("   "), 0)
  assert.equal(countWords("one  two\nthree"), 3)
})

test("filler words: um/uh/basically/actually are counted", () => {
  const { total, breakdown } = countFillers("Um, so basically we used, uh, React and actually it worked")
  assert.equal(breakdown["um"], 1)
  assert.equal(breakdown["uh"], 1)
  assert.equal(breakdown["basically"], 1)
  assert.equal(breakdown["actually"], 1)
  assert.ok(total >= 5) // plus the sentence-opening "so"
})

test("filler words: 'like' as a verb or comparison is NOT a filler", () => {
  assert.equal(countFillers("I like this approach and it looks like a good fit").total, 0)
  assert.equal(countFillers("We would like to thank our supervisor").total, 0)
})

test("filler words: 'like' used as a verbal tic IS counted", () => {
  assert.equal(countFillers("The model was, like, really accurate").breakdown["like"], 1)
})

test("filler words: 'so that' / 'so many' are not fillers; clause-opening 'So,' is", () => {
  assert.equal(countFillers("We cached results so that queries were fast").breakdown["so"] ?? 0, 0)
  assert.equal(countFillers("There were so many users").breakdown["so"] ?? 0, 0)
  assert.equal(countFillers("So, we trained the model").breakdown["so"], 1)
})

test("Roman Urdu fillers and 'you know'", () => {
  const { breakdown } = countFillers("Matlab yaani toh haan bas, you know, it works")
  assert.equal(breakdown["matlab"], 1)
  assert.equal(breakdown["yaani"], 1)
  assert.equal(breakdown["toh"], 1)
  assert.equal(breakdown["haan"], 1)
  assert.equal(breakdown["bas"], 1)
  assert.equal(breakdown["you know"], 1)
})

test("words that merely contain fillers are not counted (umbrella, basis, actual)", () => {
  assert.equal(countFillers("The umbrella basis is actual data about humming").total, 0)
})

test("text mode omits voice-only metrics", () => {
  const m = buildMetrics("one two three four five six", "text", { duration_s: 30, pause_count: 3 })
  assert.equal(m.word_count, 6)
  assert.equal(m.duration_s, undefined)
  assert.equal(m.wpm, undefined)
  assert.equal(m.pause_count, undefined)
})

test("voice mode adds duration, wpm and pauses", () => {
  const words = Array.from({ length: 60 }, (_, i) => `w${i}`).join(" ")
  const m = buildMetrics(words, "voice", { duration_s: 30, pause_count: 2, longest_pause_s: 2.46 })
  assert.equal(m.wpm, 120)
  assert.equal(m.duration_s, 30)
  assert.equal(m.pause_count, 2)
  assert.equal(m.longest_pause_s, 2.5)
})

test("wpm is not reported for very short recordings", () => {
  const m = buildMetrics("hello there everyone", "voice", { duration_s: 2 })
  assert.equal(m.wpm, undefined)
})

test("filler_rate is per 100 words", () => {
  const m = buildMetrics("um " + "word ".repeat(19), "text")
  assert.equal(m.word_count, 20)
  assert.equal(m.filler_count, 1)
  assert.equal(m.filler_rate, 5)
})

test("Urdu-script fillers are counted; normal Urdu words are not", () => {
  const { breakdown, total } = countFillers("مطلب ہمارا پروجیکٹ یعنی آبپاشی کا نظام ہے بس")
  assert.equal(breakdown["مطلب"], 1)
  assert.equal(breakdown["یعنی"], 1)
  assert.equal(breakdown["بس"], 1)
  assert.equal(total, 3)
})
