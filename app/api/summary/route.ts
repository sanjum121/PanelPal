import { SummarySchema } from "@/schemas/summarySchema"

const { sessionId } = await request.json();

const fetchSessionAndTurns = async (sessionId: string) => {
  const supabase = createRouteHandlerClient();
  const { data: turns, error: turnsError } = await supabase
    .from('turns')
    .select('*')
    .eq('session_id', sessionId);
  if (turnsError) throw new Error(turnsError.message);
  const turns = await response.json()
  return turns
}

const generateScores = async (turns) => {
  const supabaseServer = createServerActionClient();
  const { data: session } = await supabaseServer
    .from('sessions')
    .select('*, projects(*)')
    .eq('id', sessionId)
    .single();
  if (!session) throw new Error('Session not found');

  const projectProfile = session.projects?.profile_json;
  const summaryPrompt = generateSummaryPrompt(turns, projectProfile);
  const summaryResponse = await callLLM({
    system: 'You are an AI coach analyzing a practice session. Provide a concise, constructive summary.',
    messages: [{ role: 'user', content: summaryPrompt }],
    json: SummarySchema,
  });
  const summaryData = SummarySchema.parse(summaryResponse);
  // ...
}

const validateSummary = (summary) => {
  const validationResult = SummarySchema.safeParse(summary)
  if (!validationResult.success) {
    throw new Error("Validation failed: " + validationResult.error)
  }
}

const summary = {
  sessionId: sessionId,
  // ... (generated scores, strengths, improvements, practice plan)
}

validateSummary(summary)

const { data: updateResult, error: updateError } = await supabaseServer
    .from('sessions')
    .update({ summary_json: summaryData, completed_at: new Date().toISOString() })
    .eq('id', sessionId);
  if (updateError) throw new Error(updateError.message);
  return NextResponse.json(summaryData);