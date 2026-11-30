import { Card, CardContent } from "@/components/ui/card"
import type { VideoMetrics } from "@/lib/schemas"
import { videoTips } from "@/lib/tips"

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-slate-50 p-3 text-center">
      <div className="text-2xl font-bold tabular-nums text-slate-900">{value}%</div>
      <div className="text-xs text-slate-600">{label}</div>
    </div>
  )
}

/** On-camera delivery numbers (Video mode only). Always labelled as estimates. */
export function DeliveryCard({ video }: { video: VideoMetrics }) {
  return (
    <Card>
      <CardContent className="space-y-3 p-5 sm:p-6">
        <h3 className="text-base font-semibold text-slate-900">Delivery on camera</h3>
        <div className="grid grid-cols-3 gap-3">
          <Stat label="Eye contact (estimate)" value={video.eye_contact_pct} />
          <Stat label="Head steadiness" value={video.head_steadiness} />
          <Stat label="Face in frame" value={video.face_in_frame_pct} />
        </div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          {videoTips(video).map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <p className="text-xs text-slate-500">
          These are rough estimates from your webcam, measured on your device. Glasses, lighting and camera angle affect them. Your video is never uploaded or saved.
        </p>
      </CardContent>
    </Card>
  )
}
