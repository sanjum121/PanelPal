import { test } from "node:test"
import assert from "node:assert/strict"
import {
  computeWindowMetrics, isLookingAtCamera, medianBaseline, poseFromMatrix,
  DEFAULT_THRESHOLDS, ZERO_BASELINE, type PoseSample,
} from "../../lib/video-metrics"
import { videoTips } from "../../lib/tips"

const D = Math.PI / 180
// column-major 4x4 rotation about Y (yaw) then X (pitch)
function matrix(yawDeg: number, pitchDeg: number): number[] {
  const y = yawDeg * D, p = pitchDeg * D
  // R = Rx(p) * Ry(y); third column = forward axis
  const fx = Math.sin(y)
  const fy = -Math.sin(p) * Math.cos(y)
  const fz = Math.cos(p) * Math.cos(y)
  return [1, 0, 0, 0, 0, 1, 0, 0, fx, fy, fz, 0, 0, 0, 0, 1]
}
const sample = (o: Partial<PoseSample> = {}): PoseSample => ({
  hasFace: true, centered: true, yaw: 0, pitch: 0, noseX: 0.5, noseY: 0.5, gazeOff: 0, ...o,
})

test("poseFromMatrix recovers yaw and pitch magnitude and is ~0 when facing the camera", () => {
  const front = poseFromMatrix(matrix(0, 0))
  assert.ok(Math.abs(front.yaw) < 0.01 && Math.abs(front.pitch) < 0.01)
  const turned = poseFromMatrix(matrix(25, 0))
  assert.ok(Math.abs(turned.yaw - 25) < 0.5)
  const flipped = poseFromMatrix(matrix(-25, 0)) // sign convention differences must not matter for |yaw|
  assert.ok(Math.abs(Math.abs(flipped.yaw) - 25) < 0.5)
  const nod = poseFromMatrix(matrix(0, 20))
  assert.ok(Math.abs(Math.abs(nod.pitch) - 20) < 0.5)
})

test("looking at the screen vs looking away produces clearly different eye-contact numbers", () => {
  const facing = Array.from({ length: 50 }, () => sample({ yaw: 2, pitch: -1 }))
  const away = Array.from({ length: 50 }, () => sample({ yaw: 40, pitch: 5 }))
  const a = computeWindowMetrics(facing)!
  const b = computeWindowMetrics(away)!
  assert.ok(a.eye_contact_pct >= 95, `facing=${a.eye_contact_pct}`)
  assert.ok(b.eye_contact_pct <= 5, `away=${b.eye_contact_pct}`)
})

test("baseline calibration makes an off-axis webcam setup count as facing the camera", () => {
  const offset = Array.from({ length: 20 }, () => sample({ yaw: 12, pitch: -18 }))
  assert.equal(isLookingAtCamera(offset[0], ZERO_BASELINE, DEFAULT_THRESHOLDS), false)
  const base = medianBaseline(offset)!
  assert.equal(isLookingAtCamera(offset[0], base, DEFAULT_THRESHOLDS), true)
})

test("eyes drifting away (gaze) with the head still lowers eye contact", () => {
  const s = sample({ gazeOff: 0.9 })
  assert.equal(isLookingAtCamera(s, ZERO_BASELINE, DEFAULT_THRESHOLDS), false)
})

test("no face / off-centre frames reduce face_in_frame_pct and count against eye contact", () => {
  const frames = [
    ...Array.from({ length: 6 }, () => sample()),
    ...Array.from({ length: 2 }, () => sample({ centered: false })),
    ...Array.from({ length: 2 }, () => sample({ hasFace: false })),
  ]
  const m = computeWindowMetrics(frames)!
  assert.equal(m.face_in_frame_pct, 60)
  assert.equal(m.eye_contact_pct, 80) // 8 of 10 frames have a face facing the camera
})

test("head steadiness: still head scores high, restless head scores low", () => {
  const still = Array.from({ length: 40 }, () => sample())
  const restless = Array.from({ length: 40 }, (_, i) =>
    sample({ yaw: (i % 2 ? 1 : -1) * 15, pitch: (i % 3 ? 1 : -1) * 10, noseX: 0.5 + (i % 2 ? 0.08 : -0.08) }))
  assert.ok(computeWindowMetrics(still)!.head_steadiness >= 95)
  assert.ok(computeWindowMetrics(restless)!.head_steadiness <= 40)
})

test("no samples -> null (never invent numbers)", () => {
  assert.equal(computeWindowMetrics([]), null)
})

test("videoTips never use emotion/confidence language", () => {
  const all = [
    ...videoTips({ eye_contact_pct: 10, head_steadiness: 20, face_in_frame_pct: 30 }),
    ...videoTips({ eye_contact_pct: 90, head_steadiness: 90, face_in_frame_pct: 95 }),
  ].join(" ").toLowerCase()
  for (const banned of ["confiden", "nervous", "anxious", "emotion", "stress"]) assert.ok(!all.includes(banned), banned)
})

import { isInfraredLabel } from "../../lib/video-metrics"
test("infrared / depth cameras are recognised so a normal camera can be preferred", () => {
  assert.equal(isInfraredLabel("Integrated IR Camera"), true)
  assert.equal(isInfraredLabel("Windows Hello Infrared Camera"), true)
  assert.equal(isInfraredLabel("Intel RealSense Depth Camera"), true)
  assert.equal(isInfraredLabel("Integrated Camera (04f2:b6d0)"), false)
  assert.equal(isInfraredLabel("HD Webcam"), false)
})
