import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { supabase } from '@/lib/supabase-browser'
import { useEffect, useState } from 'react'
import Link from 'next/link'

interface Session {
  id: string
  practiceMode: 'text' | 'voice' | 'video'
  createdAt: string
  clarity: number
  structure: number
  relevance: number
  confidenceBefore: number
  confidenceAfter: number
}

const DashboardPage = () => {
  const [sessions, setSessions] = useState<Session[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fetchSessions = async () => {
      const { data, error } = await supabase
        .from('sessions')
        .select('*')
        .order('created_at', { ascending: false })

      if (error) {
        setError(error.message)
      } else {
        setSessions(data as Session[])
      }
      setLoading(false)
    }

    fetchSessions()
  }, [])

  if (loading) return <div className="p-8">Loading...</div>
  if (error) return <div className="p-8 text-red-500">Error: {error}</div>

  const chartData = sessions.map(session => ({
    date: session.createdAt,
    clarity: session.clarity,
    structure: session.structure,
    relevance: session.relevance,
  }))

  const avgScores = {
    clarity: sessions.reduce((sum, s) => sum + s.clarity, 0) / sessions.length,
    structure: sessions.reduce((sum, s) => sum + s.structure, 0) / sessions.length,
    relevance: sessions.reduce((sum, s) => sum + s.relevance, 0) / sessions.length,
  }

  const confidenceChange = sessions.reduce(
    (change, s) => change + (s.confidenceAfter - s.confidenceBefore),
    0
  )

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <Button asChild>
          <Link href="/session/new">Start New Session</Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <Card>
          <CardHeader>
            <CardTitle>Average Scores</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div>Clarity: {avgScores.clarity.toFixed(2)}</div>
              <div>Structure: {avgScores.structure.toFixed(2)}</div>
              <div>Relevance: {avgScores.relevance.toFixed(2)}</div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Confidence Change</CardTitle>
          </CardHeader>
          <CardContent>
            {confidenceChange > 0 ? '+' : ''}
            {confidenceChange.toFixed(2)}
          </CardContent>
        </Card>
      </div>

      <div className="w-full h-96 mb-8">
        <ResponsiveContainer>
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" />
            <YAxis />
            <Tooltip />
            <Legend />
            <Line type="monotone" dataKey="clarity" stroke="#8884d8" />
            <Line type="monotone" dataKey="structure" stroke="#82ca9d" />
            <Line type="monotone" dataKey="relevance" stroke="#ffc658" />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div>
        <h2 className="text-2xl font-bold mb-4">Past Sessions</h2>
        <div className="space-y-4">
          {sessions.map(session => (
            <Card key={session.id}>
              <CardContent className="p-4">
                <div className="flex justify-between items-center">
                  <div>
                    <Badge variant="outline">{session.practiceMode}</Badge>
                    <span className="ml-2 text-sm text-gray-500">
                      {new Date(session.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="destructive"
                      onClick={() => handleDeleteSession(session.id)}>
                      Delete
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  )
}

export default DashboardPage

const handleDeleteSession = async (sessionId: string) => {
  await supabase.from('sessions').delete().eq('id', sessionId)
  setSessions(current => current.filter(s => s.id !== sessionId))
}
import { supabase } from '@/lib/supabase-browser'
import { useEffect, useState } from 'react'
import Link from 'next/link'

interface Session {
  id: string
  practiceMode: 'text' | 'voice' | 'video'
  createdAt: string
  clarity: number
  structure: number
  relevance: number
  confidenceBefore: number
  confidenceAfter: number
}

const DashboardPage = () => {
  const [sessions, setSessions] = useState<Session[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fetchSessions = async () => {
      const { data, error } = await supabase
        .from('sessions')
        .select('*')
        .order('created_at', { ascending: false })

      if (error) {
        setError(error.message)
      } else {
        setSessions(data as Session[])
      }
      setLoading(false)
    }

    fetchSessions()
  }, [])

  if (loading) return <div className="p-8">Loading...</div>
  if (error) return <div className="p-8 text-red-500">Error: {error}</div>

  const chartData = sessions.map(session => ({
    date: session.createdAt,
    clarity: session.clarity,
    structure: session.structure,
    relevance: session.relevance,
  }))

  const avgScores = {
    clarity: sessions.reduce((sum, s) => sum + s.clarity, 0) / sessions.length,
    structure: sessions.reduce((sum, s) => sum + s.structure, 0) / sessions.length,
    relevance: sessions.reduce((sum, s) => sum + s.relevance, 0) / sessions.length,
  }

  const confidenceChange = sessions.reduce(
    (change, s) => change + (s.confidenceAfter - s.confidenceBefore),
    0
  )

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <Button asChild>
          <Link href="/session/new">Start New Session</Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <Card>
          <CardHeader>
            <CardTitle>Average Scores</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div>Clarity: {avgScores.clarity.toFixed(2)}</div>
              <div>Structure: {avgScores.structure.toFixed(2)}</div>
              <div>Relevance: {avgScores.relevance.toFixed(2)}</div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Confidence Change</CardTitle>
          </CardHeader>
          <CardContent>
            {confidenceChange > 0 ? '+' : ''}
            {confidenceChange.toFixed(2)}
          </CardContent>
        </Card>
      </div>

      <div className="w-full h-96 mb-8">
        <ResponsiveContainer>
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" />
            <YAxis />
            <Tooltip />
            <Legend />
            <Line type="monotone" dataKey="clarity" stroke="#8884d8" />
            <Line type="monotone" dataKey="structure" stroke="#82ca9d" />
            <Line type="monotone" dataKey="relevance" stroke="#ffc658" />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div>
        <h2 className="text-2xl font-bold mb-4">Past Sessions</h2>
        <div className="space-y-4">
          {sessions.map(session => (
            <Card key={session.id}>
              <CardContent className="p-4">
                <div className="flex justify-between items-center">
                  <div>
                    <Badge variant="outline">{session.practiceMode}</Badge>
                    <span className="ml-2 text-sm text-gray-500">
                      {new Date(session.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="destructive"
                      onClick={() => handleDeleteSession(session.id)}>
                      Delete
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  )
}

export default DashboardPage

const handleDeleteSession = async (sessionId: string) => {
  await supabase.from('sessions').delete().eq('id', sessionId)
  setSessions(current => current.filter(s => s.id !== sessionId))
}