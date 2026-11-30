"use client"

import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"
import { AnswerInput } from "@/components/AnswerInput"
import { CameraPreview, type CameraFailure } from "@/components/CameraPreview"
import { DeliveryCard } from "@/components/DeliveryCard"
import { ExaminerPanel } from "@/components/ExaminerPanel"
import { FeedbackCard } from "@/components/FeedbackCard"
import { VoiceRecorder } from "@/components/VoiceRecorder"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Modal } from "@/components/ui/modal"
import { Skeleton } from "@/components/ui/skeleton"
import { useToast } from "@/components/ui/toast"
import { api, ClientApiError } from "@/lib/client-api"
import type { VideoMetrics } from "@/lib/schemas"
import { checkMicrophone, defaultSpeechLang, type MicStatus, type RecognizerError } from "@/lib/speech"
import { getSupabase } from "@/lib/supabase/client"
import type { VideoAnalyzer } from "@/lib/video-metrics"
import type { AnswerMetrics, PracticeMode, SessionRow, StoredEvaluation } from "@/lib/types"
import { cn } from "@/lib/utils"

interface Current {
  turnId: string
  question: string
  stage: string | null
  isFollowup: boolean
  isRetry: boolean
  number: number
  total: number
}

interface QuestionResponse {
  done: boolean
  total?: number
  turnId?: string
  question?: string
  stage?: string | null
  isFollowup?: boolean
  retryOf?: string | null
  number?: number
}

interface Feedback {
  evaluation: StoredEvaluation
  metrics: AnswerMetrics | null
  video: VideoMetrics | null
  previous: StoredEvaluation | null
  needsFollowup: boolean
}

type Phase = "loading" | "preflight" | "camera-check" | "fetching" | "answering" | "evaluating" | "feedback" | "error"

interface Fallback {
  kind: "mic" | "camera"
  message: string
}

const MODE_LABEL: Record<PracticeMode, string> = { text: "Text mode", voice: "Voice only mode", video: "Video mode" }

const INSECURE = "The camera and microphone only work on HTTPS or on http://localhost. Open the app at http://localhost (not the network address) or use the deployed https link."

const micMessage = (s: Exclude<MicStatus, "ok">) =>
  s === "insecure"
    ? INSECURE
    : s === "unsupported"
    ? "This browser doesn't support speech recognition (Chrome or Edge work best)."
    : s === "no-device"
      ? "No microphone was found."
      : "Microphone permission was denied."

const recognizerMessage = (e: RecognizerError) =>
  e === "not-allowed"
    ? "Microphone permission was denied."
    : e === "no-device"
      ? "No microphone was found."
      : e === "network"
        ? "Speech recognition couldn't reach its service (check your connection)."
        : e === "unsupported"
          ? "This browser doesn't support speech recognition."
          : e === "language"
            ? "This browser can't recognise the chosen language. Pick another speech language, or type instead."
            : "Speech recognition stopped unexpectedly."

const cameraMessage = (r: CameraFailure) =>
  r === "denied"
    ? "Camera permission was denied. Click the camera icon in the address bar and allow access, then reload."
    : r === "no-camera"
      ? "No camera was found."
      : r === "insecure"
        ? INSECURE
        : r === "busy"
          ? "Another app or browser tab is using the camera. Close it and try again."
          : r === "unsupported"
            ? "This browser can't access a camera."
            : "The camera couldn't be started."

export default function SessionPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const toast = useToast()

  const [session, setSession] = useState<SessionRow | null>(null)
  const [practice, setPractice] = useState<PracticeMode>("text")
  const [phase, setPhase] = useState<Phase>("loading")
  const [loadError, setLoadError] = useState<string | null>(null)
  const [fallback, setFallback] = useState<Fallback | null>(null)
  const [current, setCurrent] = useState<Current | null>(null)
  const [answer, setAnswer] = useState("")
  const [cleaning, setCleaning] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [answered, setAnswered] = useState(0)
  const [speechLang, setSpeechLang] = useState<string | null>(() =>
    typeof window === "undefined" ? null : window.localStorage.getItem("fyp.speechLang")
  )
  const [recording, setRecording] = useState(false)
  const [typingInstead, setTypingInstead] = useState(false)
  const [analysisUnavailable, setAnalysisUnavailable] = useState(false)
  const [cameraLive, setCameraLive] = useState(false)
  const [calibrating, setCalibrating] = useState(false)
  const [endOpen, setEndOpen] = useState(false)
  const [allDone, setAllDone] = useState(false)
  const [confidenceAfter, setConfidenceAfter] = useState<number | null>(null)
  const [finishing, setFinishing] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [replayUrl, setReplayUrl] = useState<string | null>(null)

  const streamRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const analyzerRef = useRef<VideoAnalyzer | null>(null)
  const speechMs = useRef(0)
  const recStart = useRef<number | null>(null)
  const pauses = useRef<number[]>([])
  const windowOpen = useRef(false)

  /* ---------------------------------------------------------------- */
  /* helpers                                                           */
  /* ---------------------------------------------------------------- */

  const discardReplay = useCallback(() => {
    setReplayUrl((url) => {
      if (url) URL.revokeObjectURL(url)
      return null
    })
  }, [])

  const resetAnswerState = useCallback(() => {
    discardReplay()
    setAnswer("")
    setSubmitError(null)
    setTypingInstead(false)
    speechMs.current = 0
    recStart.current = null
    pauses.current = []
    windowOpen.current = false
  }, [discardReplay])

  const fetchQuestion = useCallback(
    async (retryTurnId?: string) => {
      setPhase("fetching")
      setFeedback(null)
      resetAnswerState()
      try {
        const q = await api<QuestionResponse>("/api/question", { method: "POST", json: { sessionId: id, retryTurnId } })
        if (q.done) {
          setAllDone(true)
          setEndOpen(true)
          setPhase("feedback")
          return
        }
        setCurrent({
          turnId: q.turnId!,
          question: q.question!,
          stage: q.stage ?? null,
          isFollowup: !!q.isFollowup,
          isRetry: !!q.retryOf,
          number: q.number ?? 1,
          total: q.total ?? 8,
        })
        setPhase("answering")
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : "Could not get the next question.")
        setPhase("error")
      }
    },
    [id, resetAnswerState]
  )

  /* ---------------------------------------------------------------- */
  /* load + preflight                                                  */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const supabase = getSupabase()
      const { data, error } = await supabase.from("sessions").select("*").eq("id", id).maybeSingle()
      if (cancelled) return
      if (error || !data) {
        setLoadError("We couldn't find that session.")
        setPhase("error")
        return
      }
      const s = data as SessionRow
      if (s.completed_at && s.summary_json) {
        router.replace(`/session/${id}/summary`)
        return
      }
      setSession(s)
      setPractice(s.practice_mode)

      const { count } = await supabase.from("turns").select("id", { count: "exact", head: true }).eq("session_id", id).not("answer", "is", null)
      if (!cancelled) setAnswered(count ?? 0)

      if (s.practice_mode === "text") {
        fetchQuestion()
        return
      }
      setPhase("preflight")
      const mic = await checkMicrophone()
      if (cancelled) return
      if (mic !== "ok") {
        setFallback({ kind: "mic", message: micMessage(mic) })
        return
      }
      if (s.practice_mode === "video") setPhase("camera-check")
      else fetchQuestion()
    })()
    return () => {
      cancelled = true
    }
  }, [id, router, fetchQuestion])

  const downgrade = useCallback(
    async (to: PracticeMode) => {
      try {
        await api(`/api/session/${id}`, { method: "PATCH", json: { practice_mode: to } })
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not switch mode.")
        return
      }
      analyzerRef.current = null
      setCameraLive(false)
      setPractice(to)
      setFallback(null)
      toast.info(`Continuing in ${MODE_LABEL[to]}.`)
      if (!current) fetchQuestion()
      else setPhase("answering")
    },
    [id, current, fetchQuestion, toast]
  )

  /* ---------------------------------------------------------------- */
  /* video                                                             */
  /* ---------------------------------------------------------------- */

  const onStream = useCallback((stream: MediaStream) => {
    streamRef.current = stream
    setCameraLive(true)
  }, [])

  const onCameraReady = useCallback((a: VideoAnalyzer) => {
    analyzerRef.current = a
  }, [])

  const onAnalysisUnavailable = useCallback(() => {
    analyzerRef.current = null
    setAnalysisUnavailable(true)
  }, [])

  const onCameraFailure = useCallback((r: CameraFailure) => {
    analyzerRef.current = null
    setCameraLive(false)
    setFallback({ kind: "camera", message: cameraMessage(r) })
  }, [])

  const startVideoSession = async () => {
    const a = analyzerRef.current
    if (a) {
      setCalibrating(true)
      const ok = await a.calibrate(1800)
      setCalibrating(false)
      if (!ok) toast.info("We couldn't see your face clearly while calibrating. Check lighting and position. Continuing anyway.")
    } else {
      toast.info("Face analysis isn't ready, so this answer will use camera and replay only. Delivery numbers need face analysis.")
    }
    fetchQuestion()
  }

  /* ---------------------------------------------------------------- */
  /* answering                                                         */
  /* ---------------------------------------------------------------- */

  const openAnswerWindow = () => {
    if (practice === "video" && !windowOpen.current) {
      analyzerRef.current?.beginWindow() // face metrics (only if face analysis is available)
      windowOpen.current = true
      startReplayRecording() // on-device replay works with or without face analysis
    }
  }

  /** Local replay: recorded and kept ONLY in this browser tab's memory. Never uploaded. */
  const startReplayRecording = () => {
    const stream = streamRef.current
    if (!stream || typeof MediaRecorder === "undefined" || recorderRef.current) return
    try {
      chunksRef.current = []
      const rec = new MediaRecorder(stream)
      rec.ondataavailable = (e) => e.data.size > 0 && chunksRef.current.push(e.data)
      rec.start(1000)
      recorderRef.current = rec
    } catch {
      recorderRef.current = null // replay is optional; ignore failures
    }
  }

  const stopReplayRecording = () => {
    const rec = recorderRef.current
    recorderRef.current = null
    if (!rec || rec.state === "inactive") return
    rec.onstop = () => {
      if (chunksRef.current.length) {
        setReplayUrl(URL.createObjectURL(new Blob(chunksRef.current, { type: rec.mimeType || "video/webm" })))
      }
      chunksRef.current = []
    }
    rec.stop()
  }

  const onRecordStart = () => {
    recStart.current = Date.now()
    setRecording(true)
    openAnswerWindow()
  }

  const onRecordStop = () => {
    if (recStart.current) speechMs.current += Date.now() - recStart.current
    recStart.current = null
    setRecording(false)
  }

  const onRecognizerFailure = (e: RecognizerError) => {
    if (recStart.current) onRecordStop()
    setFallback({ kind: "mic", message: recognizerMessage(e) })
  }

  const submit = async () => {
    if (!current || !answer.trim()) return
    setSubmitError(null)
    setPhase("evaluating")

    const video = windowOpen.current ? (analyzerRef.current?.endWindow() ?? null) : null
    windowOpen.current = false
    stopReplayRecording()

    const longest = pauses.current.length ? Math.max(...pauses.current) : 0
    const voiced = practice !== "text" && speechMs.current > 0
    try {
      const res = await api<{
        evaluation: StoredEvaluation
        needs_followup: boolean
        metrics: AnswerMetrics
        video_metrics: VideoMetrics | null
        previous: StoredEvaluation | null
      }>("/api/evaluate", {
        method: "POST",
        json: {
          turnId: current.turnId,
          answer,
          metrics: voiced ? { duration_s: speechMs.current / 1000, pause_count: pauses.current.length, longest_pause_s: longest } : {},
          video_metrics: video ?? undefined,
        },
      })
      setFeedback({
        evaluation: res.evaluation,
        metrics: res.metrics,
        video: res.video_metrics,
        previous: res.previous,
        needsFollowup: res.needs_followup,
      })
      setAnswered((n) => n + 1)
      setPhase("feedback")
    } catch (e) {
      if (e instanceof ClientApiError && e.code === "already_answered") {
        toast.info("That answer was already recorded. Moving on.")
        fetchQuestion()
        return
      }
      setSubmitError(e instanceof Error ? e.message : "Could not evaluate your answer.")
      // Keep what the student wrote so nothing is lost.
      setPhase("answering")
    }
  }

  /* ---------------------------------------------------------------- */
  /* finishing                                                         */
  /* ---------------------------------------------------------------- */

  const finish = async (skipConfidence = false) => {
    setFinishing(true)
    try {
      if (!skipConfidence && confidenceAfter !== null) {
        await api(`/api/session/${id}`, { method: "PATCH", json: { confidence_after: confidenceAfter } })
      }
      await api("/api/summary", { method: "POST", json: { sessionId: id } })
      router.push(`/session/${id}/summary`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not finish the session.")
      setFinishing(false)
    }
  }

  const discard = async () => {
    setFinishing(true)
    try {
      await api(`/api/session/${id}`, { method: "DELETE" })
      router.push("/dashboard")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not discard the session.")
      setFinishing(false)
    }
  }

  /* ---------------------------------------------------------------- */
  /* render                                                            */
  /* ---------------------------------------------------------------- */

  if (phase === "loading") {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    )
  }

  if (phase === "error") {
    return (
      <Card className="mx-auto max-w-xl">
        <CardContent className="space-y-4 p-6 text-center">
          <p className="text-lg font-semibold text-slate-900">Something went wrong</p>
          <p role="alert" className="text-sm text-slate-700">
            {loadError}
          </p>
          <div className="flex justify-center gap-3">
            <Button onClick={() => (current ? fetchQuestion() : window.location.reload())}>Try again</Button>
            <Button variant="outline" asChild>
              <Link href="/dashboard">Back to dashboard</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  const voiceUi = practice !== "text"
  const isLast = current ? current.number >= current.total && !current.isFollowup : false

  return (
    <div className={cn("mx-auto gap-6", practice === "video" ? "grid max-w-6xl lg:grid-cols-[1fr_320px]" : "max-w-3xl")}>
      <div className="min-w-0 space-y-5">
        {/* top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge variant="secondary">{MODE_LABEL[practice]}</Badge>
            {session && (
              <Badge variant="outline" className="capitalize">
                {session.mode} · {session.difficulty}
              </Badge>
            )}
          </div>
          <Button variant="ghost" size="sm" onClick={() => setEndOpen(true)}>
            End session
          </Button>
        </div>

        {/* fallback banner (mic / camera trouble) */}
        {fallback && (
          <Card className="border-amber-300 bg-amber-50">
            <CardContent className="space-y-3 p-4 text-sm text-amber-950" role="alert">
              <p>
                <b>{fallback.kind === "mic" ? "Voice isn't available." : "Camera isn't available."}</b> {fallback.message} Your session will keep working.
              </p>
              <div className="flex flex-wrap gap-2">
                {fallback.kind === "camera" ? (
                  <Button size="sm" onClick={() => downgrade("voice")}>
                    Continue in Voice mode
                  </Button>
                ) : null}
                <Button size="sm" variant={fallback.kind === "camera" ? "outline" : "default"} onClick={() => downgrade("text")}>
                  Continue in Text mode
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {phase === "preflight" && !fallback && (
          <Card>
            <CardContent className="p-6 text-center text-slate-700">Checking your microphone…</CardContent>
          </Card>
        )}

        {phase === "camera-check" && !fallback && (
          <Card>
            <CardContent className="space-y-4 p-6">
              <h1 className="text-xl font-semibold text-slate-900">Camera check</h1>
              <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
                <li>Sit so your face is centred and well lit (light in front of you, not behind).</li>
                <li>Look at the screen the way you would at a real panel.</li>
                <li>Press Start. We&apos;ll take a 2-second reading of your natural position.</li>
              </ul>
              <div className="flex flex-wrap gap-3">
                <Button onClick={startVideoSession} disabled={!cameraLive || calibrating} className="h-11 px-6">
                  {calibrating ? "Calibrating… look at the screen" : cameraLive ? "Start" : "Starting camera…"}
                </Button>
                <Button variant="ghost" onClick={() => downgrade("voice")}>
                  Switch to Voice mode
                </Button>
              </div>
              {analysisUnavailable && (
                <p className="rounded-md bg-amber-50 p-2 text-sm text-amber-900">
                  Face analysis couldn&apos;t be loaded (check your internet connection once, or run <code>npm install</code> again). Your camera and the on-device replay still work; the delivery numbers will be missing.
                </p>
              )}
              <p className="text-xs text-slate-500">Your video stays on this device. Only three numbers per answer are saved.</p>
            </CardContent>
          </Card>
        )}

        {phase === "fetching" && !fallback && (
          <div className="space-y-3" aria-busy="true" aria-live="polite">
            <p className="text-sm text-slate-600">The examiner is thinking…</p>
            <Skeleton className="h-36 w-full" />
          </div>
        )}

        {current && (phase === "answering" || phase === "evaluating" || phase === "feedback") && !allDone && (
          <ExaminerPanel
            question={current.question}
            stage={current.stage}
            isFollowup={current.isFollowup}
            isRetry={current.isRetry}
            number={current.number}
            total={current.total}
          />
        )}

        {current && (phase === "answering" || phase === "evaluating") && (
          <Card>
            <CardContent className="space-y-4 p-5 sm:p-6">
              {voiceUi && !typingInstead && !fallback && (
                <>
                  <VoiceRecorder
                    lang={speechLang ?? defaultSpeechLang(session?.language ?? "en")}
                    onLangChange={(l) => {
                      setSpeechLang(l)
                      window.localStorage.setItem("fyp.speechLang", l)
                    }}
                    value={answer}
                    onChange={setAnswer}
                    disabled={phase === "evaluating"}
                    onStart={onRecordStart}
                    onStop={onRecordStop}
                    onPause={(s) => pauses.current.push(s)}
                    onFatalError={onRecognizerFailure}
                    hint={current.question}
                    onBusy={setCleaning}
                  />
                  <button type="button" className="text-sm font-medium text-blue-700 underline" onClick={() => setTypingInstead(true)}>
                    Type instead
                  </button>
                </>
              )}
              {voiceUi && typingInstead && !fallback && (
                <button type="button" className="text-sm font-medium text-blue-700 underline" onClick={() => setTypingInstead(false)}>
                  Use voice again
                </button>
              )}

              <AnswerInput
                value={answer}
                onChange={setAnswer}
                onSubmit={submit}
                submitting={phase === "evaluating"}
                disabled={recording || cleaning}
                transcriptMode={voiceUi && !typingInstead}
                onFirstInput={() => {
                  if (practice === "video") openAnswerWindow()
                }}
              />
              {recording && <p className="text-xs text-slate-600">Press Stop to finish speaking, then submit.</p>}
              {voiceUi && (
                <p className="text-xs text-slate-500">Tip: if a word is wrong, fix it in the box above before you submit.</p>
              )}
              {submitError && (
                <p role="alert" className="text-sm text-red-700">
                  {submitError} Your answer is still here, so press Submit to try again.
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {phase === "feedback" && feedback && current && (
          <div className="space-y-4">
            <FeedbackCard evaluation={feedback.evaluation} metrics={feedback.metrics} practiceMode={practice} previous={feedback.previous} />
            {practice === "video" && feedback.video && <DeliveryCard video={feedback.video} />}
            {practice === "video" && replayUrl && (
              <Card>
                <CardContent className="space-y-3 p-5">
                  <h3 className="text-base font-semibold text-slate-900">Watch yourself (optional)</h3>
                  <video src={replayUrl} controls playsInline className="aspect-[4/3] w-full max-w-md rounded-lg bg-black" aria-label="Replay of your answer, stored only on this device" />
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" asChild>
                      <a href={replayUrl} download="my-practice-answer.webm">Download</a>
                    </Button>
                    <Button size="sm" variant="ghost" onClick={discardReplay}>Discard</Button>
                  </div>
                  <p className="text-xs text-slate-500">This recording exists only in this browser tab. It is never uploaded, and it disappears when you move on or close the page.</p>
                </CardContent>
              </Card>
            )}
            {feedback.needsFollowup && (
              <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">The examiner would like to probe this answer further, so the next question is a follow-up.</p>
            )}
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => fetchQuestion()} className="h-11 px-6">
                {isLast && !feedback.needsFollowup ? "Finish session" : feedback.needsFollowup ? "Hear the follow-up" : "Next question"}
              </Button>
              <Button variant="outline" onClick={() => fetchQuestion(current.turnId)}>
                Retry this question
              </Button>
            </div>
          </div>
        )}

        <p className="text-center text-xs text-slate-500">Practice feedback only. Not a grade prediction.</p>
      </div>

      {/* One persistent camera instance so the stream/analyzer survive every phase. */}
      {practice === "video" && (
        <aside className="order-first lg:order-none">
          <div className="lg:sticky lg:top-4">
            <CameraPreview onStream={onStream} onReady={onCameraReady} onAnalysisUnavailable={onAnalysisUnavailable} onFailure={onCameraFailure} withAudio />
          </div>
        </aside>
      )}

      <Modal
        open={endOpen}
        onClose={() => !finishing && setEndOpen(false)}
        dismissible={!allDone}
        title={allDone ? "That's all the questions!" : "End this session?"}
        description={
          answered > 0
            ? "Before we show your summary: how confident do you feel about your defense now?"
            : "You haven't answered any questions yet, so there's nothing to summarise."
        }
        footer={
          answered > 0 ? (
            <>
              {!allDone && (
                <Button variant="outline" onClick={() => setEndOpen(false)} disabled={finishing}>
                  Keep practising
                </Button>
              )}
              <Button onClick={() => finish(false)} disabled={finishing || confidenceAfter === null}>
                {finishing ? "Preparing your summary…" : "See my summary"}
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => setEndOpen(false)} disabled={finishing}>
                Keep practising
              </Button>
              <Button variant="destructive" onClick={discard} disabled={finishing}>
                Discard session
              </Button>
            </>
          )
        }
      >
        {answered > 0 && (
          <div role="radiogroup" aria-label="Confidence after the session (1 to 5)" className="flex gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={confidenceAfter === n}
                onClick={() => setConfidenceAfter(n)}
                className={cn(
                  "h-11 w-11 rounded-full border-2 text-base font-semibold",
                  confidenceAfter === n ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white hover:border-blue-400"
                )}
              >
                {n}
              </button>
            ))}
          </div>
        )}
      </Modal>
    </div>
  )
}
