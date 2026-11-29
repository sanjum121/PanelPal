"use client"

import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { DeliveryCard } from "@/components/DeliveryCard"
import { FeedbackCard } from "@/components/FeedbackCard"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/components/ui/toast"
import { api } from "@/lib/client-api"
import { SITE_URL } from "@/lib/env"
import { effectiveTurns, flowTurns } from "@/lib/flow"
import { STAGE_LABELS } from "@/lib/prompts"
import { getSupabase } from "@/lib/supabase/client"
import type { ChatMessageRow, SessionRow, SessionSummary, TurnRow } from "@/lib/types"

function Score({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border bg-white p-4 text-center">
      <div className="text-3xl font-bold tabular-nums text-slate-900">
        {value.toFixed(1)}
        <span className="text-base font-medium text-slate-500"> / 5</span>
      </div>
      <div className="text-sm text-slate-600">{label}</div>
    </div>
  )
}

function avg(nums: number[]): number | null {
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null
}

export default function SummaryPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const toast = useToast()

  const [session, setSession] = useState<SessionRow | null>(null)
  const [turns, setTurns] = useState<TurnRow[]>([])
  const [title, setTitle] = useState("")
  const [summary, setSummary] = useState<SessionSummary | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [chat, setChat] = useState<ChatMessageRow[]>([])
  const [remaining, setRemaining] = useState<number | null>(null)
  const [message, setMessage] = useState("")
  const [sending, setSending] = useState(false)
  const chatEnd = useRef<HTMLDivElement>(null)

  const [useful, setUseful] = useState<boolean | null>(null)
  const [comment, setComment] = useState("")
  const [feedbackSent, setFeedbackSent] = useState(false)
  const [shareToken, setShareToken] = useState<string | null>(null)
  const [sharing, setSharing] = useState(false)

  const load = useCallback(async () => {
    const supabase = getSupabase()
    const { data: s, error: sErr } = await supabase.from("sessions").select("*").eq("id", id).maybeSingle()
    if (sErr || !s) {
      setError("We couldn't find that session.")
      return
    }
    const sess = s as SessionRow
    setSession(sess)
    setShareToken(sess.share_token)

    const [{ data: t }, { data: p }] = await Promise.all([
      supabase.from("turns").select("*").eq("session_id", id).order("idx", { ascending: true }),
      sess.project_id ? supabase.from("projects").select("title").eq("id", sess.project_id).maybeSingle() : Promise.resolve({ data: null }),
    ])
    setTurns((t ?? []) as TurnRow[])
    setTitle((p as { title?: string } | null)?.title ?? "Practice session")

    // Generate (or fetch the cached) summary. Scores are computed server-side.
    try {
      const sum = sess.summary_json ?? (await api<SessionSummary>("/api/summary", { method: "POST", json: { sessionId: id } }))
      setSummary(sum)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not build the summary.")
    }

    try {
      const c = await api<{ messages: ChatMessageRow[]; remaining: number }>(`/api/chat?sessionId=${id}`)
      setChat(c.messages)
      setRemaining(c.remaining)
    } catch {
      /* chat history is optional */
    }
  }, [id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ behavior: "smooth", block: "nearest" })
  }, [chat.length])

  const used = useMemo(() => effectiveTurns(turns), [turns])
  const questions = useMemo(() => flowTurns(turns).filter((t) => t.answer), [turns])

  const delivery = useMemo(() => {
    const wpm = avg(used.map((t) => t.metrics_json?.wpm).filter((n): n is number => typeof n === "number"))
    const filler = avg(used.map((t) => t.metrics_json?.filler_rate).filter((n): n is number => typeof n === "number"))
    const eye = avg(used.map((t) => t.video_metrics_json?.eye_contact_pct).filter((n): n is number => typeof n === "number"))
    const steady = avg(used.map((t) => t.video_metrics_json?.head_steadiness).filter((n): n is number => typeof n === "number"))
    return { wpm, filler, eye, steady }
  }, [used])

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    const text = message.trim()
    if (!text || sending) return
    setSending(true)
    const optimistic: ChatMessageRow = { id: `tmp-${Date.now()}`, role: "user", content: text, created_at: new Date().toISOString() }
    setChat((c) => [...c, optimistic])
    setMessage("")
    try {
      const res = await api<{ reply: string; remaining: number }>("/api/chat", { method: "POST", json: { sessionId: id, message: text } })
      setChat((c) => [...c, { id: `r-${Date.now()}`, role: "assistant", content: res.reply, created_at: new Date().toISOString() }])
      setRemaining(res.remaining)
    } catch (err) {
      setChat((c) => c.filter((m) => m.id !== optimistic.id))
      setMessage(text)
      toast.error(err instanceof Error ? err.message : "Could not send your question.")
    } finally {
      setSending(false)
    }
  }

  const toggleShare = async () => {
    setSharing(true)
    try {
      const res = await api<{ share_token: string | null }>(`/api/session/${id}`, { method: "PATCH", json: { share: !shareToken } })
      setShareToken(res.share_token)
      toast.success(res.share_token ? "Share link created. Anyone with the link sees scores only." : "Sharing turned off. The old link no longer works.")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update sharing.")
    } finally {
      setSharing(false)
    }
  }

  const shareUrl = shareToken ? `${typeof window !== "undefined" ? window.location.origin : SITE_URL}/share/${shareToken}` : ""

  const sendFeedback = async () => {
    if (useful === null) return
    try {
      await api("/api/feedback", { method: "POST", json: { sessionId: id, useful, comment: comment || undefined } })
      setFeedbackSent(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send feedback.")
    }
  }

  const deleteSession = async () => {
    if (!confirm("Delete this session and all its answers? This cannot be undone.")) return
    try {
      await api(`/api/session/${id}`, { method: "DELETE" })
      router.push("/dashboard")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete the session.")
    }
  }

  if (error && !summary) {
    return (
      <Card className="mx-auto max-w-xl">
        <CardContent className="space-y-4 p-6 text-center">
          <p role="alert" className="text-slate-800">
            {error}
          </p>
          <div className="flex justify-center gap-3">
            <Button onClick={() => { setError(null); load() }}>Try again</Button>
            <Button variant="outline" asChild>
              <Link href="/dashboard">Dashboard</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!session || !summary) {
    return (
      <div className="mx-auto max-w-4xl space-y-4" aria-busy="true">
        <p className="text-sm text-slate-600">Building your summary…</p>
        <Skeleton className="h-10 w-1/2" />
        <div className="grid gap-3 sm:grid-cols-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-48" />
      </div>
    )
  }

  const shift =
    session.confidence_before && session.confidence_after ? session.confidence_after - session.confidence_before : null

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Session summary</h1>
          <p className="text-slate-600">
            {title} · {new Date(session.created_at).toLocaleDateString()}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge variant="secondary" className="capitalize">{session.practice_mode} mode</Badge>
            <Badge variant="outline" className="capitalize">{session.mode} · {session.difficulty}</Badge>
            {session.requested_practice_mode && session.requested_practice_mode !== session.practice_mode && (
              <Badge variant="warning">Started in {session.requested_practice_mode}</Badge>
            )}
          </div>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <Button asChild><Link href="/session/new">Practise again</Link></Button>
          <Button variant="outline" asChild><Link href="/dashboard">Dashboard</Link></Button>
        </div>
      </div>

      {summary.fallback && (
        <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          The AI coach was unavailable, so this summary was built from your scores. Your scores are accurate; the wording is simpler than usual.
        </p>
      )}

      <section aria-label="Overall scores" className="grid gap-3 sm:grid-cols-4">
        <Score label="Clarity" value={summary.overall.clarity} />
        <Score label="Structure" value={summary.overall.structure} />
        <Score label="Relevance" value={summary.overall.relevance} />
        <div className="rounded-xl border bg-white p-4 text-center">
          <div className="text-3xl font-bold tabular-nums text-slate-900">
            {session.confidence_before ?? "–"} → {session.confidence_after ?? "–"}
          </div>
          <div className="text-sm text-slate-600">
            Confidence (1-5){shift !== null && shift !== 0 ? `, ${shift > 0 ? "+" : ""}${shift}` : ""}
          </div>
        </div>
      </section>
      <p className="-mt-3 text-xs text-slate-500">Practice feedback, not a grade prediction. Averages over {summary.answered} answered question{summary.answered === 1 ? "" : "s"}.</p>

      {(delivery.wpm !== null || delivery.filler !== null || delivery.eye !== null) && (
        <Card>
          <CardHeader><CardTitle className="text-base">Delivery at a glance</CardTitle></CardHeader>
          <CardContent className="flex flex-wrap gap-2 text-sm">
            {delivery.filler !== null && <Badge variant="secondary">{delivery.filler.toFixed(1)} filler words per 100 words</Badge>}
            {delivery.wpm !== null && <Badge variant="secondary">{Math.round(delivery.wpm)} WPM average (comfortable: 110-160)</Badge>}
            {delivery.eye !== null && <Badge variant="secondary">Eye-contact estimate {Math.round(delivery.eye)}%</Badge>}
            {delivery.steady !== null && <Badge variant="secondary">Head steadiness {Math.round(delivery.steady)}</Badge>}
          </CardContent>
        </Card>
      )}

      <section className="grid gap-4 md:grid-cols-3">
        {[
          { title: "Top strengths", items: summary.strengths, tone: "text-emerald-800", ordered: false },
          { title: "Things to improve", items: summary.improvements, tone: "text-amber-800", ordered: false },
          { title: "Your practice plan", items: summary.practice_plan, tone: "text-blue-800", ordered: true },
        ].map((b) => (
          <Card key={b.title}>
            <CardHeader><CardTitle className={`text-base ${b.tone}`}>{b.title}</CardTitle></CardHeader>
            <CardContent>
              {b.ordered ? (
                <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-800">{b.items.map((i, k) => <li key={k}>{i}</li>)}</ol>
              ) : (
                <ul className="list-disc space-y-2 pl-5 text-sm text-slate-800">{b.items.map((i, k) => <li key={k}>{i}</li>)}</ul>
              )}
            </CardContent>
          </Card>
        ))}
      </section>

      <section aria-label="Question by question" className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Question by question</h2>
        {questions.map((q, i) => {
          const attempts = turns.filter((t) => t.retry_of === q.id && t.answer && t.scores_json).sort((a, b) => a.idx - b.idx)
          const latest = attempts.at(-1) ?? q
          return (
            <details key={q.id} className="group rounded-xl border bg-white p-4" open={questions.length <= 2}>
              <summary className="cursor-pointer list-none">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-slate-900">{i + 1}. {q.question}</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-2 text-xs">
                  <Badge variant="outline">{STAGE_LABELS[q.stage ?? ""] ?? q.stage}</Badge>
                  {q.is_followup && <Badge variant="warning">Follow-up</Badge>}
                  {latest.scores_json && (
                    <Badge variant="secondary">
                      {latest.scores_json.clarity}/{latest.scores_json.structure}/{latest.scores_json.relevance}
                    </Badge>
                  )}
                  {attempts.length > 0 && <Badge variant="success">{attempts.length} retr{attempts.length === 1 ? "y" : "ies"}</Badge>}
                </div>
              </summary>
              <div className="mt-4 space-y-3">
                <div className="rounded-md bg-slate-50 p-3 text-sm text-slate-800">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Your answer</p>
                  {q.answer}
                </div>
                {q.scores_json && <FeedbackCard evaluation={q.scores_json} metrics={q.metrics_json} practiceMode={session.practice_mode} title="First attempt" />}
                {q.video_metrics_json && <DeliveryCard video={q.video_metrics_json} />}
                {attempts.map((a, k) => (
                  <div key={a.id} className="space-y-2">
                    <div className="rounded-md bg-slate-50 p-3 text-sm text-slate-800">
                      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Retry {k + 1}</p>
                      {a.answer}
                    </div>
                    <FeedbackCard
                      evaluation={a.scores_json!}
                      metrics={a.metrics_json}
                      practiceMode={session.practice_mode}
                      previous={(k === 0 ? q : attempts[k - 1]).scores_json}
                      title={`Retry ${k + 1}`}
                    />
                  </div>
                ))}
              </div>
            </details>
          )
        })}
      </section>

      <Card className="no-print">
        <CardHeader><CardTitle className="text-base">Ask your coach about this session</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-slate-600">e.g. &quot;Why did I get 2 on structure?&quot; or &quot;How do I answer the method question better?&quot;</p>
          <div className="max-h-80 space-y-3 overflow-y-auto" aria-live="polite">
            {chat.map((m) => (
              <div key={m.id} className={m.role === "user" ? "ml-auto max-w-[85%] rounded-lg bg-blue-600 px-3 py-2 text-sm text-white" : "mr-auto max-w-[85%] whitespace-pre-wrap rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-900"}>
                {m.content}
              </div>
            ))}
            {sending && <p className="text-sm text-slate-500">Coach is typing…</p>}
            <div ref={chatEnd} />
          </div>
          <form onSubmit={send} className="flex gap-2">
            <Input
              aria-label="Your question"
              value={message}
              maxLength={600}
              disabled={sending || remaining === 0}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={remaining === 0 ? "Chat limit reached for this session" : "Ask a question…"}
            />
            <Button type="submit" disabled={sending || !message.trim() || remaining === 0}>Send</Button>
          </form>
          {remaining !== null && <p className="text-xs text-slate-500">{remaining} question{remaining === 1 ? "" : "s"} left for this session.</p>}
        </CardContent>
      </Card>

      <Card className="no-print">
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" asChild>
              <a href={`/api/export/${id}`} download>Download question bank (.md)</a>
            </Button>
            <Button variant="outline" onClick={() => window.print()}>Print / Save as PDF</Button>
            <Button variant="outline" onClick={toggleShare} disabled={sharing}>
              {shareToken ? "Stop sharing" : "Create share link (scores only)"}
            </Button>
          </div>
          {shareToken && (
            <div className="flex gap-2">
              <Input readOnly aria-label="Share link" value={shareUrl} onFocus={(e) => e.currentTarget.select()} />
              <Button variant="secondary" onClick={() => navigator.clipboard.writeText(shareUrl).then(() => toast.success("Link copied."))}>Copy</Button>
            </div>
          )}
          <p className="text-xs text-slate-500">Shared links show your scores only, never your answers, and can be turned off any time.</p>
        </CardContent>
      </Card>

      <Card className="no-print">
        <CardContent className="space-y-3 p-5">
          {feedbackSent ? (
            <p className="text-sm text-emerald-800">Thank you! Your feedback helps improve the app.</p>
          ) : (
            <>
              <p className="font-medium text-slate-900">Was this session useful?</p>
              <div className="flex gap-2">
                <Button variant={useful === true ? "default" : "outline"} onClick={() => setUseful(true)} aria-pressed={useful === true}>👍 Yes</Button>
                <Button variant={useful === false ? "default" : "outline"} onClick={() => setUseful(false)} aria-pressed={useful === false}>👎 Not really</Button>
              </div>
              {useful !== null && (
                <>
                  <Textarea aria-label="Optional comment" placeholder="Anything we should improve? (optional)" value={comment} maxLength={1000} onChange={(e) => setComment(e.target.value)} className="min-h-[70px]" />
                  <Button onClick={sendFeedback}>Send feedback</Button>
                </>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <div className="no-print flex justify-between text-sm">
        <Button variant="ghost" className="text-red-700" onClick={deleteSession}>Delete this session</Button>
        <Link href="/privacy" className="self-center text-slate-600 underline">Privacy</Link>
      </div>
    </div>
  )
}
