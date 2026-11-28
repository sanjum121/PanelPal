import { SummarySchema } from "@/schemas/summarySchema"

const { sessionId, message } = await request.json();

const fetchSessionContext = async (sessionId: string) => {
  const supabase = createRouteHandlerClient();
  const { data: session } = await supabase
    .from('sessions')
    .select('*, turns(*)')
    .eq('id', sessionId)
    .single();
  if (!session) throw new Error('Session not found');

  const transcript = session.turns.map(t => `${t.question}\n${t.answer}`).join('\n');
  const scores = session.turns.map(t => t.scores_json);
  const transcript = await response.json()
  return transcript
}

const generateScores = async (transcript) => {
  // LLM logic to generate scores, strengths, improvements, and practice plan
  // ...
}

const answerQuestion = (question, context) => {
  const chatPrompt = generateChatPrompt(session, message);
  const chatResponse = await callLLM({
    system: 'You are a helpful AI assistant providing feedback on a practice session. Answer concisely and constructively.',
    messages: [{ role: 'user', content: chatPrompt }],
  });
  return NextResponse.json({ reply: chatResponse });
  // ...
  return answer
}

const chatMessages = []

const sessionContext = {
  sessionId: sessionId,
  transcript: transcript,
  scores: // ... (generated scores)
}

// Example question handling
const question = "Why did I get 2 on structure?"
const answer = answerQuestion(question, sessionContext)
chatMessages.push({ question, answer })

// Cap at 10 messages per session
if (chatMessages.length >= 10) {
  console.log("Chat message limit reached")
}

console.log(chatMessages)