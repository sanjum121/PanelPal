# 🎓 AI Examiner: FYP Defense & Viva Coach

> Practice your FYP defense before the real panel does.

An AI examiner that asks questions about **your own project**, follows up on vague answers, scores your answers on a clear rubric, and measures how you deliver them (speech pace, filler words, and, optionally, on-camera cues), all with **your video never leaving your device**.

**Live demo:** `<add your Vercel URL>` · **Demo video:** `<add link>` · **Demo account:** see [Demo account](#demo-account)

---

## 1. The problem

Final-year students in Pakistan (and most places) face a project defense or viva with **no realistic way to rehearse**. Friends are too kind, supervisors are too busy, and generic interview-practice apps do not know your project. Students walk in knowing their work but unable to explain it under questioning.

> **Validation (fill in with real numbers after your interviews, do not invent):**
> `<N> students interviewed · <X>% had no mock defense before their panel · <Y>% said they would use this tool`
>
> **Research basis (add a real, citable source):** `<citation for the claim that practising with realistic mock defenses/interviews improves performance or reduces anxiety>`

## 2. What it does

| | |
|---|---|
| **Your project, not a script** | Upload your FYP report (PDF) or paste a summary. We extract an editable profile (title, problem, method, tools, results, limitations, future work). Every question is grounded in it. |
| **A real examiner arc** | 6-8 questions per session: overview → motivation → method → implementation → results → limitations → future work → curveball. Vague answers get up to 2 follow-ups. |
| **Three ways to practise** | **Text** (works everywhere) · **Voice only** (you read the question and answer out loud, in English or Urdu) · **Video** (voice + webcam delivery cues). Switch any time between sessions; failures degrade gracefully Video → Voice → Text. |
| **Rubric feedback** | Clarity, structure, relevance (1-5), a one-line comment, and an outline of a *stronger* answer built only from your own facts. |
| **Delivery metrics (non-AI)** | Word count, filler words, pace (WPM), pauses; in Video mode: eye-contact estimate, head steadiness, face-in-frame. |
| **Made for Pakistani students** | English or **Roman-Urdu/English mix**; content is judged, not accent. |
| **Progress** | Dashboard with rubric trends, confidence before → after, eye-contact trend (Video sessions), practice-mode badges. |
| **Practice tools** | Retry a question (both attempts saved, improvement shown), 4 examiner personas, 3 difficulty levels, FYP / viva / HR modes, post-session coach chat (10 messages), Markdown question bank export, revocable scores-only share link, on-device replay. |

## 3. How it compares

| | **AI Examiner** | General interview-practice apps | Speech-coaching platforms (e.g. Yoodli) |
|---|---|---|---|
| Built for FYP defense / viva | ✅ | ❌ job interviews | ❌ communication / sales roleplay |
| Questions generated from **your own report** | ✅ | Usually generic or CV/job-ad based | Scenario/persona based |
| Rubric specific to explaining technical work | ✅ clarity / structure / relevance | Varies | Delivery-focused (pace, fillers, tone) |
| Roman-Urdu / English code-switching | ✅ | Rarely | English only listed |
| On-camera delivery cues, video stays on device | ✅ (opt-in) | Varies | Varies |
| Free for students | ✅ (you host it) | Often paid tiers | Paid / per-seat plans |
| Delete-all-my-data, no PDF/video stored | ✅ | Varies | Varies |

*Comparison is at the category level and based on public product listings at the time of writing (Yoodli: speech coaching & AI roleplay, English, per-seat/enterprise pricing). **Verify the exact products you name (e.g. Mock Interview: AI Coach, Interview Practice with AI, FinalRound AI) before you submit**, as features and pricing change.*

## 4. Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[Next.js pages\nText / Voice / Video]
    STT[Web Speech API\nspeech-to-text]
    MP[MediaPipe Face Landmarker\nWASM, on-device]
  end
  subgraph "Next.js server (Vercel)"
    PX[proxy.ts\nauth gate + cookie refresh]
    API[API routes\ningest · session · question\nevaluate · summary · chat · export]
    FLOW[lib/flow.ts\nstate machine + caps]
    MET[lib/metrics.ts\nnon-AI metrics]
    LLMW[lib/llm.ts\nretry · fallback · zod]
    RL[ratelimit\nservice role]
  end
  SB[(Supabase\nAuth + Postgres + RLS)]
  LLM[[LLM provider\nOpenRouter]]

  UI -->|text + 3 numbers\nnever video| API
  STT --> UI
  MP -->|eye contact · steadiness\nface-in-frame| UI
  UI --> PX --> API
  API --> FLOW & MET & LLMW & RL
  API <-->|user-scoped client\nRow Level Security| SB
  RL -->|usage counters| SB
  LLMW --> LLM
```

**Key design points**

- **The server derives the next step from saved turns** (`lib/flow.ts`), so refreshes, double-clicks and two tabs can never skip, duplicate or exceed the question cap. A unique `(session_id, idx)` constraint backs this up in the database.
- **Never trust the client for scores or counts.** Filler words/word count are recomputed on the server; video numbers are range-validated and only stored for Video sessions; `confidence` and rubric averages are computed server-side.
- **User text is data, not instructions.** Student answers and PDF text are fenced in delimiters, sanitised, and the prompts state they must never be obeyed (prompt-injection defence, covered by `npm run eval`).
- **RLS everywhere.** API routes run as the signed-in user. Rate limiting and public share links use `SECURITY DEFINER` database functions (`consume_usage`, `get_shared_summary`) that can only touch the caller's own counter or expose three score averages, so no service-role key is needed at runtime.

## 5. Tech stack

Next.js 16 (App Router, `proxy.ts`) · React 19 · TypeScript · Tailwind CSS v4 · Supabase (Auth, Postgres, RLS) · OpenRouter (any OpenAI-compatible API) · Zod 4 · Recharts · MediaPipe Tasks Vision · pdf-parse · Web Speech API.

## 6. Setup

### 6.1 Prerequisites
Node 20+ (tested on 22), a free [Supabase](https://supabase.com) project, an [OpenRouter](https://openrouter.ai) API key.

### 6.2 Install
```bash
npm install          # also copies the MediaPipe WASM runtime into /public/mediapipe
cp .env.example .env.local   # then fill it in (see below)
```

### 6.3 Supabase
1. **SQL editor →** paste and run [`supabase/schema.sql`](supabase/schema.sql). It is safe to re-run (idempotent) and upgrades an older database in place.
2. **Authentication → Providers:** Email is on by default. For quick demos you may turn **off** "Confirm email" (Authentication → Sign In / Providers → Email); otherwise new users must click an email link first.
3. **Google sign-in (optional but in the brief):** create an OAuth client in Google Cloud Console (type *Web application*), add the redirect URL shown in Supabase (Authentication → Providers → Google), paste the Client ID/Secret into Supabase, enable Google.
4. **Authentication → URL Configuration:** set *Site URL* to your deployed URL, and add `http://localhost:3000/**` and your Vercel URL `/**` to *Redirect URLs*.
5. **Project Settings → API:** copy the URL, the `anon` key and the `service_role` key into `.env.local`.

### 6.4 Environment variables

| Variable | Notes |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | From Supabase API settings |
| `SUPABASE_SERVICE_ROLE_KEY` | **Optional**, server only. Rate limits and share links run through secured database functions in `schema.sql`, so the app works without it. Only `npm run seed:demo` needs it |
| `LLM_API_KEY`, `LLM_MODEL` | OpenRouter key and a fast, cheap model |
| `LLM_FALLBACK_MODEL` | Optional backup model used if the primary keeps failing |
| `LLM_BASE_URL` | Defaults to OpenRouter; any OpenAI-compatible endpoint works |
| `DAILY_SESSION_LIMIT` (5), `DAILY_LLM_CALL_LIMIT` (200), `MAX_QUESTIONS_PER_SESSION` (8) | Free-tier protection. Env values can only make the limit *stricter*; the hard cap lives in the `app_settings` table (change with SQL) |
| `NEXT_PUBLIC_SITE_URL` | Your public URL (OAuth redirects) |

Values are sanitised (CRLF line endings and inline `# comments` are stripped), so a Windows-edited `.env.local` will not break the keys.

### 6.5 Run
```bash
npm run dev          # http://localhost:3000
npm run build && npm start
```

### 6.6 Deploy to Vercel
Push to GitHub → *Import project* in Vercel → add every variable above (`NEXT_PUBLIC_SITE_URL` = your Vercel URL) → deploy. Then add that URL to Supabase *Redirect URLs*. **Camera/microphone require HTTPS**, which Vercel provides.

### 6.7 Demo account
```bash
npm run seed:demo    # creates demo@fyp-practicer.app with 3 sample sessions and prints the password
```
Seeded sessions are sample data (labelled as such in the script), good for showing the dashboard charts and Video trend. Always also do a **fresh-account** run on the live URL.

## 7. Quality checks

```bash
npm run lint && npm run typecheck && npm test && npm run build
npm run eval:dry     # prompt/fixture sanity, no API key needed
npm run eval         # LIVE: strong > mediocre > vague scoring, prompt-injection check (uses your LLM key)
```

`npm test` (46 tests) covers filler-word heuristics, the question-flow state machine (resume, follow-up caps, retries, hard cap), follow-up difficulty rules, LLM wrapper behaviour over real HTTP (JSON repair, fallback model, retry), PDF extraction, video-metric math, schema leniency and prompt-injection sanitising. The SQL schema and its Row Level Security were verified on a real PostgreSQL (two-user isolation, usage-tamper protection, uniqueness, cascades). See [`TESTING.md`](TESTING.md) for the manual acceptance script.

Use `/dev/video` to verify and tune the Video metrics for *your* webcam.

## 8. Privacy & ethics

- **Stored:** account email, the reviewed project profile, session turns (questions, answers/transcripts, scores, delivery numbers), usage counters, optional feedback.
- **Never stored:** the PDF or its text, video, audio, photos, frames.
- **Video mode is opt-in per session** with a consent dialog; analysis runs in the browser; only 3 numbers per answer are saved; the optional replay lives in browser memory only.
- **No emotion or "confidence" inference** from the face. Metrics are described as *estimates* of measurable cues.
- **Delete** one session, one project, or **all your data** in one click. Public share links show scores only and are revocable.
- Voice recognition uses the browser's built-in service (Chrome/Edge/Safari), which may send audio to that vendor. Text mode avoids this.
- All feedback is labelled **"Practice feedback only. Not a grade prediction."**

## 9. Limitations (honest)

- LLM feedback can be wrong or inconsistent; it is a practice aid, not an assessor. The profile is editable and prompts forbid inventing facts, but errors are possible.
- Browser speech recognition is weak on Roman Urdu and heavy accents; typing is always available and transcripts are editable.
- Video metrics are rough estimates (glasses, lighting, camera angle matter). Eye contact = head pose + coarse gaze relative to a short per-session calibration; thresholds are in `lib/video-metrics.ts` and were *not* validated on a large population.
- Filler-word detection is a heuristic (`like`/`so` count only in filler-like positions).
- Scanned (image-only) PDFs cannot be read; paste a summary instead.
- Posture/fidgeting analysis (MediaPipe Pose) was left out on purpose (lowest-priority item in the plan).
- Rate limits count by UTC day.

## 10. Project structure

```
app/            pages (landing, login, dashboard, project, session, summary, share, privacy, dev/video) + app/api/*
components/     ExaminerPanel, AnswerInput, VoiceRecorder, CameraPreview, FeedbackCard, DeliveryCard,
                ScoreTrendChart, ConsentDialog, ui/*
lib/            llm.ts, prompts.ts, schemas.ts, flow.ts, metrics.ts, speech.ts, video-metrics.ts, ratelimit.ts, ...
supabase/       schema.sql
scripts/        eval.ts, seed-demo.mjs, copy-mediapipe.mjs
tests/          unit tests + fixtures
```

See [`DECISIONS.md`](DECISIONS.md) for how and why things were built this way, and [`PROJECT_PLAN.md`](PROJECT_PLAN.md) for the original plan.

## 11. Before you submit: things only you can fill in

- [ ] Real validation numbers and a real citation (Section 1)
- [ ] Verify the competitor names/claims in the comparison table
- [ ] Deploy to Vercel, set env vars, add the URL to Supabase redirect URLs
- [ ] Run `npm run eval` once with your key and paste the results into your report
- [ ] Fresh-account run-through on the live URL (TESTING.md) and a recorded backup demo video
- [ ] If your keys were ever shared (e.g. zipped `.env.local`), **rotate them**
