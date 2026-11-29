# Decisions

- [2026-11-28] Initialized project plan and structure.
- [2026-11-28] Next.js 14 App Router with TypeScript and Tailwind CSS scaffolded.
- [2026-11-28] Using Supabase for Auth + Database (Postgres + RLS).
- [2026-11-28] Using OpenRouter as LLM provider (free tier available, multiple models).
- [2026-11-28] shadcn/ui for component library - will install via CLI.
- [2026-11-28] Browser Web Speech API for STT/TTS (no external dependencies).
- [2026-11-28] MediaPipe Tasks Vision for on-device video analysis.
- [2026-11-28] Recharts for dashboard visualizations.

## Rebuild & hardening pass (2026-11-29)

Audit result: the project **did not build** and several core files were placeholder pseudo-code. Auth was not enforced, the middleware guarded the wrong paths, and one route could delete *every* user's data. Decisions made while fixing it:

- [2026-11-29] **Next.js 16, not 14.** The installed version is 16; `middleware.ts` became `proxy.ts`, `params` are Promises, `next/font/google` removed (system font stack) so builds work offline. Removed the unsupported `cacheComponents`/`partialPrefetching`/turbopack-loader config.
- [2026-11-29] **Tailwind v4 properly wired** (`@import "tailwindcss"`, `@tailwindcss/postcss`, design tokens in `@theme inline`); the old v3 directives and tokens were why shadcn-style components had no styling.
- [2026-11-29] **Auth via `@supabase/ssr` cookies.** `proxy.ts` refreshes the session with `getClaims()` and redirects unauthenticated users; every API route re-checks with `getUser()` and acts through the *user-scoped* client so Row Level Security is the real security boundary.
- [2026-11-29] **Service role used in exactly two places:** usage counters (users must not be able to reset their own limits, so `usage` RLS is select-only) and reading a shared summary by secret token.
- [2026-11-29] **Server derives the next question from saved turns** (`lib/flow.ts`, pure and unit-tested). Refresh = resume, never duplicate/skip; the main-question cap and the 2-follow-up cap are enforced server-side; `(session_id, idx)` is unique in the DB.
- [2026-11-29] **Stage is assigned by the server, not the LLM**, so the examiner arc cannot be derailed. The LLM only returns `{question}`.
- [2026-11-29] **Follow-up rule depends on difficulty:** friendly = follow up only if the model asks *and* min score ≤ 2; standard = model decides; strict = also when average < 3.5. Max 2 per question.
- [2026-11-29] **Client is not trusted:** word/filler counts recomputed server-side; duration/pauses clamped; video metrics validated and stored only for Video sessions; evaluating an already-answered turn is rejected (409) so scores can't be re-rolled.
- [2026-11-29] **Metrics are mode-aware:** Text = words + fillers only (typing speed says nothing about delivery); Voice/Video add duration, WPM, pauses; Video adds 3 on-device numbers.
- [2026-11-29] **Filler words:** `um/uh/hmm/basically/actually/matlab/yaani/haan/toh/bas/you know` always count; `like` and `so` only in filler-like positions (avoids counting "I like this approach" or "so that").
- [2026-11-29] **Eye contact = head pose + coarse gaze, relative to a 2-second calibration** (median pose while looking at the screen). Raw yaw/pitch from webcams are biased by camera position, so a fixed threshold would be unreliable. Pose uses the matrix's forward axis with `|z|`, making it independent of handedness conventions. Thresholds (15°/15°/0.35) are starting values, tunable at `/dev/video`.
- [2026-11-29] **Video never leaves the device.** WASM is served from `/public/mediapipe` (copied on `postinstall`, CDN fallback); the model file is fetched from Google storage (override with `NEXT_PUBLIC_FACE_MODEL_URL`). Replay uses `MediaRecorder` into an in-memory blob only.
- [2026-11-29] **Graceful downgrade Video → Voice → Text** is a one-way `PATCH` (server rejects upgrades); `practice_mode` records what was actually used and `requested_practice_mode` what was chosen.
- [2026-11-29] **LLM wrapper:** timeout, 3 retries with backoff on 429/5xx, fallback model, drops `response_format` if a model rejects it, tolerant JSON extraction, Zod validation, one "repair" retry that shows the model its errors. Zod schemas accept harmless quirks (3.6 → 4, string list → array) but reject missing content.
- [2026-11-29] **Prompt-injection defence:** student/PDF text is sanitised, fenced in tags and the system prompts say never to obey it; covered in `npm run eval`.
- [2026-11-29] **Summary degrades gracefully:** if the LLM or daily quota fails, a rule-based summary is saved (flagged `fallback`) so a session can always be completed. Rubric averages are always computed server-side.
- [2026-11-29] **Browser voice:** Chrome stops recognition on its own after silence; the recogniser restarts itself and carries the transcript. `en-IN` is used for the Urdu-English setting (better for South-Asian accents/code-switching than `en-US`).
- [2026-11-29] **Native `<select>` elements** for setup (more reliable on mobile than Radix Select); custom accessible modal and toast instead of extra dependencies.
- [2026-11-29] **Schema is idempotent** and doubles as the migration (adds `retry_of`, `share_token`, `context_text`, `chat_messages`, `feedback`, unique indexes); verified twice on PostgreSQL 16.
- [2026-11-29] **Not built:** posture/fidgeting via MediaPipe Pose (last item in the plan's cut order). PDF export is "Print / Save as PDF" from the browser; Markdown export is server-generated.
