"use client"

import { useEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"
import { EMPTY_STATUS, VideoAnalyzer, openCamera, stopStream, type LiveStatus } from "@/lib/video-metrics"

export type CameraFailure = "denied" | "no-camera" | "unsupported" | "error" | "model"

interface Props {
  /** Called once the camera and face model are ready. */
  onReady: (analyzer: VideoAnalyzer) => void
  /** Camera or model failed: parent should offer "Continue in Voice mode". */
  onFailure: (reason: CameraFailure) => void
  /** Receives the live stream (used only for the optional on-device replay; never uploaded). */
  onStream?: (stream: MediaStream) => void
  /** Also capture audio so the local replay has sound. */
  withAudio?: boolean
  /** Smaller preview used while answering. */
  compact?: boolean
  className?: string
}

function Chip({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
        ok ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900"
      )}
    >
      <span aria-hidden>{ok ? "✓" : "!"}</span>
      {label}
    </span>
  )
}

/**
 * Live camera preview + on-device face analysis. The <video> element is only a local preview:
 * the stream is never recorded, uploaded or stored, and all tracks are released on unmount.
 */
export function CameraPreview({ onReady, onFailure, onStream, withAudio, compact, className }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [status, setStatus] = useState<LiveStatus>(EMPTY_STATUS)
  const [loading, setLoading] = useState(true)
  const readyRef = useRef(onReady)
  const failRef = useRef(onFailure)
  const streamRef = useRef(onStream)
  const audioRef = useRef(withAudio ?? false)

  useEffect(() => {
    readyRef.current = onReady
    failRef.current = onFailure
    streamRef.current = onStream
  }, [onReady, onFailure, onStream])

  useEffect(() => {
    let cancelled = false
    let stream: MediaStream | null = null
    let analyzer: VideoAnalyzer | null = null
    let unsubscribe: (() => void) | null = null

    async function start() {
      const cam = await openCamera(audioRef.current)
      if (cancelled) {
        if ("stream" in cam) stopStream(cam.stream)
        return
      }
      if ("error" in cam) {
        setLoading(false)
        failRef.current(cam.error)
        return
      }
      stream = cam.stream
      streamRef.current?.(cam.stream)
      const video = videoRef.current
      if (!video) return
      video.srcObject = stream
      try {
        await video.play()
      } catch {
        /* autoplay quirks: the stream is attached, play will start on interaction */
      }

      try {
        analyzer = await VideoAnalyzer.create(video)
      } catch (err) {
        console.warn("[video] model failed to load", err)
        if (!cancelled) {
          stopStream(stream)
          setLoading(false)
          failRef.current("model")
        }
        return
      }
      if (cancelled) {
        analyzer.dispose()
        return
      }
      unsubscribe = analyzer.subscribe(setStatus)
      analyzer.start()
      setLoading(false)
      readyRef.current(analyzer)
    }

    start()
    return () => {
      cancelled = true
      unsubscribe?.()
      analyzer?.dispose()
      stopStream(stream)
    }
  }, [])

  const lowLight = status.ready && !status.lightOk

  return (
    <div className={cn("space-y-2", className)}>
      <div className={cn("relative overflow-hidden rounded-xl bg-slate-900", compact ? "w-40 sm:w-48" : "w-full max-w-md")}>
        {/* Mirrored like a normal video call; muted so it can autoplay. */}
        <video ref={videoRef} muted playsInline aria-label="Your camera preview (stays on your device)" className="aspect-[4/3] w-full -scale-x-100 object-cover" />
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/80 px-3 text-center text-xs text-white">
            Starting camera and loading the face model…
          </div>
        )}
      </div>
      {!loading && (
        <div className="flex flex-wrap gap-1.5" aria-live="polite">
          <Chip ok={status.faceDetected} label={status.faceDetected ? "Face detected" : "No face detected"} />
          {!compact && <Chip ok={status.centered} label={status.centered ? "Centred" : "Move to the centre"} />}
          <Chip ok={status.lightOk} label={status.lightOk ? "Lighting OK" : "Lighting low"} />
        </div>
      )}
      {lowLight && <p className="text-xs text-amber-800">Move to better light so your face can be measured reliably.</p>}
    </div>
  )
}
