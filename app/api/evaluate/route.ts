import { NextRequest, NextResponse } from 'next/server'
import { supabaseServer } from '@/lib/supabase-server'
import { callLLM } from '@/lib/llm'
import { EvaluationSchema, AnswerSubmissionSchema } from '@/lib/schemas'
import { generateEvaluationPrompt, countFollowupsForCurrentQuestion } from '@/lib/prompts'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()

    // Validate request body
    const parseResult = AnswerSubmissionSchema.safeParse(body)
    if (!parseResult.success) {
      return NextResponse.json(
        { error: 'Invalid request body', details: parseResult.error.flatten() },
        { status: 400 }
      )
    }

    const { turnId, answer, metrics } = parseResult.data

    // Fetch turn along with session and project
    const { data: turn, error: turnError } = await supabaseServer
      .from('turns')
      .select(`
        id,
        session_id,
        idx,
        stage,
        is_followup,
        question,
        sessions (
          id,
          practice_mode,
          projects (
            title,
            problem,
            objectives,
            method,
            tools,
            results,
            limitations,
            future_work
          )
        )
      `)
      .eq('id', turnId)
      .single()

    if (turnError || !turn) {
      return NextResponse.json(
        { error: 'Turn not found', details: turnError?.message },
        { status: 404 }
      )
    }

    const session = turn.sessions as any
    if (!session || !session.projects) {
      return NextResponse.json(
        { error: 'Associated session or project profile not found' },
        { status: 404 }
      )
    }

    const projectProfile = session.projects
    const practiceMode = session.practice_mode || 'text'

    // Fetch all turns for this session to count follow-ups for the current question
    const { data: sessionTurns, error: turnsError } = await supabaseServer
      .from('turns')
      .select('stage, is_followup')
      .eq('session_id', turn.session_id)
      .order('idx', { ascending: true })

    if (turnsError) {
      console.warn('Error fetching session turns:', turnsError)
    }

    const currentFollowupCount = countFollowupsForCurrentQuestion(sessionTurns || [])

    // Generate evaluation prompt
    const prompt = generateEvaluationPrompt(
      projectProfile,
      turn.question,
      answer,
      practiceMode
    )

    // Call LLM for evaluation
    const evaluation = await callLLM({
      system: 'You are an AI examiner evaluating candidate answers strictly adhering to the specified rubric format.',
      messages: [{ role: 'user', content: prompt }],
      jsonSchema: EvaluationSchema,
      temperature: 0.3
    })

    // Determine follow-up logic:
    // If evaluation says needs_followup AND current follow-up count for this question is < 2
    const canFollowup = currentFollowupCount < 2
    const needsFollowup = evaluation.needs_followup && canFollowup

    const finalEvaluation = {
      ...evaluation,
      needs_followup: needsFollowup
    }

    // Update turn with answer, scores_json, and metrics_json
    const { error: updateError } = await supabaseServer
      .from('turns')
      .update({
        answer,
        scores_json: finalEvaluation,
        metrics_json: metrics
      })
      .eq('id', turnId)

    if (updateError) {
      console.error('Error updating turn:', updateError)
      return NextResponse.json(
        { error: 'Failed to update turn', details: updateError.message },
        { status: 500 }
      )
    }

    return NextResponse.json({
      evaluation: finalEvaluation,
      needs_followup: needsFollowup
    })

  } catch (error: any) {
    console.error('Error in evaluate route:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}