"use client"

import { useState, useEffect, useMemo, use } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "@/lib/supabase-browser"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"

interface Message {
  role: 'assistant' | 'user'
  content: string
  id: string
}

export default function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const [session, setSession] = useState<any>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [currentAnswer, setCurrentAnswer] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadSession() {
      const { data: sessionData } = await supabase
        .from('sessions')
        .select('*, projects(title)')
        .eq('id', id)
        .single()

      if (sessionData) {
        setSession(sessionData)

        // Load existing turns/messages
        const { data: turns } = await supabase
          .from('turns')
          .select('*')
          .eq('session_id', id)
          .order('created_at', { ascending: true })

        if (turns && turns.length > 0) {
          const formattedMessages: Message[] = []
          turns.forEach(t => {
            formattedMessages.push({ role: 'assistant', content: t.question, id: t.id })
            if (t.answer) {
              formattedMessages.push({ role: 'user', content: t.answer, id: `${t.id}-ans` })
            }
          })
          setMessages(formattedMessages)
        } else {
          // Trigger first question if no turns exist
          await triggerNextQuestion()
        }
      }
      setLoading(false)
    }

    loadSession()
  }, [id])

  async function triggerNextQuestion() {
    // This would typically call an API that generates the next question
    // For now, let's simulate the API call to /api/evaluate or similar
    const response = await fetch('/api/generate-question', {
      method: 'POST',
      body: JSON.stringify({ sessionId: id })
    })

    if (response.ok) {
      const newQuestion = await response.json()
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: newQuestion.question,
        id: newQuestion.turnId
      }])
    }
  }

  const handleSubmitAnswer = async () => {
    if (!currentAnswer.trim() || isSubmitting) return

    setIsSubmitting(true)
    const lastTurnId = messages[messages.length - 1]?.id

    try {
      const response = await fetch('/api/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          turnId: lastTurnId,
          answer: currentAnswer,
          metrics: {
            word_count: currentAnswer.split(/\s+/).length,
            duration_s: 0 // Would calculate based on start time
          }
        })
      })

      if (response.ok) {
        setMessages(prev => [...prev, {
          role: 'user',
          content: currentAnswer,
          id: Date.now().toString()
        }])
        setCurrentAnswer("")
        await triggerNextQuestion()
      }
    } catch (error) {
      console.error(error)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleEndSession = async () => {
    const { error } = await supabase
      .from('sessions')
      .update({ status: 'completed' })
      .eq('id', id)

    if (!error) {
      router.push(`/session/${id}/summary`)
    }
  }

  if (loading) return <div className="flex items-center justify-center min-h-screen">Loading Session...</div>

  return (
    <div className="flex flex-col h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b px-6 py-4 flex justify-between items-center shrink-0">
        <div className="flex items-center gap-3">
          <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200 uppercase">
            {session?.difficulty} Mode
          </Badge>
          <h1 className="font-semibold text-slate-800">
            {session?.projects?.title}
          </h1>
        </div>
        <Button variant="destructive" size="sm" onClick={handleEndSession}>
          End Session
        </Button>
      </header>

      {/* Chat Area */}
      <div className="flex-1 overflow-hidden flex flex-col max-w-4xl mx-auto w-full p-4 gap-4">
        <ScrollArea className="flex-1 pr-4">
          <div className="space-y-6 py-4">
            {messages.map((m, i) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'assistant' ? 'justify-start' : 'justify-end'}`}
              >
                <div
                  className={`max-w-[85%] p-4 rounded-2xl shadow-sm ${
                    m.role === 'assistant'
                      ? 'bg-white border border-slate-200 text-slate-800 rounded-tl-none'
                      : 'bg-blue-600 text-white rounded-tr-none'
                  }`}
                >
                  {m.role === 'assistant' && (
                    <div className="text-xs font-bold text-blue-600 uppercase mb-1 tracking-wider">
                      Examiner ({session?.persona})
                    </div>
                  )}
                  <p className="leading-relaxed whitespace-pre-wrap">{m.content}</p>
                </div>
              </div>
            ))}
            {isSubmitting && (
              <div className="flex justify-start">
                <div className="bg-white border border-slate-200 p-4 rounded-2xl animate-pulse">
                  Evaluating answer...
                </div>
              </div>
            )}
          </div>
        </ScrollArea>

        {/* Input Area */}
        <div className="shrink-0 pt-2">
          <Card className="border-slate-200 shadow-md">
            <CardContent className="p-3">
              <Textarea
                placeholder="Type your answer here..."
                className="min-h-[100px] border-none focus-visible:ring-0 resize-none p-2 text-base"
                value={currentAnswer}
                onChange={(e) => setCurrentAnswer(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && e.ctrlKey) {
                    handleSubmitAnswer()
                  }
                }}
              />
            </CardContent>
            <CardFooter className="px-3 pb-3 pt-0 flex justify-between items-center">
              <p className="text-xs text-slate-400">
                Press <kbd className="font-sans border px-1 rounded bg-slate-50">Ctrl + Enter</kbd> to submit
              </p>
              <Button
                onClick={handleSubmitAnswer}
                disabled={!currentAnswer.trim() || isSubmitting}
                className="px-6"
              >
                Submit Answer
              </Button>
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  )
}
