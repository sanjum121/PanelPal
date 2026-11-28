import { z } from 'zod'

// Project Profile (output from /api/ingest)
export const ProjectProfileSchema = z.object({
  title: z.string().min(1),
  problem: z.string(),
  objectives: z.array(z.string()).default([]),
  method: z.string(),
  tools: z.array(z.string()).default([]),
  results: z.string(),
  limitations: z.string(),
  future_work: z.string(),
})

export type ProjectProfile = z.infer<typeof ProjectProfileSchema>

// Question generation response
export const QuestionResponseSchema = z.object({
  question: z.string().min(1),
  stage: z.enum(['intro', 'motivation', 'method', 'implementation', 'results', 'limitations', 'future', 'curveball']),
  isFollowup: z.boolean().default(false),
})

export type QuestionResponse = z.infer<typeof QuestionResponseSchema>

// Evaluation response
export const EvaluationSchema = z.object({
  clarity: z.number().int().min(1).max(5),
  structure: z.number().int().min(1).max(5),
  relevance: z.number().int().min(1).max(5),
  needs_followup: z.boolean(),
  followup_reason: z.string(),
  comment: z.string(),
  better_outline: z.array(z.string()).min(1).max(3),
})

export type Evaluation = z.infer<typeof EvaluationSchema>

// Summary response
export const SummarySchema = z.object({
  overall: z.object({
    clarity: z.number(),
    structure: z.number(),
    relevance: z.number(),
  }),
  strengths: z.array(z.string()).length(3),
  improvements: z.array(z.string()).length(3),
  practice_plan: z.array(z.string()).length(3),
})

export type Summary = z.infer<typeof SummarySchema>

// Session setup input
export const SessionSetupSchema = z.object({
  projectId: z.string().uuid(),
  mode: z.enum(['fyp', 'viva', 'hr']),
  difficulty: z.enum(['friendly', 'standard', 'strict']).default('standard'),
  persona: z.enum(['balanced', 'technical', 'skeptical', 'supportive']).default('balanced'),
  language: z.enum(['en', 'ur-en']).default('en'),
  practice_mode: z.enum(['text', 'voice', 'video']).default('text'),
  confidence_before: z.number().int().min(1).max(5),
})

export type SessionSetup = z.infer<typeof SessionSetupSchema>

// Answer submission
export const AnswerSubmissionSchema = z.object({
  turnId: z.string().uuid(),
  answer: z.string().min(1),
  metrics: z.object({
    word_count: z.number().int(),
    duration_s: z.number(),
    wpm: z.number().optional(),
    filler_count: z.number().int().optional(),
    filler_rate: z.number().optional(),
  }),
})

export type AnswerSubmission = z.infer<typeof AnswerSubmissionSchema>