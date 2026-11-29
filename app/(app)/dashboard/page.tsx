"use client"

import Link from "next/link"
import { useCallback, useEffect, useMemo, useState } from "react"
import { ScoreTrendChart } from "@/components/ScoreTrendChart"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Modal } from "@/components/ui/modal"
import { Skeleton } from "@/components/ui/skeleton"
import { useToast } from "@/components/ui/toast"
import { api } from "@/lib/client-api"
import { getSupabase } from "@/lib/supabase/client"
import type { PracticeMode, SessionRow } from "@/lib/types"
import { cn } from "@/lib/utils"

type SessionLite = Pick<
  SessionRow,
  "id" | "project_id" | "mode" | "difficulty" | "practice_mode" | "requested_practice_mode" | "confidence_before" | "confidence_after" | "summary_json" | "created_at" | "completed_at"
>

interface ProjectLite {
  id: string
  title: string
  created_at: string
}

const FILTERS: ("all" | PracticeMode)[] = ["all", "text", "voice", "video"]

const MODE_ICON: Record<PracticeMode, string> = { text: "⌨️", voice: "🎙️", video: "📹" }

function mean(nums: number[]): number | null {
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null
}

const fmt = (n: number | null, digits = 1) => (n === null ? "–" : n.toFixed(digits))

export default function DashboardPage() {
  const toast = useToast()
  const [sessions, setSessions] = useState<SessionLite[] | null>(null)
  const [projects, setProjects] = useState<ProjectLite[]>([])
  const [eyeBySession, setEyeBySession] = useState<Record<string, number>>({})
  const [filter, setFilter] = useState<"all" | PracticeMode>("all")
  const [error, setError] = useState<string | null>(null)
  const [confirmAll, setConfirmAll] = useState(false)
  const [deletingAll, setDeletingAll] = useState(false)

  const load = useCallback(async () => {
    const supabase = getSupabase()
    const [s, p, v] = await Promise.all([
      supabase
        .from("sessions")
        .select("id, project_id, mode, difficulty, practice_mode, requested_practice_mode, confidence_before, confidence_after, summary_json, created_at, completed_at")
        .order("created_at", { ascending: false }),
      supabase.from("projects").select("id, title, created_at").order("created_at", { ascending: false }),
      supabase.from("turns").select("session_id, video_metrics_json").not("video_metrics_json", "is", null),
    ])
    if (s.error || p.error) {
      setError(s.error?.code === "42P01" || p.error?.code === "42P01" ? "The database isn't set up yet. Run supabase/schema.sql in Supabase." : "Couldn't load your dashboard. Please refresh.")
      setSessions([])
      return
    }
    setSessions((s.data ?? []) as SessionLite[])
    setProjects((p.data ?? []) as ProjectLite[])

    const grouped: Record<string, number[]> = {}
    for (const row of (v.data ?? []) as { session_id: string; video_metrics_json: { eye_contact_pct: number } | null }[]) {
      if (row.video_metrics_json) (grouped[row.session_id] ??= []).push(row.video_metrics_json.eye_contact_pct)
    }
    setEyeBySession(Object.fromEntries(Object.entries(grouped).map(([k, arr]) => [k, mean(arr)!])))
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  const completed = useMemo(() => (sessions ?? []).filter((s) => s.summary_json?.overall), [sessions])
  const filtered = useMemo(() => (sessions ?? []).filter((s) => filter === "all" || s.practice_mode === filter), [sessions, filter])
  const filteredCompleted = useMemo(() => filtered.filter((s) => s.summary_json?.overall), [filtered])

  const stats = useMemo(
    () => ({
      clarity: mean(completed.map((s) => s.summary_json!.overall.clarity)),
      structure: mean(completed.map((s) => s.summary_json!.overall.structure)),
      relevance: mean(completed.map((s) => s.summary_json!.overall.relevance)),
      before: mean(completed.filter((s) => s.confidence_before && s.confidence_after).map((s) => s.confidence_before!)),
      after: mean(completed.filter((s) => s.confidence_before && s.confidence_after).map((s) => s.confidence_after!)),
    }),
    [completed]
  )

  const rubricData = useMemo(
    () =>
      [...filteredCompleted].reverse().map((s, i) => ({
        label: `${i + 1}`,
        date: new Date(s.created_at).toLocaleDateString(),
        Clarity: s.summary_json!.overall.clarity,
        Structure: s.summary_json!.overall.structure,
        Relevance: s.summary_json!.overall.relevance,
      })),
    [filteredCompleted]
  )

  const confidenceData = useMemo(
    () =>
      [...completed]
        .filter((s) => s.confidence_before && s.confidence_after)
        .reverse()
        .map((s, i) => ({ label: `${i + 1}`, Before: s.confidence_before, After: s.confidence_after })),
    [completed]
  )

  // Eye-contact trend uses Video sessions only.
  const eyeData = useMemo(
    () =>
      [...(sessions ?? [])]
        .filter((s) => s.practice_mode === "video" && eyeBySession[s.id] !== undefined)
        .reverse()
        .map((s, i) => ({ label: `${i + 1}`, "Eye contact estimate (%)": Math.round(eyeBySession[s.id]) })),
    [sessions, eyeBySession]
  )

  const projectTitle = (id: string | null) => projects.find((p) => p.id === id)?.title ?? "Deleted project"

  const deleteSession = async (id: string) => {
    if (!confirm("Delete this session and its answers?")) return
    try {
      await api(`/api/session/${id}`, { method: "DELETE" })
      setSessions((cur) => (cur ?? []).filter((s) => s.id !== id))
      toast.success("Session deleted.")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete the session.")
    }
  }

  const deleteProject = async (id: string) => {
    if (!confirm("Delete this project and ALL of its practice sessions?")) return
    try {
      await api(`/api/project/${id}`, { method: "DELETE" })
      toast.success("Project deleted.")
      load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete the project.")
    }
  }

  const deleteAll = async () => {
    setDeletingAll(true)
    try {
      await api("/api/account-data", { method: "DELETE" })
      setSessions([])
      setProjects([])
      setEyeBySession({})
      setConfirmAll(false)
      toast.success("All your data was deleted.")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete your data.")
    } finally {
      setDeletingAll(false)
    }
  }

  if (sessions === null) {
    return (
      <div className="space-y-6" aria-busy="true">
        <Skeleton className="h-10 w-1/3" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}
        </div>
        <Skeleton className="h-72" />
      </div>
    )
  }

  const empty = sessions.length === 0 && projects.length === 0

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Your dashboard</h1>
          <p className="text-slate-600">Track your rubric scores, delivery and confidence across practice sessions.</p>
        </div>
        <Button asChild className="h-12 px-6 text-base">
          <Link href={projects.length ? "/session/new" : "/project/new"}>{projects.length ? "Start new session" : "Add my project"}</Link>
        </Button>
      </div>

      {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      {empty && !error && (
        <Card className="border-blue-200 bg-blue-50">
          <CardContent className="space-y-4 p-6">
            <h2 className="text-lg font-semibold text-slate-900">Welcome! Here&apos;s how it works</h2>
            <ol className="grid gap-3 sm:grid-cols-3">
              {[
                ["1. Upload", "Add your FYP report or paste a summary, then review the profile."],
                ["2. Practise", "Answer the examiner by text, voice or camera."],
                ["3. Review", "See scores, delivery numbers and a practice plan. Retry and improve."],
              ].map(([t, b]) => (
                <li key={t} className="rounded-lg bg-white p-4">
                  <p className="font-semibold text-slate-900">{t}</p>
                  <p className="text-sm text-slate-600">{b}</p>
                </li>
              ))}
            </ol>
            <Button asChild><Link href="/project/new">Get started</Link></Button>
          </CardContent>
        </Card>
      )}

      <section aria-label="Averages" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Average clarity", fmt(stats.clarity) + " / 5"],
          ["Average structure", fmt(stats.structure) + " / 5"],
          ["Average relevance", fmt(stats.relevance) + " / 5"],
          ["Confidence before → after", `${fmt(stats.before)} → ${fmt(stats.after)}`],
        ].map(([label, value]) => (
          <Card key={label}>
            <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-slate-600">{label}</CardTitle></CardHeader>
            <CardContent><div className="text-2xl font-bold tabular-nums">{value}</div></CardContent>
          </Card>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-base">Rubric score trend{filter !== "all" ? ` (${filter} sessions)` : ""}</CardTitle></CardHeader>
          <CardContent>
            {rubricData.length === 0 ? (
              <p className="flex h-40 items-center justify-center text-slate-500">Finish a session to see your trend here.</p>
            ) : (
              <ScoreTrendChart
                data={rubricData}
                xKey="label"
                ariaLabel="Line chart of clarity, structure and relevance scores per session"
                series={[
                  { key: "Clarity", name: "Clarity", color: "#2563eb" },
                  { key: "Structure", name: "Structure", color: "#16a34a" },
                  { key: "Relevance", name: "Relevance", color: "#d97706" },
                ]}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Confidence before vs after (1-5)</CardTitle></CardHeader>
          <CardContent>
            {confidenceData.length === 0 ? (
              <p className="flex h-32 items-center justify-center text-slate-500">Shown once you finish a session.</p>
            ) : (
              <ScoreTrendChart
                data={confidenceData}
                height={220}
                domain={[1, 5]}
                ariaLabel="Line chart of confidence before and after each session"
                series={[
                  { key: "Before", name: "Before", color: "#94a3b8" },
                  { key: "After", name: "After", color: "#7c3aed" },
                ]}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Eye-contact estimate (Video sessions only)</CardTitle></CardHeader>
          <CardContent>
            {eyeData.length === 0 ? (
              <p className="flex h-32 items-center justify-center px-4 text-center text-slate-500">Try a Video-mode session to see how your on-camera delivery changes over time.</p>
            ) : (
              <ScoreTrendChart
                data={eyeData}
                height={220}
                domain={[0, 100]}
                ariaLabel="Line chart of eye-contact estimate across video sessions"
                series={[{ key: "Eye contact estimate (%)", name: "Eye contact estimate (%)", color: "#0891b2" }]}
              />
            )}
          </CardContent>
        </Card>
      </div>

      <section className="space-y-3">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <h2 className="text-xl font-bold text-slate-900">Past sessions</h2>
          <div role="group" aria-label="Filter by practice mode" className="inline-flex rounded-lg bg-slate-200 p-1">
            {FILTERS.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={filter === m}
                onClick={() => setFilter(m)}
                className={cn("rounded-md px-3 py-1 text-xs font-semibold capitalize", filter === m ? "bg-white text-slate-900 shadow-sm" : "text-slate-700 hover:text-slate-900")}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <Card><CardContent className="p-8 text-center text-slate-500">{sessions.length === 0 ? "No sessions yet. Your first one takes about 10 minutes." : "No sessions for this filter."}</CardContent></Card>
        ) : (
          <ul className="space-y-3">
            {filtered.map((s) => {
              const o = s.summary_json?.overall
              const done = !!s.summary_json
              return (
                <li key={s.id}>
                  <Card>
                    <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="secondary" className="capitalize">{MODE_ICON[s.practice_mode]} {s.practice_mode}</Badge>
                          <Badge variant="outline" className="uppercase">{s.mode}</Badge>
                          {s.requested_practice_mode && s.requested_practice_mode !== s.practice_mode && <Badge variant="warning">switched from {s.requested_practice_mode}</Badge>}
                          {s.practice_mode === "video" && eyeBySession[s.id] !== undefined && <Badge variant="success">Eye contact ~{Math.round(eyeBySession[s.id])}%</Badge>}
                          <span className="text-xs text-slate-500">{new Date(s.created_at).toLocaleString()}</span>
                        </div>
                        <p className="text-sm font-medium text-slate-800">{projectTitle(s.project_id)}</p>
                        <p className="text-sm text-slate-600">
                          {o ? `Clarity ${o.clarity} · Structure ${o.structure} · Relevance ${o.relevance}` : "In progress, not finished yet"}
                        </p>
                      </div>
                      <div className="flex gap-2 sm:justify-end">
                        <Button variant="outline" size="sm" asChild>
                          <Link href={done ? `/session/${s.id}/summary` : `/session/${s.id}`}>{done ? "View summary" : "Resume"}</Link>
                        </Button>
                        <Button variant="ghost" size="sm" className="text-red-700" onClick={() => deleteSession(s.id)}>Delete</Button>
                      </div>
                    </CardContent>
                  </Card>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {projects.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-bold text-slate-900">Your projects</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {projects.map((p) => (
              <li key={p.id}>
                <Card>
                  <CardContent className="flex items-center justify-between gap-3 p-4">
                    <span className="min-w-0 truncate font-medium text-slate-900">{p.title}</span>
                    <div className="flex shrink-0 gap-1">
                      <Button size="sm" variant="outline" asChild><Link href={`/session/new?project=${p.id}`}>Practise</Link></Button>
                      <Button size="sm" variant="ghost" asChild><Link href={`/project/new?edit=${p.id}`}>Edit</Link></Button>
                      <Button size="sm" variant="ghost" className="text-red-700" onClick={() => deleteProject(p.id)}>Delete</Button>
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-xl border border-red-200 bg-white p-4">
        <h2 className="font-semibold text-slate-900">Your data</h2>
        <p className="mt-1 text-sm text-slate-600">We store your project profile and session results only. No video or PDF is ever stored. <Link href="/privacy" className="underline">Read more</Link>.</p>
        <Button variant="destructive" size="sm" className="mt-3" onClick={() => setConfirmAll(true)}>Delete all my data</Button>
      </section>

      <Modal
        open={confirmAll}
        onClose={() => !deletingAll && setConfirmAll(false)}
        title="Delete all your data?"
        description="This permanently removes every project, session, answer, chat and feedback entry. This can't be undone."
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmAll(false)} disabled={deletingAll}>Cancel</Button>
            <Button variant="destructive" onClick={deleteAll} disabled={deletingAll}>{deletingAll ? "Deleting…" : "Yes, delete everything"}</Button>
          </>
        }
      >
        <p className="text-sm text-slate-700">Your sign-in account stays, so you can start fresh any time.</p>
      </Modal>
    </div>
  )
}
