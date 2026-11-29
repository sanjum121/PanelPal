import type { Evaluation, ProjectProfile, Summary, VideoMetrics } from "@/lib/schemas"

export type PracticeMode = "text" | "voice" | "video"
export type ExamMode = "fyp" | "viva" | "hr"
export type Difficulty = "friendly" | "standard" | "strict"
export type Persona = "balanced" | "technical" | "skeptical" | "supportive"
export type Language = "en" | "ur-en"

export interface AnswerMetrics {
  word_count: number
  filler_count: number
  filler_rate: number
  /** Voice/Video only */
  duration_s?: number
  wpm?: number
  pause_count?: number
  longest_pause_s?: number
}

export interface StoredEvaluation extends Evaluation {
  /** Final decision after difficulty threshold + the 2-follow-up cap. */
  needs_followup: boolean
}

export interface TurnRow {
  id: string
  session_id: string
  idx: number
  stage: string | null
  is_followup: boolean
  question: string
  answer: string | null
  scores_json: StoredEvaluation | null
  metrics_json: AnswerMetrics | null
  video_metrics_json: VideoMetrics | null
  retry_of: string | null
  created_at: string
}

export interface SessionRow {
  id: string
  user_id: string
  project_id: string | null
  mode: ExamMode
  difficulty: Difficulty
  persona: Persona
  language: Language
  practice_mode: PracticeMode
  requested_practice_mode: PracticeMode | null
  confidence_before: number | null
  confidence_after: number | null
  summary_json: SessionSummary | null
  context_text: string | null
  share_token: string | null
  created_at: string
  completed_at: string | null
}

export interface ProjectRow {
  id: string
  user_id: string
  title: string
  profile_json: ProjectProfile
  created_at: string
}

export type SessionSummary = Summary

export interface ChatMessageRow {
  id: string
  role: "user" | "assistant"
  content: string
  created_at: string
}

export const PRACTICE_MODE_RANK: Record<PracticeMode, number> = { text: 0, voice: 1, video: 2 }
