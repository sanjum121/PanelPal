import { test, beforeEach } from "node:test"
import assert from "node:assert/strict"

/**
 * Fake Chrome SpeechRecognition. Like the real one with continuous=true:
 *  - results[] accumulates for the whole recogniser session
 *  - each event has resultIndex = first changed result
 *  - stop() delivers a LATE final result, then fires `end`
 */
type Res = { isFinal: boolean; 0: { transcript: string }; length: 1 }
class FakeRecognition {
  static last: FakeRecognition | null = null
  static all: FakeRecognition[] = []
  lang = ""; continuous = false; interimResults = false; maxAlternatives = 1
  onresult: ((e: { resultIndex: number; results: Res[] }) => void) | null = null
  onerror: ((e: { error: string }) => void) | null = null
  onend: (() => void) | null = null
  results: Res[] = []
  constructor() { FakeRecognition.last = this; FakeRecognition.all.push(this) }
  start() {}
  abort() {}
  stop() { /* test drives the late final + end explicitly */ }
  /** user is saying `text`; it is still interim */
  say(index: number, text: string) {
    this.results[index] = { isFinal: false, 0: { transcript: text }, length: 1 }
    this.onresult?.({ resultIndex: index, results: this.results })
  }
  finalize(index: number, text: string, resend = false) {
    this.results[index] = { isFinal: true, 0: { transcript: text }, length: 1 }
    this.onresult?.({ resultIndex: resend ? 0 : index, results: this.results })
  }
  end() { this.onend?.() }
}

let createRecognizer: typeof import("../../lib/speech").createRecognizer
beforeEach(async () => {
  FakeRecognition.last = null
  FakeRecognition.all = []
  ;(globalThis as unknown as { window: unknown }).window = { webkitSpeechRecognition: FakeRecognition }
  ;({ createRecognizer } = await import("../../lib/speech"))
})

const setup = (lang = "en-US") => {
  let text = ""
  const rec = createRecognizer({ lang, onTranscript: (t) => (text = t), onError: () => {} })
  return { rec, get: () => text }
}

test("REGRESSION: late final result after Stop does not duplicate the sentence", () => {
  const { rec, get } = setup()
  rec.start()
  const r = FakeRecognition.last!
  r.say(0, "my project is a smart")
  r.say(0, "my project is a smart irrigation system")
  rec.stop()                                   // user presses Stop (UI used to set the base here)
  r.finalize(0, "my project is a smart irrigation system") // late final arrives after Stop
  r.end()
  assert.equal(get(), "my project is a smart irrigation system")
})

test("several sentences accumulate once each", () => {
  const { rec, get } = setup()
  rec.start()
  const r = FakeRecognition.last!
  r.say(0, "first"); r.finalize(0, "first sentence")
  r.say(1, "second"); r.finalize(1, "second sentence")
  r.say(2, "thi")
  assert.equal(get(), "first sentence second sentence thi")
  r.finalize(2, "third sentence")
  rec.stop(); r.end()
  assert.equal(get(), "first sentence second sentence third sentence")
})

test("browsers that RE-SEND finished results do not duplicate text", () => {
  const { rec, get } = setup()
  rec.start()
  const r = FakeRecognition.last!
  r.finalize(0, "hello world")
  r.finalize(0, "hello world", true) // same final delivered again
  r.finalize(0, "hello world", true)
  r.say(1, "next")
  r.finalize(1, "next part", true)   // re-sent from index 0 again
  rec.stop(); r.end()
  assert.equal(get(), "hello world next part")
})

test("Chrome auto-restart after silence keeps text and does not duplicate", async () => {
  const { rec, get } = setup()
  rec.start()
  const first = FakeRecognition.last!
  first.finalize(0, "one two three")
  first.end() // Chrome ends the session by itself; still running -> restarts
  await new Promise((r) => setTimeout(r, 250))
  const second = FakeRecognition.last!
  assert.notEqual(second, first)
  second.finalize(0, "four five")
  rec.stop(); second.end()
  assert.equal(get(), "one two three four five")
})

test("interim words still being recognised when recording ends are kept once", () => {
  const { rec, get } = setup()
  rec.start()
  const r = FakeRecognition.last!
  r.finalize(0, "done part")
  r.say(1, "unfinished words")
  rec.stop(); r.end() // no final ever arrives
  assert.equal(get(), "done part unfinished words")
})

test("editing the transcript by hand then recording more builds on the edit", () => {
  const { rec, get } = setup()
  rec.start()
  const a = FakeRecognition.last!
  a.finalize(0, "wrong text"); rec.stop(); a.end()
  rec.setBase("corrected text")             // student fixed it manually
  rec.start()
  const b = FakeRecognition.last!
  b.finalize(0, "and more"); rec.stop(); b.end()
  assert.equal(get(), "corrected text and more")
})

test("Urdu: recogniser uses ur-PK but the transcript is shown in Roman Urdu (English letters)", () => {
  const { rec, get } = setup("ur-PK")
  rec.start()
  const r = FakeRecognition.last!
  assert.equal(r.lang, "ur-PK")
  r.say(0, "میرا پروجیکٹ")
  assert.equal(get(), "mera project") // live text is already Roman
  r.finalize(0, "میرا پروجیکٹ سمارٹ آبپاشی کا نظام ہے")
  rec.stop(); r.end()
  assert.equal(get(), "mera project smart aabpashi ka nizaam hai")
  assert.ok(!/[\u0600-\u06FF]/.test(get()), "no Urdu script may reach the transcript")
})

test("getRaw keeps the engine's original Urdu script for the spelling clean-up", () => {
  const { rec } = setup("ur-PK")
  rec.start()
  const r = FakeRecognition.last!
  r.finalize(0, "ڈینٹل مینجمنٹ")
  r.say(1, "سسٹم")
  assert.equal(rec.getRaw(), "ڈینٹل مینجمنٹ سسٹم")
  rec.stop(); r.end()
  assert.equal(rec.getRaw(), "ڈینٹل مینجمنٹ سسٹم")
})

test("English recording is not touched by the Roman Urdu conversion", () => {
  const { rec, get } = setup("en-US")
  rec.start()
  const r = FakeRecognition.last!
  r.finalize(0, "our project uses react")
  rec.stop(); r.end()
  assert.equal(get(), "our project uses react")
})

test("auto-restart after silence is immediate (no words lost in a delay gap)", () => {
  const { rec } = setup()
  rec.start()
  const first = FakeRecognition.last!
  first.end() // Chrome ended the session by itself
  assert.notEqual(FakeRecognition.last, first, "new session must already exist, synchronously")
  rec.stop()
})

test("a transient network error does not kill the recording", () => {
  let err = ""
  const rec = createRecognizer({ lang: "en-US", onTranscript: () => {}, onError: (e) => (err = e) })
  rec.start()
  const r = FakeRecognition.last!
  r.onerror?.({ error: "network" })
  r.end()
  assert.equal(err, "", "first network blip is retried silently")
  assert.notEqual(FakeRecognition.last, r)
  rec.stop()
})

test("language-not-supported is reported so the UI can suggest another language", () => {
  let err = ""
  const rec = createRecognizer({ lang: "ur-PK", onTranscript: () => {}, onError: (e) => (err = e) })
  rec.start()
  FakeRecognition.last!.onerror?.({ error: "language-not-supported" })
  assert.equal(err, "language")
})
