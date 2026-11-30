// Copies the MediaPipe WASM runtime into /public so the Video practice mode
// loads it from our own origin (no third-party CDN needed at runtime).
// Runs automatically after `npm install`. Failure is non-fatal: the app falls back to a CDN.
import { cpSync, existsSync, mkdirSync, statSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const src = join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm")
const dest = join(root, "public", "mediapipe", "wasm")

const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task"
const modelDest = join(root, "public", "mediapipe", "face_landmarker.task")

/** Best-effort download so face analysis works without reaching Google at runtime. Never fails the install. */
async function downloadModel() {
  try {
    if (existsSync(modelDest) && statSync(modelDest).size > 1_000_000) return
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 30000)
    const res = await fetch(MODEL_URL, { signal: ctrl.signal })
    clearTimeout(timer)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length < 1_000_000) throw new Error("download looks incomplete")
    mkdirSync(dirname(modelDest), { recursive: true })
    writeFileSync(modelDest, buf)
    console.log("[copy-mediapipe] face model downloaded to public/mediapipe/face_landmarker.task")
  } catch (err) {
    console.warn("[copy-mediapipe] face model not downloaded (the app will fetch it in the browser instead):", err instanceof Error ? err.message : err)
  }
}

try {
  if (!existsSync(src)) {
    console.warn("[copy-mediapipe] @mediapipe/tasks-vision not installed yet; skipping.")
  } else {
    mkdirSync(dest, { recursive: true })
    cpSync(src, dest, { recursive: true })
    console.log("[copy-mediapipe] WASM runtime copied to public/mediapipe/wasm")
  }
} catch (err) {
  console.warn("[copy-mediapipe] skipped:", err instanceof Error ? err.message : err)
}

await downloadModel()
