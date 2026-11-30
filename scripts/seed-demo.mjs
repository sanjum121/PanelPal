/**
 * Creates (or resets) a demo account with realistic sample data, so the dashboard charts,
 * summaries and sharing can be shown to examiners without practising for an hour.
 *
 *   npm run seed:demo
 *
 * Needs in .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 * Optional:            DEMO_EMAIL (default demo@fyp-practicer.app), DEMO_PASSWORD (default: generated and printed)
 * Safe to re-run: the demo user's old data is replaced.
 */
import { randomBytes } from "node:crypto"
import { createClient } from "@supabase/supabase-js"

const clean = (v) => (v ?? "").replace(/\r/g, "").replace(/\s+#.*$/, "").trim().replace(/^["']|["']$/g, "").trim()
const url = clean(process.env.NEXT_PUBLIC_SUPABASE_URL)
const key = clean(process.env.SUPABASE_SERVICE_ROLE_KEY)
const email = clean(process.env.DEMO_EMAIL) || "demo@fyp-practicer.app"
const password = clean(process.env.DEMO_PASSWORD) || randomBytes(9).toString("base64url")

if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local")
  process.exit(1)
}

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

const profile = {
  title: "Smart Irrigation System using IoT and Machine Learning",
  problem: "Small farms in Punjab over-irrigate because they lack real-time soil moisture data, wasting water and energy.",
  objectives: ["Measure soil moisture in real time", "Predict irrigation need with ML", "Cut water use by 30%"],
  method: "ESP32 nodes with capacitive soil sensors send readings over MQTT to a Flask backend. A random forest predicts when to irrigate; it was chosen over an LSTM because the dataset was small (4,200 samples).",
  tools: ["ESP32", "MQTT", "Flask", "scikit-learn"],
  results: "91% accuracy and a 27% reduction in water use in a four-week field trial.",
  limitations: "Tested on one crop (wheat) and one season only.",
  future_work: "Weather forecast integration and LoRa connectivity.",
}

const QA = [
  ["intro", "Give us a two-minute overview of your project.", "My project is a smart irrigation system for small farms. Sensors measure soil moisture, a model predicts when to water, and a pump is switched automatically. In our trial it cut water use by 27 percent."],
  ["motivation", "Why did you choose this problem?", "Farmers in our region over-irrigate because they have no real-time data. Water is scarce, so even small savings matter."],
  ["method", "Why a random forest rather than an LSTM?", "We only had about 4,200 samples, so an LSTM would likely overfit. The random forest trained quickly and showed feature importance."],
  ["implementation", "What was your hardest implementation challenge?", "Sensor noise. Capacitive sensors drift with temperature, so we added a calibration step and a moving average."],
  ["results", "How did you measure success?", "We compared water use against a control plot for four weeks and measured model accuracy on a held-out set."],
  ["limitations", "What are the limitations of your work?", "Only one crop and one season. It may not generalise to other soils."],
]

function turnScores(base) {
  const wiggle = () => Math.max(1, Math.min(5, Math.round(base + (Math.random() - 0.5) * 1.4)))
  const e = { clarity: wiggle(), structure: wiggle(), relevance: wiggle() }
  return {
    ...e,
    needs_followup: false,
    followup_reason: "",
    comment: e.clarity >= 4 ? "Clear and well supported by your project details." : "Good start. Add a concrete number or example to back up your point.",
    better_outline: ["Open with a one-sentence claim.", "Give the reason using a specific fact from your project.", "Close with the trade-off or what you would do next."],
  }
}

// Three sessions showing improvement over time (oldest first)
const SESSIONS = [
  { daysAgo: 14, practice: "text", base: 2.6, before: 2, after: 3 },
  { daysAgo: 7, practice: "voice", base: 3.4, before: 3, after: 4 },
  { daysAgo: 1, practice: "video", base: 4.1, before: 3, after: 5 },
]

async function main() {
  // 1. user (create or reuse)
  let userId
  const { data: created, error: cErr } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (created?.user) {
    userId = created.user.id
    console.log(`Created demo user ${email}`)
  } else if (/already|registered|exists/i.test(cErr?.message ?? "")) {
    const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 })
    const found = list?.users?.find((u) => u.email?.toLowerCase() === email.toLowerCase())
    if (!found) throw new Error("Demo user exists but could not be found.")
    userId = found.id
    await admin.auth.admin.updateUserById(userId, { password })
    console.log(`Reusing demo user ${email} (password reset)`)
  } else {
    throw cErr
  }

  // 2. wipe old demo data
  for (const t of ["sessions", "projects", "feedback"]) await admin.from(t).delete().eq("user_id", userId)

  // 3. project
  const { data: project, error: pErr } = await admin.from("projects").insert({ user_id: userId, title: profile.title, profile_json: profile }).select("id").single()
  if (pErr) throw pErr

  // 4. sessions + turns
  for (const s of SESSIONS) {
    const created_at = new Date(Date.now() - s.daysAgo * 86400000).toISOString()
    const { data: sess, error: sErr } = await admin
      .from("sessions")
      .insert({
        user_id: userId,
        project_id: project.id,
        mode: "fyp",
        difficulty: "standard",
        persona: "balanced",
        language: "en",
        practice_mode: s.practice,
        requested_practice_mode: s.practice,
        confidence_before: s.before,
        confidence_after: s.after,
        created_at,
      })
      .select("id")
      .single()
    if (sErr) throw sErr

    const turns = QA.map(([stage, question, answer], i) => {
      const words = answer.split(/\s+/).length
      const metrics = { word_count: words, filler_count: s.base < 3 ? 3 : s.base < 4 ? 1 : 0, filler_rate: s.base < 3 ? 9.1 : s.base < 4 ? 2.8 : 0 }
      if (s.practice !== "text") Object.assign(metrics, { duration_s: Math.round(words / 2.4), wpm: 135 + i * 3, pause_count: 2, longest_pause_s: 2.1 })
      const video =
        s.practice === "video"
          ? { eye_contact_pct: 55 + i * 5, head_steadiness: 78 + i, face_in_frame_pct: 96, samples: 140 }
          : null
      return { session_id: sess.id, idx: i + 1, stage, is_followup: false, question, answer, scores_json: turnScores(s.base), metrics_json: metrics, video_metrics_json: video }
    })
    const { error: tErr } = await admin.from("turns").insert(turns)
    if (tErr) throw tErr

    const avg = (k) => Math.round((turns.reduce((a, t) => a + t.scores_json[k], 0) / turns.length) * 10) / 10
    const summary = {
      overall: { clarity: avg("clarity"), structure: avg("structure"), relevance: avg("relevance") },
      strengths: ["You tied answers to concrete project details.", "Your motivation answer was clear and well framed.", "You acknowledged limitations honestly."],
      improvements: ["Lead with a one-sentence claim before explaining.", "Quote your key numbers (accuracy, water saved) earlier.", "Reduce filler words when explaining the method."],
      practice_plan: ["Re-answer the method question aloud using claim, reason, trade-off.", "Memorise your three headline numbers.", "Run a Strict-difficulty session next."],
      answered: turns.length,
      generated_at: created_at,
    }
    await admin.from("sessions").update({ summary_json: summary, completed_at: created_at }).eq("id", sess.id)
  }

  console.log("\nDemo data ready.")
  console.log(`  Email:    ${email}`)
  console.log(`  Password: ${password}`)
  console.log("  (Seeded demo sessions are sample data, not real practice results.)")
}

main().catch((e) => {
  console.error("Seeding failed:", e?.message ?? e)
  process.exit(1)
})
