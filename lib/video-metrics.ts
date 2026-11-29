/**
 * On-device delivery analysis for the Video practice mode.
 *
 * PRIVACY: frames never leave the browser and are never stored. Each sampled frame is reduced to a
 * handful of numbers (head yaw/pitch, nose position, a gaze-away score) which are aggregated into
 * three per-answer metrics. Only those three numbers are sent to the server.
 *
 * WORDING: these are *estimates* of measurable cues. We never infer emotion, nervousness or "confidence".
 */
import type { FaceLandmarker } from "@mediapipe/tasks-vision"
import type { VideoMetrics } from "@/lib/schemas"

export interface PoseSample {
  hasFace: boolean
  /** Face roughly in the middle of the frame. */
  centered: boolean
  /** Head rotation in degrees (raw, before baseline correction). */
  yaw: number
  pitch: number
  /** Nose tip position in normalised frame coordinates (0..1). */
  noseX: number
  noseY: number
  /** 0..1: how far the eyes look away from straight ahead (max of the blendshape look-in/out/up/down scores). */
  gazeOff: number
}

export interface Baseline {
  yaw: number
  pitch: number
  gazeOff: number
}

export interface Thresholds {
  /** Degrees of head yaw/pitch (relative to the calibrated baseline) still counted as facing the camera. */
  yawDeg: number
  pitchDeg: number
  /** Extra gaze-away score allowed above the baseline. */
  gazeMargin: number
}

export const DEFAULT_THRESHOLDS: Thresholds = { yawDeg: 15, pitchDeg: 15, gazeMargin: 0.35 }
export const ZERO_BASELINE: Baseline = { yaw: 0, pitch: 0, gazeOff: 0 }

const RAD = 180 / Math.PI

/**
 * Yaw/pitch (degrees) from MediaPipe's 4x4 facial transformation matrix (column-major).
 * We use the face's forward axis (third column). Using |z| keeps the result independent of the
 * handedness convention, and the per-session baseline removes any constant offset.
 */
export function poseFromMatrix(m: ArrayLike<number>): { yaw: number; pitch: number } {
  const fx = m[8]
  const fy = m[9]
  const fz = m[10]
  return {
    yaw: Math.atan2(fx, Math.abs(fz)) * RAD,
    pitch: Math.atan2(fy, Math.hypot(fx, fz)) * RAD,
  }
}

export function isLookingAtCamera(s: PoseSample, base: Baseline, t: Thresholds): boolean {
  if (!s.hasFace) return false
  return (
    Math.abs(s.yaw - base.yaw) <= t.yawDeg &&
    Math.abs(s.pitch - base.pitch) <= t.pitchDeg &&
    s.gazeOff <= base.gazeOff + t.gazeMargin
  )
}

function std(values: number[]): number {
  if (values.length < 2) return 0
  const mean = values.reduce((a, b) => a + b, 0) / values.length
  return Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length)
}

const clamp = (n: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, n))

/**
 * Aggregate the samples of ONE answer into the three plan metrics.
 *  - eye_contact_pct:   % of sampled frames where head pose (and gaze) face the camera
 *  - face_in_frame_pct: % of frames with a face that is roughly centred
 *  - head_steadiness:   100 minus a penalty for head-pose and nose-position variation (0-100)
 * Returns null when there are no samples (e.g. an answer submitted instantly).
 */
export function computeWindowMetrics(
  samples: PoseSample[],
  base: Baseline = ZERO_BASELINE,
  t: Thresholds = DEFAULT_THRESHOLDS
): VideoMetrics | null {
  const total = samples.length
  if (total === 0) return null

  const withFace = samples.filter((s) => s.hasFace)
  const inFrame = samples.filter((s) => s.hasFace && s.centered).length
  const looking = samples.filter((s) => isLookingAtCamera(s, base, t)).length

  let steadiness = 0
  if (withFace.length >= 3) {
    const poseSpread = Math.hypot(std(withFace.map((s) => s.yaw)), std(withFace.map((s) => s.pitch))) // degrees
    const noseSpread = Math.hypot(std(withFace.map((s) => s.noseX)), std(withFace.map((s) => s.noseY))) // frame fraction
    steadiness = clamp(100 - 4 * poseSpread - 250 * noseSpread)
  }

  return {
    eye_contact_pct: Math.round((looking / total) * 100),
    head_steadiness: Math.round(steadiness),
    face_in_frame_pct: Math.round((inFrame / total) * 100),
    samples: total,
  }
}

export function medianBaseline(samples: PoseSample[]): Baseline | null {
  const faces = samples.filter((s) => s.hasFace)
  if (faces.length < 3) return null
  const med = (arr: number[]) => {
    const a = [...arr].sort((x, y) => x - y)
    return a[Math.floor(a.length / 2)]
  }
  return { yaw: med(faces.map((s) => s.yaw)), pitch: med(faces.map((s) => s.pitch)), gazeOff: med(faces.map((s) => s.gazeOff)) }
}

/* ------------------------------------------------------------------ */
/* Live analyser (browser only)                                        */
/* ------------------------------------------------------------------ */

export interface LiveStatus {
  ready: boolean
  faceDetected: boolean
  centered: boolean
  lightOk: boolean
  lookingAtCamera: boolean
  yaw: number
  pitch: number
  gazeOff: number
}

export const EMPTY_STATUS: LiveStatus = {
  ready: false,
  faceDetected: false,
  centered: false,
  lightOk: true,
  lookingAtCamera: false,
  yaw: 0,
  pitch: 0,
  gazeOff: 0,
}

const SAMPLE_INTERVAL_MS = 200 // ~5 fps: light on CPU
const MODEL_URL =
  process.env.NEXT_PUBLIC_FACE_MODEL_URL ||
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task"
const WASM_LOCAL = "/mediapipe/wasm"
// Keep in sync with the installed @mediapipe/tasks-vision version (package.json). Only used if /public/mediapipe is missing.
const WASM_CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm"

type Listener = (s: LiveStatus) => void

export class VideoAnalyzer {
  private timer: ReturnType<typeof setInterval> | null = null
  private samples: PoseSample[] = []
  private windowOpen = false
  private listeners = new Set<Listener>()
  private status: LiveStatus = { ...EMPTY_STATUS, ready: true }
  private canvas: HTMLCanvasElement | null = null
  private lastLightCheck = 0
  private lightOk = true
  private lastVideoTime = -1
  baseline: Baseline = ZERO_BASELINE
  thresholds: Thresholds = { ...DEFAULT_THRESHOLDS }

  private constructor(
    private landmarker: FaceLandmarker,
    private video: HTMLVideoElement
  ) {}

  /** Load the Face Landmarker. Throws if the WASM runtime or the model cannot be loaded. */
  static async create(video: HTMLVideoElement): Promise<VideoAnalyzer> {
    const { FilesetResolver, FaceLandmarker } = await import("@mediapipe/tasks-vision")

    let fileset
    try {
      fileset = await FilesetResolver.forVisionTasks(WASM_LOCAL)
    } catch {
      fileset = await FilesetResolver.forVisionTasks(WASM_CDN)
    }

    const make = (delegate: "GPU" | "CPU") =>
      FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate },
        runningMode: "VIDEO",
        numFaces: 1,
        outputFacialTransformationMatrixes: true,
        outputFaceBlendshapes: true,
      })

    let landmarker
    try {
      landmarker = await make("GPU")
    } catch {
      landmarker = await make("CPU")
    }
    return new VideoAnalyzer(landmarker, video)
  }

  subscribe(cb: Listener): () => void {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  getStatus(): LiveStatus {
    return this.status
  }

  /** Start the ~5 fps sampling loop (frames are analysed, never stored). */
  start() {
    if (this.timer) return
    this.timer = setInterval(() => this.tick(), SAMPLE_INTERVAL_MS)
  }

  stop() {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  /** Begin collecting samples for one answer. */
  beginWindow() {
    this.samples = []
    this.windowOpen = true
  }

  /** Finish the answer window and return the numbers (or null if nothing was sampled). */
  endWindow(): VideoMetrics | null {
    this.windowOpen = false
    const metrics = computeWindowMetrics(this.samples, this.baseline, this.thresholds)
    this.samples = []
    return metrics
  }

  /** Sample for `ms` while the student looks at the screen; use the median pose as "facing the camera". */
  async calibrate(ms = 1800): Promise<boolean> {
    const collected: PoseSample[] = []
    const off = this.subscribeSamples((s) => collected.push(s))
    await new Promise((r) => setTimeout(r, ms))
    off()
    const base = medianBaseline(collected)
    if (base) this.baseline = base
    return !!base
  }

  private sampleListeners = new Set<(s: PoseSample) => void>()
  private subscribeSamples(cb: (s: PoseSample) => void) {
    this.sampleListeners.add(cb)
    return () => this.sampleListeners.delete(cb)
  }

  dispose() {
    this.stop()
    this.listeners.clear()
    this.sampleListeners.clear()
    try {
      this.landmarker.close()
    } catch {
      /* ignore */
    }
  }

  private checkLight(now: number) {
    if (now - this.lastLightCheck < 1000) return
    this.lastLightCheck = now
    try {
      if (!this.canvas) {
        this.canvas = document.createElement("canvas")
        this.canvas.width = 32
        this.canvas.height = 24
      }
      const ctx = this.canvas.getContext("2d", { willReadFrequently: true })
      if (!ctx) return
      ctx.drawImage(this.video, 0, 0, 32, 24)
      const { data } = ctx.getImageData(0, 0, 32, 24)
      let sum = 0
      for (let i = 0; i < data.length; i += 4) sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
      const mean = sum / (data.length / 4)
      this.lightOk = mean > 55 && mean < 215
    } catch {
      /* canvas unavailable: assume OK */
    }
  }

  private tick() {
    const v = this.video
    if (v.readyState < 2 || v.videoWidth === 0 || v.currentTime === this.lastVideoTime) return
    this.lastVideoTime = v.currentTime
    const now = performance.now()
    this.checkLight(now)

    let sample: PoseSample = { hasFace: false, centered: false, yaw: 0, pitch: 0, noseX: 0.5, noseY: 0.5, gazeOff: 0 }
    try {
      const result = this.landmarker.detectForVideo(v, now)
      const lm = result?.faceLandmarks?.[0]
      const matrix = result?.facialTransformationMatrixes?.[0]?.data
      if (lm && matrix) {
        const { yaw, pitch } = poseFromMatrix(matrix)
        const nose = lm[1] ?? lm[4]
        const cats = result?.faceBlendshapes?.[0]?.categories ?? []
        const gazeOff = cats
          .filter((c) => /^eyeLook(In|Out|Up|Down)/.test(c.categoryName))
          .reduce((mx, c) => Math.max(mx, c.score), 0)
        sample = {
          hasFace: true,
          centered: nose.x > 0.25 && nose.x < 0.75 && nose.y > 0.2 && nose.y < 0.8,
          yaw,
          pitch,
          noseX: nose.x,
          noseY: nose.y,
          gazeOff,
        }
      }
    } catch {
      // A single failed frame is ignored.
      return
    }

    if (this.windowOpen) this.samples.push(sample)
    this.sampleListeners.forEach((cb) => cb(sample))

    this.status = {
      ready: true,
      faceDetected: sample.hasFace,
      centered: sample.centered,
      lightOk: this.lightOk,
      lookingAtCamera: isLookingAtCamera(sample, this.baseline, this.thresholds),
      yaw: sample.yaw - this.baseline.yaw,
      pitch: sample.pitch - this.baseline.pitch,
      gazeOff: sample.gazeOff,
    }
    this.listeners.forEach((cb) => cb(this.status))
  }
}

/* ------------------------------------------------------------------ */
/* Camera access                                                       */
/* ------------------------------------------------------------------ */

export type CameraError = "denied" | "no-camera" | "unsupported" | "error"

export async function openCamera(withAudio = false): Promise<{ stream: MediaStream } | { error: CameraError }> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return { error: "unsupported" }
  const video = { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }
  try {
    if (withAudio) {
      // Audio is only used for the on-device replay. If it can't be had, fall back to video-only.
      try {
        return { stream: await navigator.mediaDevices.getUserMedia({ video, audio: true }) }
      } catch {
        /* retry without audio below */
      }
    }
    const stream = await navigator.mediaDevices.getUserMedia({ video, audio: false })
    return { stream }
  } catch (err) {
    const name = err instanceof DOMException ? err.name : ""
    if (name === "NotAllowedError" || name === "SecurityError") return { error: "denied" }
    if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError") return { error: "no-camera" }
    return { error: "error" }
  }
}

export function stopStream(stream: MediaStream | null | undefined) {
  stream?.getTracks().forEach((t) => t.stop())
}
