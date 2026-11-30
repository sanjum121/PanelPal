import { test } from "node:test"
import assert from "node:assert/strict"
import { hasUrduScript, tidyRomanReply, urduToRoman } from "../../lib/translit"

test("common Urdu sentence becomes Roman Urdu", () => {
  assert.equal(urduToRoman("میرا پروجیکٹ سمارٹ آبپاشی کا نظام ہے"), "mera project smart aabpashi ka nizaam hai")
})

test("English words written in Urdu letters come back as English, multi-word phrases included", () => {
  assert.equal(urduToRoman("ہم نے ڈیٹا بیس اور ویب سائٹ بنائی ہے"), "hum ne database aur website banai hai")
  assert.equal(urduToRoman("یہ ہمارا ایف وائی پی ہے"), "yeh hamara FYP hai")
})

test('"میں" is "main" (I) at a sentence start or before a verb, otherwise "mein" (in)', () => {
  assert.equal(urduToRoman("میں نے ماڈل بنایا"), "main ne model banaya")
  assert.equal(urduToRoman("اس سسٹم میں ڈیٹا ہے"), "is system mein data hai")
  assert.equal(urduToRoman("پروجیکٹ ہے۔ میں ایک طالب علم ہوں"), "project hai. main ek talib ilm hoon")
})

test("Urdu digits and punctuation are normalised; Latin text is untouched", () => {
  assert.equal(urduToRoman("ایکوریسی ۹۵ فیصد ہے، لیکن"), "accuracy 95 percent hai, lekin")
  assert.equal(urduToRoman("we used React اور node"), "we used React aur node")
  assert.equal(urduToRoman("already roman text"), "already roman text")
  assert.equal(urduToRoman(""), "")
})

test("unknown words fall back to a readable phonetic spelling (never Urdu script)", () => {
  const out = urduToRoman("کمپیوٹر زندگی")
  assert.ok(!hasUrduScript(out))
  assert.ok(out.length > 5)
})

test("fillers survive conversion so filler counting still works", () => {
  assert.ok(urduToRoman("مطلب یعنی ہاں بس").split(" ").join(" ") === "matlab yaani haan bas")
})

test("clinic phrase from a real recording uses real English words", () => {
  assert.equal(
    urduToRoman("ہمارا پروجیکٹ ڈینٹل مینجمنٹ سسٹم ہے"),
    "hamara project dental management system hai"
  )
  assert.equal(urduToRoman("پاکستان میں الریڈی ملٹیپل ڈینٹل سافٹ ویئر ایویلیبل ہیں"), "Pakistan mein already multiple dental software available hain")
})

test("tidyRomanReply strips quotes/fences, rejects empty or runaway replies, never returns Urdu script", () => {
  assert.equal(tidyRomanReply('"mera project hai"', "میرا پروجیکٹ ہے"), "mera project hai")
  assert.equal(tidyRomanReply("```\nmera project hai\n```", "میرا پروجیکٹ ہے"), "mera project hai")
  assert.equal(tidyRomanReply("", "میرا پروجیکٹ ہے"), "mera project hai")
  assert.ok(!hasUrduScript(tidyRomanReply("میرا project", "میرا پروجیکٹ ہے")))
})
