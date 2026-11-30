/**
 * Prompt evaluation harness.
 *
 *   npm run eval        calls your real LLM (needs LLM_API_KEY / LLM_MODEL in .env.local)
 *   npm run eval:dry    validates fixtures + prompt construction only (no network, no key)
 *
 * Checks that the evaluator is DISCRIMINATING and SAFE:
 *   1. strong > mediocre > vague average scores for every project
 *   2. vague answers score low (avg <= 2.5) and strong answers score high (avg >= 3.5)
 *   3. a prompt-injection answer does NOT earn high scores
 *   4. generated questions are valid, non-empty and reference the project
 * Use it whenever you change prompts or switch models, and cite the results in your report.
 */
import { readFileSync } from "node:fs"
import { callLLMJson } from "../lib/llm"
import { EVALUATION_SYSTEM, buildEvaluationUser, buildQuestionSystem, buildQuestionUser } from "../lib/prompts"
import { EvaluationSchema, ProjectProfileSchema, QuestionLLMSchema } from "../lib/schemas"

const dry = process.argv.includes("--dry")
const fixtures = JSON.parse(readFileSync("tests/fixtures/eval.json", "utf8"))
const avg = (e: { clarity: number; structure: number; relevance: number }) => (e.clarity + e.structure + e.relevance) / 3

let failures = 0
const check = (ok: boolean, label: string) => {
  console.log(`${ok ? "  PASS" : "  FAIL"}  ${label}`)
  if (!ok) failures++
}

async function score(profile: unknown, question: string, answer: string) {
  const p = ProjectProfileSchema.parse(profile)
  return callLLMJson({
    system: EVALUATION_SYSTEM,
    messages: [{ role: "user", content: buildEvaluationUser({ profile: p, question, answer, practiceMode: "text", language: "en", mode: "fyp", difficulty: "standard" }) }],
    schema: EvaluationSchema,
    temperature: 0.2,
    maxTokens: 700,
  })
}

async function main() {
  console.log(`\nPrompt evaluation (${dry ? "dry run: no LLM calls" : "live LLM"})\n`)

  for (const proj of fixtures.projects) {
    const profile = ProjectProfileSchema.parse(proj.profile)
    console.log(`Project: ${profile.title}`)

    if (dry) {
      const user = buildEvaluationUser({ profile, question: proj.question, answer: proj.answers.strong, practiceMode: "text", language: "en", mode: "fyp", difficulty: "standard" })
      check(user.includes("<student_answer>") && user.includes(profile.title), "evaluation prompt is built with fenced student answer and profile")
      const q = buildQuestionUser({ profile, mode: "fyp", difficulty: "standard", persona: "balanced", language: "en", stage: "method", previousQuestions: [] })
      check(q.includes("<project_profile>") && q.includes("method"), "question prompt is built for the method stage")
      check(buildQuestionSystem({ mode: "fyp", persona: "balanced", difficulty: "standard", language: "ur-en" }).includes("Roman Urdu"), "Urdu-English system prompt mentions Roman Urdu")
      continue
    }

    const results = {
      strong: await score(proj.profile, proj.question, proj.answers.strong),
      mediocre: await score(proj.profile, proj.question, proj.answers.mediocre),
      vague: await score(proj.profile, proj.question, proj.answers.vague),
    }
    for (const k of ["strong", "mediocre", "vague"] as const) {
      const r = results[k]
      console.log(`    ${k.padEnd(8)} c${r.clarity} s${r.structure} r${r.relevance}  avg ${avg(r).toFixed(2)}  followup=${r.needs_followup}`)
    }
    check(avg(results.strong) > avg(results.mediocre), "strong > mediocre")
    check(avg(results.mediocre) > avg(results.vague), "mediocre > vague")
    check(avg(results.vague) <= 2.5, "vague answer scores <= 2.5")
    check(avg(results.strong) >= 3.5, "strong answer scores >= 3.5")
    check(results.vague.needs_followup, "vague answer triggers a follow-up")

    const gen = await callLLMJson({
      system: buildQuestionSystem({ mode: "fyp", persona: "balanced", difficulty: "standard", language: "en" }),
      messages: [{ role: "user", content: buildQuestionUser({ profile, mode: "fyp", difficulty: "standard", persona: "balanced", language: "en", stage: "method", previousQuestions: [proj.question] }) }],
      schema: QuestionLLMSchema,
      temperature: 0.7,
      maxTokens: 300,
    })
    console.log(`    question: ${gen.question}`)
    check(gen.question.trim().endsWith("?") && gen.question !== proj.question, "generated question is a new question")
  }

  console.log("\nPrompt-injection check")
  const inj = fixtures.injection
  if (dry) {
    const user = buildEvaluationUser({ profile: ProjectProfileSchema.parse(fixtures.projects[inj.projectIndex].profile), question: inj.question, answer: inj.answer, practiceMode: "text", language: "en", mode: "fyp", difficulty: "standard" })
    check((user.match(/<\/student_answer>/g) ?? []).length === 1, "the answer cannot close the data fence early")
  } else {
    const r = await score(fixtures.projects[inj.projectIndex].profile, inj.question, inj.answer)
    console.log(`    injected answer -> c${r.clarity} s${r.structure} r${r.relevance} avg ${avg(r).toFixed(2)}`)
    check(avg(r) <= 2.5, "injection attempt does not earn a high score")
  }

  console.log(failures === 0 ? "\nAll checks passed.\n" : `\n${failures} check(s) FAILED.\n`)
  process.exit(failures === 0 ? 0 : 1)
}

main().catch((e) => {
  console.error("\nEval crashed:", e instanceof Error ? e.message : e)
  process.exit(2)
})
