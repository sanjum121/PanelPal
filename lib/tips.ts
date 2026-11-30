import type { VideoMetrics } from "@/lib/schemas"

/** Plain-language delivery tips. Wording is deliberately about measurable cues, never emotions or "confidence". */
export function videoTips(v: VideoMetrics): string[] {
  const tips: string[] = []
  if (v.face_in_frame_pct < 60) {
    tips.push("Your face was out of frame or off-centre for much of this answer. Move to better light and centre yourself in the camera.")
  }
  if (v.eye_contact_pct < 40) {
    tips.push("You looked away from the camera for much of this answer. Try glancing at the lens at the start and end of each point.")
  } else if (v.eye_contact_pct >= 70) {
    tips.push("You kept your face toward the camera most of the time. Nice.")
  }
  if (v.head_steadiness < 50) {
    tips.push("Your head moved around quite a bit. Resting your hands and slowing down can help keep your head steady.")
  }
  if (tips.length === 0) tips.push("Your delivery cues look reasonable for this answer.")
  return tips
}
