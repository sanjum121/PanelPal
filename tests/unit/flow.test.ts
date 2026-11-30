import { test } from "node:test"
import assert from "node:assert/strict"
import { decideFollowup, effectiveTurns, nextAction, overallScores, type FlowTurn } from "../../lib/flow"
import { stagesFor } from "../../lib/prompts"

const ev = (c: number, s: number, r: number, needs = false) => ({
  clarity: c, structure: s, relevance: r, needs_followup: needs, followup_reason: "", comment: "ok", better_outline: ["a"],
})

let n = 0
const turn = (o: Partial<FlowTurn> & { idx: number }): FlowTurn => ({
  id: o.id ?? `t${++n}`, idx: o.idx, stage: o.stage ?? "intro", is_followup: o.is_followup ?? false,
  retry_of: o.retry_of ?? null, question: "q", answer: o.answer === undefined ? "a" : o.answer,
  scores_json: o.scores_json === undefined ? ev(4, 4, 4) : o.scores_json,
})

test("stagesFor: full arc, and capped arcs keep the curveball last", () => {
  assert.equal(stagesFor("fyp", 8).length, 8)
  assert.equal(stagesFor("fyp", 12).length, 8)
  assert.deepEqual(stagesFor("fyp", 4), ["intro", "motivation", "method", "curveball"])
  assert.deepEqual(stagesFor("fyp", 1), ["intro"])
  assert.equal(stagesFor("viva", 8).length, 6)
})

test("empty session -> first main question", () => {
  const a = nextAction([], "fyp", 8)
  assert.deepEqual(a, { type: "main", stage: "intro", number: 1, total: 8 })
})

test("unanswered last turn is resumed, never duplicated", () => {
  const t = turn({ idx: 1, answer: null, scores_json: null })
  const a = nextAction([t], "fyp", 8)
  assert.equal(a.type, "resume")
})

test("answered turn without follow-up advances to next stage", () => {
  const a = nextAction([turn({ idx: 1 })], "fyp", 8)
  assert.deepEqual(a, { type: "main", stage: "motivation", number: 2, total: 8 })
})

test("follow-up is requested when stored decision says so, capped at 2", () => {
  const t1 = turn({ idx: 1, scores_json: ev(2, 2, 2, true) })
  assert.equal(nextAction([t1], "fyp", 8).type, "followup")

  const f1 = turn({ idx: 2, is_followup: true, scores_json: ev(2, 2, 2, true) })
  assert.equal(nextAction([t1, f1], "fyp", 8).type, "followup")

  const f2 = turn({ idx: 3, is_followup: true, scores_json: ev(2, 2, 2, true) })
  const a = nextAction([t1, f1, f2], "fyp", 8)
  assert.equal(a.type, "main") // cap of 2 reached
  assert.equal(a.type === "main" && a.stage, "motivation")
})

test("follow-ups do not count toward the main-question cap", () => {
  const turns: FlowTurn[] = []
  let idx = 1
  for (let i = 0; i < 3; i++) {
    turns.push(turn({ idx: idx++, stage: "intro" }))
    turns.push(turn({ idx: idx++, is_followup: true, stage: "intro", scores_json: ev(4, 4, 4, false) }))
  }
  const a = nextAction(turns, "fyp", 4)
  assert.equal(a.type, "main")
  assert.equal(a.type === "main" && a.number, 4)
})

test("session finishes after the cap of main questions (server-side hard cap)", () => {
  const turns = Array.from({ length: 8 }, (_, i) => turn({ idx: i + 1 }))
  assert.equal(nextAction(turns, "fyp", 8).type, "done")
  const six = Array.from({ length: 6 }, (_, i) => turn({ idx: i + 1 }))
  assert.equal(nextAction(six, "fyp", 6).type, "done")
})

test("retries are ignored by the flow", () => {
  const t1 = turn({ id: "orig", idx: 1 })
  const r = turn({ idx: 2, retry_of: "orig", answer: null, scores_json: null })
  const a = nextAction([t1, r], "fyp", 8)
  assert.equal(a.type, "main")
  assert.equal(a.type === "main" && a.number, 2)
})

test("decideFollowup respects difficulty and the cap", () => {
  assert.equal(decideFollowup(ev(3, 3, 3, true), "standard", 0), true)
  assert.equal(decideFollowup(ev(3, 3, 3, true), "friendly", 0), false) // not weak enough
  assert.equal(decideFollowup(ev(2, 3, 3, true), "friendly", 0), true)
  assert.equal(decideFollowup(ev(3, 3, 3, false), "strict", 0), true) // avg < 3.5
  assert.equal(decideFollowup(ev(4, 4, 4, false), "strict", 0), false)
  assert.equal(decideFollowup(ev(1, 1, 1, true), "strict", 2), false) // cap
})

test("effectiveTurns: the latest retry replaces the original in the scores", () => {
  const orig = turn({ id: "o1", idx: 1, scores_json: ev(2, 2, 2) })
  const second = turn({ id: "o2", idx: 2, scores_json: ev(4, 4, 4) })
  const retry = turn({ idx: 3, retry_of: "o1", scores_json: ev(5, 4, 5) })
  const used = effectiveTurns([orig, second, retry])
  assert.equal(used.length, 2)
  assert.equal(used[0].scores_json?.clarity, 5)
  const o = overallScores([orig, second, retry])
  assert.equal(o.answered, 2)
  assert.equal(o.clarity, 4.5)
})

test("overallScores on an empty session is all zeros", () => {
  assert.deepEqual(overallScores([]), { clarity: 0, structure: 0, relevance: 0, answered: 0 })
})
