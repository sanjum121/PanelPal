// Copies the MediaPipe WASM runtime into /public so the Video practice mode
// loads it from our own origin (no third-party CDN needed at runtime).
// Runs automatically after `npm install`. Failure is non-fatal: the app falls back to a CDN.
import { cpSync, existsSync, mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const src = join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm")
const dest = join(root, "public", "mediapipe", "wasm")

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
