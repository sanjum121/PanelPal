"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "@/lib/supabase-browser"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"

export default function NewSessionPage() {
  const router = useRouter()
  const [projects, setProjects] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const [projectId, setProjectId] = useState<string>("")
  const [difficulty, setDifficulty] = useState<string>("standard")
  const [persona, setPersona] = useState<string>("balanced")
  const [language, setLanguage] = useState<string>("en")
  const [practiceMode, setPracticeMode] = useState<string>("text")

  useEffect(() => {
    async function fetchProjects() {
      const { data, error } = await supabase
        .from('projects')
        .select('id, title')

      if (data) setProjects(data)
      setLoading(false)
    }
    fetchProjects()
  }, [])

  const handleStartSession = async () => {
    if (!projectId) return

    setLoading(true)
    const { data, error } = await supabase
      .from('sessions')
      .insert({
        project_id: projectId,
        difficulty,
        persona,
        language,
        practice_mode: practiceMode,
        status: 'active'
      })
      .select()
      .single()

    if (data) {
      router.push(`/session/${data.id}`)
    } else {
      setLoading(false)
      console.error(error)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 py-12 px-4">
      <div className="max-w-2xl mx-auto">
        <Card className="shadow-lg border-slate-200">
          <CardHeader className="space-y-1">
            <CardTitle className="text-2xl font-bold text-center">Start New Practice Session</CardTitle>
            <CardDescription className="text-center">
              Configure your examiner and practice mode
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="project">Select Project</Label>
              <Select onValueChange={setProjectId} value={projectId}>
                <SelectTrigger id="project">
                  <SelectValue placeholder={loading ? "Loading projects..." : "Choose a project"} />
                </SelectTrigger>
                <SelectContent>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="difficulty">Difficulty</Label>
                <Select onValueChange={setDifficulty} defaultValue="standard">
                  <SelectTrigger id="difficulty">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="friendly">Friendly</SelectItem>
                    <SelectItem value="standard">Standard</SelectItem>
                    <SelectItem value="strict">Strict</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="persona">Examiner Persona</Label>
                <Select onValueChange={setPersona} defaultValue="balanced">
                  <SelectTrigger id="persona">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="balanced">Balanced</SelectItem>
                    <SelectItem value="technical">Technical Focus</SelectItem>
                    <SelectItem value="skeptical">The Skeptic</SelectItem>
                    <SelectItem value="supportive">The Mentor</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Language</Label>
              <RadioGroup defaultValue="en" onValueChange={setLanguage} className="flex gap-4">
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="en" id="en" />
                  <Label htmlFor="en">English Only</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="ur-en" id="ur-en" />
                  <Label htmlFor="ur-en">Hinglish / Roman Urdu</Label>
                </div>
              </RadioGroup>
            </div>

            <div className="space-y-3">
              <Label>Practice Mode</Label>
              <div className="grid grid-cols-3 gap-4">
                <Button
                  type="button"
                  variant={practiceMode === 'text' ? 'default' : 'outline'}
                  onClick={() => setPracticeMode('text')}
                  className="flex flex-col h-20 gap-2"
                >
                  <span className="text-xl">⌨️</span>
                  <span>Text</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled
                  className="flex flex-col h-20 gap-2 opacity-50 cursor-not-allowed"
                >
                  <span className="text-xl">🎙️</span>
                  <span>Voice (Soon)</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled
                  className="flex flex-col h-20 gap-2 opacity-50 cursor-not-allowed"
                >
                  <span className="text-xl">📹</span>
                  <span>Video (Soon)</span>
                </Button>
              </div>
            </div>
          </CardContent>
          <CardFooter>
            <Button
              className="w-full text-lg h-12"
              onClick={handleStartSession}
              disabled={!projectId || loading}
            >
              {loading ? "Initializing..." : "Begin Examination"}
            </Button>
          </CardFooter>
        </Card>
      </div>
    </div>
  )
}
