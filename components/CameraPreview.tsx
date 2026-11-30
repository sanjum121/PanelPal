"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import {
  EMPTY_STATUS,
  VideoAnalyzer,
  acquireCamera,
  isInfraredLabel,
  listCameras,
  releaseCamera,
  resetCamera,
  type CameraDevice,
  type CameraError,
  type LiveStatus,
} from "@/lib/video-metrics"

/** The camera itself could not be used (face analysis problems are reported separately and are not fatal). */
export type CameraFailure = CameraError

interface Props {
  /** Camera is on and showing. Receives the live stream (used only for the optional on-device replay). */
  onStream?: (stream: MediaStream) => void
  /** Face analysis finished loading. */
  onReady?: (analyzer: VideoAnalyzer) => void
  /** Face analysis could not be loaded. The camera preview and replay still work. */
  onAnalysisUnavailable?: () => void
  /** The camera could not be started: parent should offer Voice/Text mode. */
  onFailure: (reason: CameraFailure) => void
  /** Also capture audio so the local replay has sound. */
  withAudio?: boolean
  className?: string
}

const ANALYSIS_TIMEOUT_MS = 45000
const LS_CAMERA = "fyp.cameraId"
/** Average brightness (0-255) below this is treated as a black picture (a real dark room still has sensor noise above it). */
const BLACK_LUMA = 6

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

const storedCamera = () => {
  try {
    return window.localStorage.getItem(LS_CAMERA) ?? undefined
  } catch {
    return undefined
  }
}

/**
 * Live camera preview + on-device face analysis.
 * The video is shown the moment the camera starts; the face model loads in the background.
 * The stream is never uploaded, and it is released when this component goes away.
 */
export function CameraPreview({ onStream, onReady, onAnalysisUnavailable, onFailure, withAudio, className }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [status, setStatus] = useState<LiveStatus>(EMPTY_STATUS)
  const [cameraOn, setCameraOn] = useState(false)
  const [analysis, setAnalysis] = useState<"loading" | "ready" | "unavailable">("loading")
  const [devices, setDevices] = useState<CameraDevice[]>([])
  const [currentId, setCurrentId] = useState("")
  const [chosen, setChosen] = useState<string | null>(null) // camera picked in this session of the page
  const [attempt, setAttempt] = useState(0) // bumped by "Retry camera"
  const [black, setBlack] = useState(false)

  const cbs = useRef({ onStream, onReady, onAnalysisUnavailable, onFailure })
  const audioRef = useRef(withAudio ?? false)
  useEffect(() => {
    cbs.current = { onStream, onReady, onAnalysisUnavailable, onFailure }
  }, [onStream, onReady, onAnalysisUnavailable, onFailure])

  useEffect(() => {
    let cancelled = false
    let analyzer: VideoAnalyzer | null = null
    let unsubscribe: (() => void) | null = null
    let timeout: ReturnType<typeof setTimeout> | null = null

    async function start() {
      setAnalysis("loading")
      const wanted = chosen ?? storedCamera()
      const cam = await acquireCamera(audioRef.current, wanted)
      if (cancelled) return
      if ("error" in cam) {
        cbs.current.onFailure(cam.error)
        return
      }

      const video = videoRef.current
      if (!video) return
      video.srcObject = cam.stream
      try {
        await video.play()
      } catch {
        /* autoplay quirks: the stream is attached; playback starts on the first interaction */
      }
      if (cancelled) return

      // Which cameras exist? (Labels are only available now that permission was granted.)
      const track = cam.stream.getVideoTracks()[0]
      const list = await listCameras()
      if (cancelled) return
      setDevices(list)
      setCurrentId(track?.getSettings().deviceId ?? "")

      // Laptops with Windows Hello expose an infrared camera that looks completely black: prefer a normal one.
      if (!chosen && !wanted && track && isInfraredLabel(track.label)) {
        const normal = list.find((d) => !isInfraredLabel(d.label))
        if (normal) {
          setChosen(normal.id)
          return // effect re-runs with the better camera
        }
      }

      setCameraOn(true)
      cbs.current.onStream?.(cam.stream)

      // Face analysis loads in the background; the camera and replay do not depend on it.
      timeout = setTimeout(() => {
        if (!cancelled && !analyzer) {
          setAnalysis("unavailable")
          cbs.current.onAnalysisUnavailable?.()
        }
      }, ANALYSIS_TIMEOUT_MS)
      try {
        const a = await VideoAnalyzer.create(video)
        if (cancelled) {
          a.dispose()
          return
        }
        analyzer = a
        if (timeout) clearTimeout(timeout)
        unsubscribe = a.subscribe(setStatus)
        a.start()
        setAnalysis("ready")
        cbs.current.onReady?.(a)
      } catch (err) {
        console.warn("[video] face analysis unavailable; camera and replay still work:", err)
        if (!cancelled) {
          if (timeout) clearTimeout(timeout)
          setAnalysis("unavailable")
          cbs.current.onAnalysisUnavailable?.()
        }
      }
    }

    start()
    return () => {
      cancelled = true
      if (timeout) clearTimeout(timeout)
      unsubscribe?.()
      analyzer?.dispose()
      releaseCamera()
    }
  }, [chosen, attempt])

  // Detect a "camera is on but the picture is black" situation.
  useEffect(() => {
    if (!cameraOn) return
    const canvas = document.createElement("canvas")
    canvas.width = 32
    canvas.height = 24
    let darkInARow = 0
    const id = setInterval(() => {
      const v = videoRef.current
      const track = (v?.srcObject as MediaStream | null)?.getVideoTracks()[0]
      if (!v || v.readyState < 2 || v.videoWidth === 0) return
      try {
        const ctx = canvas.getContext("2d", { willReadFrequently: true })
        if (!ctx) return
        ctx.drawImage(v, 0, 0, 32, 24)
        const { data } = ctx.getImageData(0, 0, 32, 24)
        let sum = 0
        for (let i = 0; i < data.length; i += 4) sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
        const mean = sum / (data.length / 4)
        darkInARow = mean < BLACK_LUMA || track?.muted ? darkInARow + 1 : 0
        setBlack(darkInARow >= 3)
      } catch {
        /* ignore */
      }
    }, 1000)
    return () => clearInterval(id)
  }, [cameraOn, chosen, attempt])

  const pickCamera = (id: string) => {
    try {
      window.localStorage.setItem(LS_CAMERA, id)
    } catch {
      /* ignore */
    }
    setBlack(false)
    setCameraOn(false)
    setChosen(id)
  }

  const retry = () => {
    resetCamera() // really close the camera and open it again
    setBlack(false)
    setCameraOn(false)
    setAttempt((n) => n + 1)
  }

  return (
    <div className={cn("space-y-2", className)}>
      <div className="relative w-full max-w-md overflow-hidden rounded-xl bg-slate-900">
        {/* Mirrored like a normal video call; muted so it can autoplay. */}
        <video
          ref={videoRef}
          muted
          autoPlay
          playsInline
          aria-label="Your camera preview (stays on your device)"
          className="aspect-[4/3] w-full -scale-x-100 object-cover"
        />
        {!cameraOn && (
          <div className="absolute inset-0 flex items-center justify-center px-3 text-center text-sm text-white">
            Starting your camera… please allow access when your browser asks.
          </div>
        )}
      </div>

      {black && (
        <div role="alert" className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          <p className="font-semibold">Your camera is on, but the picture is black.</p>
          <ul className="list-disc space-y-0.5 pl-5">
            <li>Choose a different camera below (one may be an infrared camera).</li>
            <li>Close other apps or tabs using the camera (Zoom, Teams, Meet, Camera app).</li>
            <li>Open any privacy shutter or lens cover, and check Windows camera privacy settings.</li>
          </ul>
        </div>
      )}

      {cameraOn && (
        <div className="flex flex-wrap gap-1.5" aria-live="polite">
          <Chip ok label="Camera on" />
          {analysis === "ready" && (
            <>
              <Chip ok={status.faceDetected} label={status.faceDetected ? "Face detected" : "No face detected"} />
              <Chip ok={status.centered} label={status.centered ? "Centred" : "Move to the centre"} />
              <Chip ok={status.lightOk} label={status.lightOk ? "Lighting OK" : "Lighting low"} />
            </>
          )}
          {analysis === "loading" && <span className="text-xs text-slate-600">Loading face analysis…</span>}
          {analysis === "unavailable" && <Chip ok={false} label="Face analysis unavailable. Camera and replay still work" />}
        </div>
      )}

      {(devices.length > 1 || black) && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {devices.length > 1 && (
            <>
              <label htmlFor="camera-select" className="font-medium text-slate-700">
                Camera:
              </label>
              <select
                id="camera-select"
                value={currentId}
                onChange={(e) => pickCamera(e.target.value)}
                className="h-9 max-w-[14rem] rounded-md border border-input bg-white px-2 text-sm"
              >
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </>
          )}
          <Button type="button" size="sm" variant="outline" onClick={retry}>
            Retry camera
          </Button>
        </div>
      )}

      {analysis === "ready" && !status.lightOk && !black && (
        <p className="text-xs text-amber-800">Move to better light so your face can be measured reliably.</p>
      )}
    </div>
  )
}
