"use client"

import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/components/ui/toast"
import { api } from "@/lib/client-api"
import type { ProjectProfile } from "@/lib/schemas"
import { getSupabase } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"

interface FormState {
  title: string
  problem: string
  objectives: string // one per line
  method: string
  tools: string // comma separated
  results: string
  limitations: string
  future_work: string
}

const EMPTY: FormState = { title: "", problem: "", objectives: "", method: "", tools: "", results: "", limitations: "", future_work: "" }

const toForm = (p: ProjectProfile): FormState => ({
  title: p.title,
  problem: p.problem,
  objectives: p.objectives.join("\n"),
  method: p.method,
  tools: p.tools.join(", "),
  results: p.results,
  limitations: p.limitations,
  future_work: p.future_work,
})

const toProfile = (f: FormState): ProjectProfile => ({
  title: f.title.trim(),
  problem: f.problem.trim(),
  objectives: f.objectives.split("\n").map((s) => s.trim()).filter(Boolean),
  method: f.method.trim(),
  tools: f.tools.split(",").map((s) => s.trim()).filter(Boolean),
  results: f.results.trim(),
  limitations: f.limitations.trim(),
  future_work: f.future_work.trim(),
})

function ProjectEditor() {
  const router = useRouter()
  const params = useSearchParams()
  const toast = useToast()
  const editId = params.get("edit")

  const [step, setStep] = useState<"input" | "review">(editId ? "review" : "input")
  const [loading, setLoading] = useState(!!editId)
  const [source, setSource] = useState<"paste" | "pdf">("paste")
  const [text, setText] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!editId) return
    let cancelled = false
    ;(async () => {
      const { data, error: err } = await getSupabase().from("projects").select("profile_json").eq("id", editId).maybeSingle()
      if (cancelled) return
      if (err || !data) {
        toast.error("Couldn't load that project.")
        setStep("input")
      } else {
        setForm(toForm(data.profile_json as ProjectProfile))
      }
      setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [editId, toast])

  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const analyze = async () => {
    setError(null)
    const body = new FormData()
    if (source === "pdf") {
      if (!file) return setError("Choose a PDF file first.")
      body.append("file", file)
    } else {
      if (text.trim().length < 80) return setError("Paste a bit more detail (at least a few sentences).")
      body.append("text", text)
    }
    setAnalyzing(true)
    try {
      const profile = await api<ProjectProfile>("/api/ingest", { method: "POST", form: body })
      setForm(toForm(profile))
      setStep("review")
      toast.info("Profile drafted. Please check and edit it before saving.")
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not analyse your project.")
    } finally {
      setAnalyzing(false)
    }
  }

  const save = async () => {
    if (!form.title.trim()) return setError("Give your project a title.")
    setError(null)
    setSaving(true)
    try {
      const { id } = await api<{ id: string }>("/api/project", { method: "POST", json: { id: editId ?? undefined, profile: toProfile(form) } })
      toast.success("Project saved.")
      router.push(`/session/new?project=${id}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the project.")
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-64 w-full" />
      </div>
    )
  }

  if (step === "input") {
    return (
      <div className="mx-auto max-w-3xl">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">Tell the examiner about your project</CardTitle>
            <CardDescription>
              Upload your FYP report or paste a summary. We extract a short profile for you to review. <b>Your PDF and its text are not stored.</b>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div role="tablist" aria-label="Input method" className="inline-flex rounded-lg bg-slate-100 p-1">
              {(["paste", "pdf"] as const).map((s) => (
                <button
                  key={s}
                  role="tab"
                  type="button"
                  aria-selected={source === s}
                  onClick={() => setSource(s)}
                  className={cn("rounded-md px-4 py-1.5 text-sm font-medium", source === s ? "bg-white shadow-sm" : "text-slate-600")}
                >
                  {s === "paste" ? "Paste summary" : "Upload PDF"}
                </button>
              ))}
            </div>

            {source === "paste" ? (
              <div className="space-y-2">
                <Label htmlFor="summary">Project summary or abstract</Label>
                <Textarea
                  id="summary"
                  className="min-h-[220px]"
                  value={text}
                  maxLength={14000}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="What problem does it solve? What method and tools did you use? What were the results and limitations?"
                />
              </div>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="pdf">FYP report (PDF, up to 8 MB)</Label>
                <Input id="pdf" ref={fileRef} type="file" accept="application/pdf,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                <p className="text-xs text-slate-500">Scanned (image-only) PDFs can&apos;t be read. Paste a summary instead.</p>
              </div>
            )}

            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              <Button onClick={analyze} disabled={analyzing} className="h-11 px-6">
                {analyzing ? "Reading your project… (up to 20s)" : "Analyse my project"}
              </Button>
              <Button variant="ghost" onClick={() => setStep("review")} disabled={analyzing}>
                Fill in manually
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">{editId ? "Edit project profile" : "Review your project profile"}</CardTitle>
          <CardDescription>
            The examiner builds every question from this. Fix anything that looks wrong, and fill gaps. Nothing is invented: empty fields stay empty.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Field id="title" label="Project title *">
            <Input id="title" value={form.title} onChange={set("title")} maxLength={200} />
          </Field>
          <Field id="problem" label="Problem you are solving">
            <Textarea id="problem" value={form.problem} onChange={set("problem")} maxLength={2000} />
          </Field>
          <Field id="objectives" label="Objectives (one per line)">
            <Textarea id="objectives" value={form.objectives} onChange={set("objectives")} />
          </Field>
          <Field id="method" label="Method / approach">
            <Textarea id="method" value={form.method} onChange={set("method")} maxLength={2500} />
          </Field>
          <Field id="tools" label="Tools & technologies (comma separated)">
            <Input id="tools" value={form.tools} onChange={set("tools")} />
          </Field>
          <Field id="results" label="Results / findings">
            <Textarea id="results" value={form.results} onChange={set("results")} maxLength={2500} />
          </Field>
          <Field id="limitations" label="Limitations">
            <Textarea id="limitations" value={form.limitations} onChange={set("limitations")} maxLength={1500} />
          </Field>
          <Field id="future" label="Future work">
            <Textarea id="future" value={form.future_work} onChange={set("future_work")} maxLength={1500} />
          </Field>

          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button onClick={save} disabled={saving} className="h-11 px-6">
              {saving ? "Saving…" : "Save & choose practice mode"}
            </Button>
            {!editId && (
              <Button variant="ghost" onClick={() => setStep("input")} disabled={saving}>
                Back
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  )
}

export default function NewProjectPage() {
  return (
    <Suspense fallback={<Skeleton className="mx-auto h-64 max-w-3xl" />}>
      <ProjectEditor />
    </Suspense>
  )
}
