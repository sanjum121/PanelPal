"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, useEffect, useState } from "react"
import { ConsentDialog } from "@/components/ConsentDialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/components/ui/toast"
import { api } from "@/lib/client-api"
import { isSpeechRecognitionSupported } from "@/lib/speech"
import { getSupabase } from "@/lib/supabase/client"
import type { Difficulty, ExamMode, Language, Persona, PracticeMode } from "@/lib/types"
import { cn } from "@/lib/utils"

const LS_MODE = "fyp.lastPracticeMode"
const LS_CONSENT = "fyp.videoConsentSeen"

const PRACTICE_CARDS: { id: PracticeMode; icon: string; title: string; blurb: string; stored: string }[] = [
  { id: "text", icon: "⌨️", title: "Text", blurb: "Read the question and type your answer. Works everywhere.", stored: "Stored: your answers and scores." },
  {
    id: "voice",
    icon: "🎙️",
    title: "Voice only",
    blurb: "Read the question and answer out loud (English or Urdu). Adds pace, pauses and filler words. Camera is never turned on.",
    stored: "Stored: transcript, scores and speech numbers. No audio.",
  },
  {
    id: "video",
    icon: "📹",
    title: "Video",
    blurb: "Voice plus your webcam, like a real panel. Adds an eye-contact estimate and head steadiness.",
    stored: "Video stays on your device. Only numbers are saved.",
  },
]

const selectCls =
  "h-10 w-full rounded-md border border-input bg-white px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"

interface ProjectOption {
  id: string
  title: string
}

function SetupForm() {
  const router = useRouter()
  const params = useSearchParams()
  const toast = useToast()

  const [projects, setProjects] = useState<ProjectOption[] | null>(null)
  const [projectId, setProjectId] = useState(params.get("project") ?? "")
  const [mode, setMode] = useState<ExamMode>("fyp")
  const [difficulty, setDifficulty] = useState<Difficulty>("standard")
  const [persona, setPersona] = useState<Persona>("balanced")
  const [language, setLanguage] = useState<Language>("en")
  const [contextText, setContextText] = useState("")
  const [practice, setPractice] = useState<PracticeMode>("text")
  const [confidence, setConfidence] = useState<number | null>(null)
  const [consentOpen, setConsentOpen] = useState(false)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [voiceSupported, setVoiceSupported] = useState(true)

  useEffect(() => {
    // Browser-only values are read after mount (avoids a hydration mismatch).
    Promise.resolve().then(() => {
      const saved = localStorage.getItem(LS_MODE) as PracticeMode | null
      // Last-used mode is the default, but never auto-select Video without a fresh consent step.
      if (saved === "text" || saved === "voice") setPractice(saved)
      setVoiceSupported(isSpeechRecognitionSupported())
    })
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const { data, error: err } = await getSupabase().from("projects").select("id, title").order("created_at", { ascending: false })
      if (cancelled) return
      if (err) {
        toast.error("Couldn't load your projects.")
        setProjects([])
        return
      }
      const list = (data ?? []) as ProjectOption[]
      setProjects(list)
      setProjectId((cur) => (cur && list.some((p) => p.id === cur) ? cur : (list[0]?.id ?? "")))
    })()
    return () => {
      cancelled = true
    }
  }, [toast])

  const pickPractice = (p: PracticeMode) => {
    if (p === "video" && !localStorage.getItem(LS_CONSENT)) {
      setConsentOpen(true)
      return
    }
    setPractice(p)
  }

  const start = async () => {
    if (!projectId) return setError("Choose a project first.")
    if (confidence === null) return setError("Tell us how confident you feel right now (1-5). We'll compare it after the session.")
    setError(null)
    setStarting(true)
    try {
      const { id } = await api<{ id: string }>("/api/session", {
        method: "POST",
        json: {
          projectId,
          mode,
          difficulty,
          persona,
          language,
          practice_mode: practice,
          confidence_before: confidence,
          context_text: mode !== "fyp" && contextText.trim() ? contextText.trim() : undefined,
        },
      })
      localStorage.setItem(LS_MODE, practice)
      router.push(`/session/${id}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start the session.")
      setStarting(false)
    }
  }

  if (projects === null) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-96 w-full" />
      </div>
    )
  }

  if (projects.length === 0) {
    return (
      <Card className="mx-auto max-w-xl text-center">
        <CardHeader>
          <CardTitle>Add your project first</CardTitle>
          <CardDescription>The examiner asks questions about your own project, so we need a short profile to start.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild className="h-11 px-6">
            <Link href="/project/new">Add my project</Link>
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Start a practice session</h1>
        <p className="text-slate-600">Choose how you want to practise. You can change the mode between sessions.</p>
      </div>

      <Card>
        <CardContent className="space-y-5 p-5 sm:p-6">
          <div className="space-y-1.5">
            <Label htmlFor="project">Project</Label>
            <select id="project" className={selectCls} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="mode">Examiner mode</Label>
              <select id="mode" className={selectCls} value={mode} onChange={(e) => setMode(e.target.value as ExamMode)}>
                <option value="fyp">FYP defense panel</option>
                <option value="viva">Course viva</option>
                <option value="hr">HR / job interview</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="difficulty">Difficulty</Label>
              <select id="difficulty" className={selectCls} value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>
                <option value="friendly">Friendly: gentle, fewer follow-ups</option>
                <option value="standard">Standard</option>
                <option value="strict">Strict: pushes on vague answers</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="persona">Examiner persona</Label>
              <select id="persona" className={selectCls} value={persona} onChange={(e) => setPersona(e.target.value as Persona)}>
                <option value="balanced">Balanced</option>
                <option value="technical">Technical</option>
                <option value="skeptical">Skeptical</option>
                <option value="supportive">Supportive</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="language">Language</Label>
              <select id="language" className={selectCls} value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
                <option value="en">English</option>
                <option value="ur-en">Urdu-English mix (Roman Urdu)</option>
              </select>
            </div>
          </div>

          {language === "ur-en" && practice !== "text" && (
            <p className="rounded-md bg-amber-50 p-2 text-sm text-amber-900">
              In Voice mode you can speak in Urdu or mix Urdu and English: choose &quot;Urdu + English mixed&quot; in the speech-language menu on the session screen (needs Chrome or Edge). Your words are shown in English letters (Roman Urdu), and you can fix any word before you submit. You can also switch to Text mode and type in Roman Urdu.
            </p>
          )}

          {mode !== "fyp" && (
            <div className="space-y-1.5">
              <Label htmlFor="context">{mode === "hr" ? "Job description (optional)" : "Course / topic (optional)"}</Label>
              <Textarea
                id="context"
                value={contextText}
                maxLength={3000}
                onChange={(e) => setContextText(e.target.value)}
                placeholder={mode === "hr" ? "Paste the job ad so questions are tailored to the role." : "e.g. Operating Systems: scheduling, deadlocks, memory management"}
              />
            </div>
          )}
        </CardContent>
      </Card>

      <section aria-labelledby="practice-heading" className="space-y-3">
        <h2 id="practice-heading" className="text-lg font-semibold text-slate-900">
          How do you want to practise?
        </h2>
        <div role="radiogroup" aria-labelledby="practice-heading" className="grid gap-3 sm:grid-cols-3">
          {PRACTICE_CARDS.map((c) => {
            const selected = practice === c.id
            return (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => pickPractice(c.id)}
                className={cn(
                  "flex flex-col gap-2 rounded-xl border-2 bg-white p-4 text-left transition-colors",
                  selected ? "border-blue-600 bg-blue-50" : "border-slate-200 hover:border-blue-300"
                )}
              >
                <span className="text-3xl" aria-hidden>
                  {c.icon}
                </span>
                <span className="font-semibold text-slate-900">{c.title}</span>
                <span className="text-sm text-slate-700">{c.blurb}</span>
                <span className="mt-auto text-xs font-medium text-emerald-800">{c.stored}</span>
              </button>
            )
          })}
        </div>
        {practice !== "text" && !voiceSupported && (
          <p className="rounded-md bg-amber-50 p-2 text-sm text-amber-900">
            This browser doesn&apos;t support speech recognition (use Chrome or Edge for Voice/Video). You can still start. We&apos;ll continue in Text mode automatically.
          </p>
        )}
        {practice === "video" && (
          <p className="text-xs text-slate-600">Reminder: your camera turns on only for this session. Video is analysed on your device and is never uploaded or saved.</p>
        )}
      </section>

      <Card>
        <CardContent className="space-y-3 p-5 sm:p-6">
          <p id="conf-label" className="font-medium text-slate-900">
            How confident do you feel about your defense right now?
          </p>
          <div role="radiogroup" aria-labelledby="conf-label" className="flex gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={confidence === n}
                onClick={() => setConfidence(n)}
                className={cn(
                  "h-11 w-11 rounded-full border-2 text-base font-semibold",
                  confidence === n ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white text-slate-800 hover:border-blue-400"
                )}
              >
                {n}
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-500">1 = not at all, 5 = very. We&apos;ll ask again at the end so you can see your progress.</p>
        </CardContent>
      </Card>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={start} disabled={starting} className="h-12 px-8 text-base">
          {starting ? "Starting…" : "Begin examination"}
        </Button>
        <Button asChild variant="ghost">
          <Link href="/project/new">Add another project</Link>
        </Button>
      </div>

      <ConsentDialog
        open={consentOpen}
        onAccept={() => {
          localStorage.setItem(LS_CONSENT, "1")
          setPractice("video")
          setConsentOpen(false)
        }}
        onDecline={() => {
          setPractice("voice")
          setConsentOpen(false)
        }}
      />
    </div>
  )
}

export default function NewSessionPage() {
  return (
    <Suspense fallback={<Skeleton className="mx-auto h-96 max-w-3xl" />}>
      <SetupForm />
    </Suspense>
  )
}
