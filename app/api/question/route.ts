import { supabaseServer } from '@/lib/supabase-server'
import { callLLM } from '@/lib/llm'
import { QuestionResponseSchema } from '@/lib/schemas'
import { generateQuestionPrompt, getStageFromTurns, countFollowupsForCurrentQuestion } from '@/lib/prompts'
import { NextResponse } from 'next/server'

const MAX_FOLLOWUPS_PER_QUESTION = 2

interface QuestionRequestBody {
  sessionId: string
}

export async function POST(req: Request) {
  try {
    const body: QuestionRequestBody = await req.json()

    if (!body.sessionId) {
      return NextResponse.json({ error: 'sessionId is required' }, { status: 400 })
    }

    // Fetch session with its project profile
    const { data: session, error: sessionError } = await supabaseServer
      .from('sessions')
      .select('id, project_id, mode, difficulty, persona, language')
      .eq('id', body.sessionId)
      .single()

    if (sessionError || !session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    const { data: project, error: projectError } = await supabaseServer
      .from('projects')
      .select('title, profile_json')
      .eq('id', session.project_id)
      .single()

    if (projectError || !project) {
      return NextResponse.json({ error: 'Project not found' }, { status: 404 })
    }

    const profile = project.profile_json as any

    // Fetch previous turns to determine the next stage
    const { data: turns, error: turnsError } = await supabaseServer
      .from('turns')
      .select('idx, stage, is_followup')
      .eq('session_id', body.sessionId)
      .order('idx', { ascending: true })

    if (turnsError) {
      return NextResponse.json({ error: 'Failed to fetch turns' }, { status: 500 })
    }

    const stage = getStageFromTurns(turns || [])
    const followupCount = countFollowupsForCurrentQuestion(turns || [])
    const isFollowup = followupCount > 0 && followupCount < MAX_FOLLOWUPS_PER_QUESTION

    // Enforce hard cap on main questions per session
    const mainQuestionCount = (turns || []).filter(t => !t.is_followup).length

    const previousQuestions = (turns || [])
      .filter(t => t.stage)
      .map(t => t.stage)

    // Build prompt
    const prompt = generateQuestionPrompt({
      profile,
      mode: session.mode as 'fyp' | 'viva' | 'hr',
      difficulty: session.difficulty as 'friendly' | 'standard' | 'strict',
      persona: session.persona as 'balanced' | 'technical' | 'skeptical' | 'supportive',
      language: session.language as 'en' | 'ur-en',
      stage,
      isFollowup,
      previousQuestions,
    })

    // Call LLM with JSON schema validation
    const llmResponse = await callLLM({
      system: 'You are an AI examiner. Output strictly valid JSON only.',
      messages: [{ role: 'user', content: prompt }],
      jsonSchema: QuestionResponseSchema,
      temperature: 0.7,
    })

    const questionResponse = QuestionResponseSchema.parse(llmResponse)

    // Save turn to database
    const nextIdx = (turns || []).length + 1
    const { error: insertError } = await supabaseServer
      .from('turns')
      .insert({
        session_id: body.sessionId,
        idx: nextIdx,
        stage: questionResponse.stage,
        is_followup: questionResponse.isFollowup,
        question: questionResponse.question,
      })

    if (insertError) {
      return NextResponse.json({ error: 'Failed to save turn' }, { status: 500 })
    }

    return NextResponse.json({
      question: questionResponse.question,
      stage: questionResponse.stage,
      isFollowup: questionResponse.isFollowup,
    })
  } catch (error: any) {
    console.error('Question generation error:', error)
    return NextResponse.json({ error: error.message || 'Failed to generate question' }, { status: 500 })
  }
}
