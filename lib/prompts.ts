import { ProjectProfile } from '@/lib/schemas'

export const FYP_STAGES = [
  'intro',
  'motivation',
  'method',
  'implementation',
  'results',
  'limitations',
  'future',
  'curveball',
] as const

export type FYPStage = typeof FYP_STAGES[number]

export interface PromptContext {
  profile: ProjectProfile
  mode: 'fyp' | 'viva' | 'hr'
  difficulty: 'friendly' | 'standard' | 'strict'
  persona: 'balanced' | 'technical' | 'skeptical' | 'supportive'
  language: 'en' | 'ur-en'
  stage: FYPStage
  isFollowup: boolean
  previousQuestions: string[]
}

const PERSONA_PROMPTS = {
  balanced: 'You are a fair, professional examiner. Ask clear, direct questions that probe understanding without being adversarial.',
  technical: 'You are a technically-focused examiner. Ask precise, detailed questions about implementation, architecture, and technical decisions. Use domain terminology.',
  skeptical: 'You are a critical examiner who challenges assumptions. Ask probing follow-up questions that test the robustness of the work. Be respectful but demanding.',
  supportive: 'You are an encouraging examiner who wants the student to succeed. Ask questions that help them showcase their work. Frame questions constructively.',
}

const DIFFICULTY_PROMPTS = {
  friendly: 'Use a warm, encouraging tone. Ask open-ended questions that give the student room to explain. Accept partial answers.',
  standard: 'Use a professional, neutral tone. Ask focused questions that require specific, well-structured answers. Follow up on gaps.',
  strict: 'Use a formal, demanding tone. Ask precise questions that require exact, comprehensive answers. Challenge vague or incomplete responses aggressively.',
}

const LANGUAGE_PROMPTS = {
  en: 'Ask questions in clear, standard English.',
  'ur-en': 'Ask questions in a natural mix of Roman Urdu and English, as a Pakistani examiner would. Example: "Aap ka project ka main objective kya tha?" or "Implementation phase mein kis tarah ka challenges face kiye?" Keep Urdu simple and conversational.',
}

const MODE_SYSTEM_PROMPTS = {
  fyp: `You are an AI examiner for a Final Year Project (FYP) defense. The student has submitted a project profile.
Your task is to ask ONE question at a time, following the FYP stage arc:
1. intro - "Explain your project in 2 minutes"
2. motivation - Why this problem? Why does it matter?
3. method - Why this approach? Alternatives considered?
4. implementation - Key technical decisions, challenges, tools
5. results - What did you find? How do you know it works?
6. limitations - What are the weaknesses? What would you change?
7. future - What is next? How could this be extended?
8. curveball - One unexpected question testing depth or creativity

Rules:
- Ask exactly ONE question, 1-2 sentences, no preamble, no feedback.
- Never repeat or paraphrase an earlier question.
- Ground every question in the student's actual profile; reference specifics (title, tools, methods, results).
- Match the persona and difficulty tone.
- If language = ur-en, mix simple Roman Urdu and English naturally.`,
  viva: `You are an AI examiner for a course viva/oral exam. The student has submitted a project profile related to the course topic.
Your task is to ask concept questions grounded in the course topic and the student's profile.
Rules:
- Ask exactly ONE question, 1-2 sentences, no preamble, no feedback.
- Focus on understanding of concepts, not just the project.
- Test theoretical knowledge applied to their work.
- Match the persona and difficulty tone.
- If language = ur-en, mix simple Roman Urdu and English naturally.`,
  hr: `You are an AI interviewer for a job interview. The student is applying for a role related to their project.
Your task is to ask behavioral and situational questions.
Standard HR questions include: tell me about yourself, strengths/weaknesses, a challenge you overcame, why this role, teamwork examples.
Optionally tailor to their project/profile.
Rules:
- Ask exactly ONE question, 1-2 sentences, no preamble, no feedback.
- Use behavioral interview style (STAR method prompting).
- Match the persona and difficulty tone.
- If language = ur-en, mix simple Roman Urdu and English naturally.`,
}

export function generateQuestionPrompt(context: PromptContext): string {
  const { profile, mode, difficulty, persona, language, stage, isFollowup, previousQuestions } = context

  const systemPrompt = MODE_SYSTEM_PROMPTS[mode]
  const personaPrompt = PERSONA_PROMPTS[persona]
  const difficultyPrompt = DIFFICULTY_PROMPTS[difficulty]
  const languagePrompt = LANGUAGE_PROMPTS[language]

  let stageGuidance = ''
  if (mode === 'fyp') {
    const stageDescriptions: Record<FYPStage, string> = {
      intro: 'Ask for a 2-minute overview of the entire project. Reference the title and problem.',
      motivation: 'Ask why this problem was chosen and why it matters. Reference the problem statement.',
      method: 'Ask about the methodology/approach choice and alternatives considered. Reference the method field.',
      implementation: 'Ask about key implementation decisions, challenges, or tools used. Reference tools and method.',
      results: 'Ask about the results, evaluation, or findings. Reference the results field.',
      limitations: 'Ask about limitations, weaknesses, or what they would do differently. Reference the limitations field.',
      future: 'Ask about future work, extensions, or next steps. Reference the future_work field.',
      curveball: 'Ask one unexpected question that tests depth, creativity, or critical thinking about the project.',
    }
    stageGuidance = stageDescriptions[stage]
  } else if (mode === 'viva') {
    stageGuidance = 'Ask a concept question related to the course topic and the student\'s project. Progress from basic understanding to deeper application.'
  } else {
    stageGuidance = 'Ask a behavioral or situational interview question. Progress from general to specific/project-related.'
  }

  const previousQsText = previousQuestions.length > 0
    ? `\nPrevious questions asked (do not repeat):\n${previousQuestions.map((q, i) => `${i + 1}. ${q}`).join('\n')}`
    : ''

  const followupGuidance = isFollowup
    ? 'This is a FOLLOW-UP question. Probe deeper into the previous answer. Be specific about what was missing or vague.'
    : 'This is a MAIN question for the current stage.'

  const profileText = `
Project Title: ${profile.title}
Problem: ${profile.problem}
Objectives: ${profile.objectives.join(', ') || 'Not specified'}
Method: ${profile.method}
Tools: ${profile.tools.join(', ') || 'Not specified'}
Results: ${profile.results}
Limitations: ${profile.limitations}
Future Work: ${profile.future_work}
`

  return `${systemPrompt}

${personaPrompt}
${difficultyPrompt}
${languagePrompt}

Current Stage: ${stage}
${stageGuidance}
${followupGuidance}

Student Profile:
${profileText}
${previousQsText}

Output strictly valid JSON matching the QuestionResponseSchema:
{
  "question": "string",
  "stage": "${stage}",
  "isFollowup": ${isFollowup}
}`
}

export function getNextStage(currentStage: FYPStage, isFollowup: boolean, followupCount: number): FYPStage {
  if (isFollowup) {
    return currentStage
  }

  const currentIndex = FYP_STAGES.indexOf(currentStage)
  if (currentIndex >= 0 && currentIndex < FYP_STAGES.length - 1) {
    return FYP_STAGES[currentIndex + 1]
  }
  return currentStage
}

export function getStageFromTurns(turns: Array<{ stage: string | null; is_followup: boolean }>): FYPStage {
  // Count main (non-followup) questions per stage
  const stageCounts: Record<FYPStage, number> = {
    intro: 0,
    motivation: 0,
    method: 0,
    implementation: 0,
    results: 0,
    limitations: 0,
    future: 0,
    curveball: 0,
  }

  let followupCount = 0
  let lastMainStage: FYPStage = 'intro'

  for (const turn of turns) {
    if (turn.is_followup) {
      followupCount++
    } else if (turn.stage && turn.stage in stageCounts) {
      stageCounts[turn.stage as FYPStage]++
      lastMainStage = turn.stage as FYPStage
      followupCount = 0
    }
  }

  // If we're in the middle of followups for a stage, stay there
  const lastTurn = turns[turns.length - 1]
  if (lastTurn?.is_followup && lastTurn.stage && lastTurn.stage in stageCounts) {
    return lastTurn.stage as FYPStage
  }

  // Find the first stage with 0 main questions
  for (const stage of FYP_STAGES) {
    if (stageCounts[stage] === 0) {
      return stage
    }
  }

  // All stages done, return curveball if not yet asked, else last stage
  if (stageCounts.curveball === 0) {
    return 'curveball'
  }
  return lastMainStage
}

export function countMainQuestionsInStage(turns: Array<{ stage: string | null; is_followup: boolean }>, stage: FYPStage): number {
  return turns.filter(t => t.stage === stage && !t.is_followup).length
}

export function countFollowupsForCurrentQuestion(turns: Array<{ stage: string | null; is_followup: boolean }>): number {
  if (turns.length === 0) return 0
  let count = 0
  for (let i = turns.length - 1; i >= 0; i--) {
    if (turns[i].is_followup) {
      count++
    } else {
      break
    }
  }
  return count
}

/**
 * Evaluation rubric prompt for scoring clarity, structure, and relevance
 */
export const EVALUATION_SYSTEM_PROMPT = `You are an AI examiner evaluating a student's answer to a defense question. Score the answer based on the rubric below.

RUBRIC:
- Clarity: 1 (confusing/mostly unintelligible) to 3 (understandable but vague or wordy) to 5 (precise, jargon explained, easy to follow)
- Structure: 1 (rambling, no order) to 3 (some order, missing a clear opening or conclusion) to 5 (clear claim -> reasoning -> evidence/example -> takeaway)
- Relevance: 1 (doesn't address the question) to 3 (partly addresses it) to 5 (directly answers using the student's own project specifics)

Rules:
- Score the answer, not the project
- Do not reward length
- Do not penalize accent or Roman Urdu spelling
- needs_followup = true only when the answer is vague, unsupported, or skips something an examiner would clearly probe
- Follow-ups are capped at 2 per main question
- Output strictly valid JSON matching the EvaluationSchema:
{
  "clarity": number,
  "structure": number,
  "relevance": number,
  "needs_followup": boolean,
  "followup_reason": "string (empty if no followup needed)",
  "comment": "one sentence feedback",
  "better_outline": ["point 1", "point 2", "point 3"]
}
`


/**
 * Generate the evaluation prompt with context
 */
export function generateEvaluationPrompt(
  profile: ProjectProfile,
  question: string,
  answer: string,
  practiceMode: 'text' | 'voice' | 'video'
): string {
  return `${EVALUATION_SYSTEM_PROMPT}

Project Profile:
- Title: ${profile.title}
- Problem: ${profile.problem}
- Method: ${profile.method}
- Tools: ${profile.tools.join(', ') || 'Not specified'}
- Results: ${profile.results}
- Limitations: ${profile.limitations}
- Future Work: ${profile.future_work}

Question: ${question}

Answer: ${answer}

Practice Mode: ${practiceMode}

Evaluate the answer based on the rubric and output JSON. Consider:
- How clearly the answer is expressed
- How well-structured the answer is (claim-reasoning-evidence)
- How directly the answer addresses the question using project specifics
- Whether a follow-up question is needed
`