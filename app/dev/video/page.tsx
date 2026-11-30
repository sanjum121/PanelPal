"use client"

import { useRef, useState } from "react"
import { CameraPreview, type CameraFailure } from "@/components/CameraPreview"
import { DeliveryCard } from "@/components/DeliveryCard"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import type { VideoMetrics } from "@/lib/schemas"
import type { LiveStatus, VideoAnalyzer } from "@/lib/video-metrics"
import { EMPTY_STATUS } from "@/lib/video-metrics"

/**
 * Standalone test page for the Video metrics (plan: build and verify this BEFORE integrating).
 * Nothing here is saved or sent anywhere. Use it to tune the thresholds for your webcam.
 */
export default function VideoDevPage() {
  const analyzer = useRef<VideoAnalyzer | null>(null)
  const [ready, setReady] = useState(false)
  const [failure, setFailure] = useState<CameraFailure | null>(null)
  const [status, setStatus] = useState<LiveStatus>(EMPTY_STATUS)
  const [windowOpen, setWindowOpen] = useState(false)
  const [result, setResult] = useState<VideoMetrics | null>(null)
  const [yawTol, setYawTol] = useState(15)
  const [pitchTol, setPitchTol] = useState(15)
  const unsub = useRef<(() => void) | null>(null)

  const onReady = (a: VideoAnalyzer) => {
    analyzer.current = a
    unsub.current?.()
    unsub.current = a.subscribe(setStatus)
    setReady(true)
  }

  const applyThresholds = (yaw: number, pitch: number) => {
    setYawTol(yaw)
    setPitchTol(pitch)
    if (analyzer.current) {
      analyzer.current.thresholds.yawDeg = yaw
      analyzer.current.thresholds.pitchDeg = pitch
    }
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold">Video metrics test page</h1>
        <p className="text-sm text-slate-600">Developer tool: verify that &quot;looking at the screen&quot; vs &quot;looking away&quot; gives clearly different numbers. Nothing is stored.</p>
      </div>

      {failure && <p role="alert" className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">Camera/model unavailable: {failure}.</p>}

      <div className="grid gap-6 md:grid-cols-2">
        <CameraPreview onReady={onReady} onFailure={setFailure} />
        <Card>
          <CardContent className="space-y-3 p-4 text-sm">
            <p>Head yaw (relative): <b className="tabular-nums">{status.yaw.toFixed(1)}°</b></p>
            <p>Head pitch (relative): <b className="tabular-nums">{status.pitch.toFixed(1)}°</b></p>
            <p>Gaze-away score: <b className="tabular-nums">{status.gazeOff.toFixed(2)}</b></p>
            <p>Looking at camera: <b className={status.lookingAtCamera ? "text-emerald-700" : "text-red-700"}>{status.lookingAtCamera ? "yes" : "no"}</b></p>
            <label className="block">Yaw tolerance: {yawTol}°
              <input type="range" min={5} max={35} value={yawTol} onChange={(e) => applyThresholds(+e.target.value, pitchTol)} className="w-full" />
            </label>
            <label className="block">Pitch tolerance: {pitchTol}°
              <input type="range" min={5} max={35} value={pitchTol} onChange={(e) => applyThresholds(yawTol, +e.target.value)} className="w-full" />
            </label>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button size="sm" variant="outline" disabled={!ready} onClick={async () => { const ok = await analyzer.current?.calibrate(1800); alert(ok ? "Calibrated to your current pose." : "No face found.") }}>Calibrate (look at screen)</Button>
              <Button size="sm" disabled={!ready || windowOpen} onClick={() => { analyzer.current?.beginWindow(); setWindowOpen(true); setResult(null) }}>Start window</Button>
              <Button size="sm" variant="secondary" disabled={!windowOpen} onClick={() => { setResult(analyzer.current?.endWindow() ?? null); setWindowOpen(false) }}>End window → metrics</Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {result && <DeliveryCard video={result} />}
    </main>
  )
}
