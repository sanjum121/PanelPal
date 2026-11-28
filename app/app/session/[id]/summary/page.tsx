import { SummarySchema } from "@/schemas/summarySchema"

const sessionId = "12345"

const fetchSessionData = async () => {
  const response = await fetch("https://api.example.com/session/12345")
  const session = await response.json()
  return session
}

const SummaryPage = ({ params }: { params: { id: string } }) => {\n  const [summary, setSummary] = useState<any>();\n  const [chatMessages, setChatMessages] = useState<{ question: string; answer: string }[]>([]);\n  const [userMessage, setUserMessage] = useState('');\n  const sessionId = params.id;\n\n  // Fetch summary on load\n  useEffect(() => {\n    const fetchSummary = async () => {\n      const response = await fetch(`/api/summary?sessionId=${sessionId}`);\n      const data = await response.json();\n      setSummary(data);\n    };\n    fetchSummary();\n  }, [sessionId]);\n\n  const handleChatSubmit = async (e: React.FormEvent) => {\n    e.preventDefault();\n    if (!userMessage.trim()) return;\n    \n    const response = await fetch(`/api/chat`, {\n      method: 'POST',\n      headers: { 'Content-Type': 'application/json' },\n      body: JSON.stringify({ sessionId, message: userMessage }),\n    });\n    const { reply } = await response.json();\n    \n    setChatMessages(prev => [...prev, { question: userMessage, answer: reply }]);\n    setUserMessage('');\n  };\n\n  if (!summary) return <div>Loading...</div>;\n\n  return (\n    <div>\n      <h1>Session Summary</h1>\n      <div>\n        <h2>Overall Scores</h2>\n        <p>Clarity: {summary.clarity}</p>\n        <p>Structure: {summary.structure}</p>\n        <p>Relevance: {summary.relevance}</p>\n      </div>\n      <div>\n        <h2>Top Strengths</h2>\n        <ul>\n          {summary.strengths.map((s: string, i: number) => <li key={i}>{s}</li>)}\n        </ul>\n      </div>\n      <div>\n        <h2>Areas to Improve</h2>\n        <ul>\n          {summary.improvements.map((i: string, idx: number) => <li key={idx}>{i}</li>)}\n        </ul>\n      </div>\n      <div>\n        <h2>Practice Plan</h2>\n        <ol>\n          {summary.practicePlan.map((p: string, index: number) => <li key={index}>{p}</li>)}\n        </ol>\n      </div>\n      <div>\n        <h2>Post-Session Chat</h2>\n        <div>\n          {chatMessages.map((msg, i) => (\n            <div key={i}>\n              <p><strong>You:</strong> {msg.question}</p>\n              <p><strong>AI:</strong> {msg.answer}</p>\n            </div>\n          ))}\n        </div>\n        <form onSubmit={handleChatSubmit}>\n          <input\n            type="text"\n            value={userMessage}\n            onChange={(e) => setUserMessage(e.target.value)}\n            placeholder="Ask a question..."\n          />\n          <button type="submit">Send</button>\n        </form>\n      </div>\n      <p>Practice feedback only, not a grade prediction.</p>\n    </div>\n  );\n}
  const summary = session.summary
  // ... (display logic for overall scores, strengths, improvements, practice plan)
  // ... (display logic for per-question feedback cards)
  // ... (display logic for post-feedback chat interface)
  // ... (display logic for 'Retry this question' button)
}

const App = () => {
  const [session, setSession] = useState(null)

  useEffect(() => {
    fetchSessionData().then(setSession)
  }, [])

  if (!session) {
    return <div>Loading...</div>
  }

  displaySummary(session)
}

// ... (additional components and styling)