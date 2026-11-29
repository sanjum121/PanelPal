import Link from "next/link"

export const metadata = { title: "Privacy | AI Examiner" }

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-6 py-12 text-slate-800">
      <h1 className="text-3xl font-bold text-slate-900">Privacy</h1>
      <p>AI Examiner is built for students. We keep what we store small, and you can delete all of it in one click.</p>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold text-slate-900">What we store</h2>
        <ul className="list-disc space-y-1 pl-6">
          <li>Your account email (handled by Supabase Auth).</li>
          <li>The <b>project profile</b> you review and save: title, problem, method, tools, results, limitations, future work.</li>
          <li>Your practice sessions: the questions, your answers (typed or transcribed), scores, feedback, and delivery numbers (word count, filler words, pace, pauses).</li>
          <li>For Video sessions only: three numbers per answer (eye-contact estimate, head steadiness, face in frame).</li>
          <li>Daily usage counters (to keep the free service fair), and optional &quot;was this useful?&quot; feedback.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold text-slate-900">What we do NOT store</h2>
        <ul className="list-disc space-y-1 pl-6">
          <li><b>Your PDF and its full text.</b> The text is read once to build the profile and then discarded.</li>
          <li><b>Video, audio, photos or camera frames.</b> Camera analysis runs entirely in your browser. Audio is converted to text by your browser&apos;s speech recognition; we never receive audio recordings.</li>
          <li>Any emotion, &quot;confidence&quot; or personality inference. We only measure simple delivery cues.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold text-slate-900">Who processes your text</h2>
        <p>
          To generate questions and feedback, your project profile and answers are sent to an AI model provider through our server (your API keys and ours never reach your browser).
          Browser speech recognition (Chrome/Edge/Safari) may send your voice to that browser vendor&apos;s speech service; use Text mode if you prefer not to.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold text-slate-900">Your controls</h2>
        <ul className="list-disc space-y-1 pl-6">
          <li>Delete a single session or project from your dashboard.</li>
          <li><b>Delete all my data</b> on the dashboard removes every project, session, answer, chat and feedback entry.</li>
          <li>Share links (scores only, never answers) are optional and can be revoked at any time.</li>
        </ul>
      </section>

      <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
        All feedback is <b>practice feedback, not a grade prediction</b>. AI can be wrong; use it as one input alongside your supervisor.
      </p>
      <p>
        <Link href="/" className="text-blue-700 underline">Back to home</Link>
      </p>
    </main>
  )
}
