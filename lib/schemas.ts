import { z } from "zod"

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/** LLMs sometimes return a string where we want a list. Accept both. */
const stringList = (maxItems: number, maxLen: number) =>
  z.preprocess(
    (v) => {
      if (v == null) return []
      if (typeof v === "string") {
        return v
          .split(/\r?\n|;|,(?=\s)/)
          .map((s) => s.replace(/^[-•*\d.)\s]+/, "").trim())
          .filter(Boolean)
      }
      return v
    },
    z.array(z.string().transform((x) => x.trim().slice(0, maxLen))).transform((a) => a.filter(Boolean).slice(0, maxItems))
  )

/** A 1-5 score. Accepts "4", 3.6 (rounded), and clamps out-of-range values. */
const score = z.coerce
  .number()
  .refine((n) => Number.isFinite(n), "score must be a number")
  .transform((n) => Math.min(5, Math.max(1, Math.round(n))))

/** Over-long text is clipped, never rejected: a slightly wordy model reply must not fail the whole request. */
const text = (max: number) => z.string().transform((x) => x.trim().slice(0, max))

/** Optional text that the LLM may return as null. */
const lenientText = (max: number) =>
  z.preprocess((v) => (v == null ? "" : typeof v === "string" ? v : String(v)), text(max))

/* ------------------------------------------------------------------ */
/* Project profile (ingest output + editable form)                     */
/* ------------------------------------------------------------------ */

export const ProjectProfileSchema = z.object({
  title: z.preprocess((v) => (typeof v === "string" ? v : ""), z.string().trim().min(1, "Title is required").transform((x) => x.slice(0, 200))),
  problem: lenientText(2000),
  objectives: stringList(10, 300),
  method: lenientText(2500),
  tools: stringList(25, 80),
  results: lenientText(2500),
  limitations: lenientText(1500),
  future_work: lenientText(1500),
})

export type ProjectProfile = z.infer<typeof ProjectProfileSchema>

/** Ingest is more forgiving about a missing title: the student edits it afterwards. */
export const IngestProfileSchema = ProjectProfileSchema.extend({
  title: z.preprocess((v) => (typeof v === "string" && v.trim() ? v : "Untitled project"), z.string().trim().transform((x) => x.slice(0, 200))),
})

export const ProjectSaveSchema = z.object({
  id: z.uuid().optional(),
  profile: ProjectProfileSchema,
})

/* ------------------------------------------------------------------ */
/* LLM outputs                                                         */
/* ------------------------------------------------------------------ */

export const QuestionLLMSchema = z.object({
  question: z.string().trim().min(5, "question too short").transform((x) => x.slice(0, 600)),
})

export const EvaluationSchema = z.object({
  clarity: score,
  structure: score,
  relevance: score,
  needs_followup: z.preprocess((v) => (typeof v === "string" ? v.toLowerCase() === "true" : v), z.boolean()),
  followup_reason: lenientText(400),
  comment: z.string().trim().min(1).transform((x) => x.slice(0, 500)),
  better_outline: stringList(3, 300).refine((a) => a.length >= 1, "better_outline needs at least 1 point"),
})

export type Evaluation = z.infer<typeof EvaluationSchema>

export const SummaryLLMSchema = z.object({
  strengths: stringList(3, 300).refine((a) => a.length >= 1, "need at least 1 strength"),
  improvements: stringList(3, 300).refine((a) => a.length >= 1, "need at least 1 improvement"),
  practice_plan: stringList(3, 300).refine((a) => a.length >= 1, "need at least 1 practice step"),
})

/** What we store in sessions.summary_json: scores are computed server-side, never taken from the LLM. */
export interface Summary {
  overall: { clarity: number; structure: number; relevance: number }
  strengths: string[]
  improvements: string[]
  practice_plan: string[]
  answered: number
  generated_at: string
  /** true when the AI was unavailable and a rule-based summary was produced instead */
  fallback?: boolean
}

/* ------------------------------------------------------------------ */
/* Video metrics (numbers only; no frames are ever sent)               */
/* ------------------------------------------------------------------ */

export const VideoMetricsSchema = z.object({
  eye_contact_pct: z.number().min(0).max(100),
  head_steadiness: z.number().min(0).max(100),
  face_in_frame_pct: z.number().min(0).max(100),
  samples: z.number().int().min(0).max(100000).optional(),
})

export type VideoMetrics = z.infer<typeof VideoMetricsSchema>

/* ------------------------------------------------------------------ */
/* API inputs                                                          */
/* ------------------------------------------------------------------ */

export const SessionCreateSchema = z.object({
  projectId: z.uuid(),
  mode: z.enum(["fyp", "viva", "hr"]),
  difficulty: z.enum(["friendly", "standard", "strict"]).default("standard"),
  persona: z.enum(["balanced", "technical", "skeptical", "supportive"]).default("balanced"),
  language: z.enum(["en", "ur-en"]).default("en"),
  practice_mode: z.enum(["text", "voice", "video"]).default("text"),
  confidence_before: z.number().int().min(1).max(5),
  context_text: z.string().trim().max(3000).optional(),
})

export const SessionPatchSchema = z
  .object({
    practice_mode: z.enum(["text", "voice", "video"]).optional(),
    confidence_after: z.number().int().min(1).max(5).optional(),
    share: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Nothing to update")

export const QuestionRequestSchema = z.object({
  sessionId: z.uuid(),
  /** Ask for the same question again ("Retry this question"). */
  retryTurnId: z.uuid().optional(),
})

export const AnswerSubmissionSchema = z.object({
  turnId: z.uuid(),
  answer: z.string().trim().min(1, "Answer is empty").max(6000, "Answer is too long (max 6000 characters)"),
  /** Client-side timing only. Counts and rates are recomputed on the server. */
  metrics: z
    .object({
      duration_s: z.number().min(0).max(3600).optional(),
      pause_count: z.number().int().min(0).max(500).optional(),
      longest_pause_s: z.number().min(0).max(600).optional(),
    })
    .default({}),
  video_metrics: VideoMetricsSchema.optional(),
})

export const SummaryRequestSchema = z.object({
  sessionId: z.uuid(),
  force: z.boolean().optional(),
})

export const ChatRequestSchema = z.object({
  sessionId: z.uuid(),
  message: z.string().trim().min(1, "Message is empty").max(600, "Please keep questions under 600 characters"),
})

export const TransliterateRequestSchema = z.object({
  text: z.string().trim().min(1, "Nothing to convert").max(6000),
  hint: z.string().trim().max(600).optional(),
})

export const FeedbackSchema = z.object({
  sessionId: z.uuid(),
  useful: z.boolean(),
  comment: z.string().trim().max(1000).optional(),
})

export type SessionCreate = z.infer<typeof SessionCreateSchema>
export type AnswerSubmission = z.infer<typeof AnswerSubmissionSchema>
