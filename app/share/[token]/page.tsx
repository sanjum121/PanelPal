import Link from "next/link"
import { notFound } from "next/navigation"
import { Badge } from "@/components/ui/badge"
import { createAdminClient } from "@/lib/supabase/admin"
import type { SessionSummary } from "@/lib/types"

export const dynamic = "force-dynamic"
export const metadata = { title: "Shared practice summary | AI Examiner", robots: { index: false, follow: false } }

/** Public, read-only, SCORES ONLY. Never shows questions, answers, project text or any personal data. */
export default async function SharedSummaryPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) notFound()

  let session: { practice_mode: string; mode: string; difficulty: string; created_at: string; confidence_before: number | null; confidence_after: number | null; summary_json: SessionSummary | null } | null = null
  try {
    const admin = createAdminClient()
    const { data } = await admin
      .from("sessions")
      .select("practice_mode, mode, difficulty, created_at, confidence_before, confidence_after, summary_json")
      .eq("share_token", token)
      .maybeSingle()
    session = data
  } catch {
    notFound()
  }
  if (!session?.summary_json) notFound()
  const o = session.summary_json.overall

  return (
    <main className="mx-auto max-w-2xl space-y-6 px-6 py-12">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Practice session summary</h1>
        <p className="text-slate-600">Shared by a student using AI Examiner · {new Date(session.created_at).toLocaleDateString()}</p>
        <div className="mt-2 flex gap-2">
          <Badge variant="secondary" className="capitalize">{session.practice_mode} mode</Badge>
          <Badge variant="outline" className="uppercase">{session.mode}</Badge>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {[["Clarity", o.clarity], ["Structure", o.structure], ["Relevance", o.relevance]].map(([l, v]) => (
          <div key={l as string} className="rounded-xl border bg-white p-4 text-center">
            <div className="text-3xl font-bold tabular-nums">{(v as number).toFixed(1)}<span className="text-base font-medium text-slate-500"> / 5</span></div>
            <div className="text-sm text-slate-600">{l}</div>
          </div>
        ))}
      </div>
      {session.confidence_before && session.confidence_after && (
        <p className="text-sm text-slate-700">Self-rated confidence: {session.confidence_before} → {session.confidence_after} (out of 5)</p>
      )}
      <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Practice feedback only. Not a grade prediction. Answers and project details are private and are not shown here.</p>
      <Link href="/" className="text-blue-700 underline">Practise your own defense →</Link>
    </main>
  )
}
