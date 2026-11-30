import Link from "next/link"
import { Button } from "@/components/ui/button"

const steps = [
  { n: "1", title: "Upload or paste", body: "Add your FYP report (PDF) or a short summary. You review and edit the profile before anything is saved." },
  { n: "2", title: "Face the examiner", body: "Answer questions by text, voice or on camera, in English or Urdu-English mix. The examiner follows up on vague answers." },
  { n: "3", title: "Review & improve", body: "Get clarity, structure and relevance feedback, delivery numbers, and a practice plan. Retry weak answers and watch your progress." },
]

export default function Home() {
  return (
    <main className="bg-gradient-to-b from-blue-50 to-slate-50">
      <section className="mx-auto max-w-4xl px-6 py-16 text-center sm:py-24">
        <p className="mb-3 inline-block rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800">Free for students</p>
        <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">Practice your FYP defense before the real panel does.</h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-600">
          An AI examiner that asks questions about <i>your own</i> project, follows up on vague answers, and shows you how to sound clearer, calmer and better organised.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild size="lg" className="h-12 px-8 text-base">
            <Link href="/dashboard">Start practising</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="h-12 px-8 text-base">
            <Link href="/login">Sign in</Link>
          </Button>
        </div>
        <p className="mt-4 text-sm text-slate-600">Text, voice or video practice · English & Roman Urdu · Video never leaves your device</p>
      </section>

      <section className="mx-auto grid max-w-5xl gap-4 px-6 pb-16 sm:grid-cols-3">
        {steps.map((s) => (
          <div key={s.n} className="rounded-xl border bg-white p-5 text-left shadow-sm">
            <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">{s.n}</div>
            <h2 className="font-semibold text-slate-900">{s.title}</h2>
            <p className="mt-1 text-sm text-slate-600">{s.body}</p>
          </div>
        ))}
      </section>
    </main>
  )
}
