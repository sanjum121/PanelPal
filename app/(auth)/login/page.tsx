"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Suspense, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SITE_URL } from "@/lib/env"
import { getSupabase } from "@/lib/supabase/client"

function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard"
}

/** Turn raw Supabase/OAuth messages into something a student can act on. */
function friendlyAuthError(raw: string): string {
  const m = raw.toLowerCase()
  if (m.includes("provider is not enabled") || m.includes("unsupported provider"))
    return "Google sign-in isn't switched on for this app yet. Please sign in with email and password instead."
  if (m.includes("redirect") || m.includes("redirect_uri"))
    return "Google sign-in is misconfigured (redirect URL not allowed). Please sign in with email and password instead."
  if (m.includes("access_denied") || m.includes("cancel")) return "Google sign-in was cancelled."
  return raw
}

function LoginForm() {
  const router = useRouter()
  const params = useSearchParams()
  const next = safeNext(params.get("next"))
  const [mode, setMode] = useState<"signin" | "signup">("signin")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ kind: "error" | "info"; text: string } | null>(() => {
    const desc = params.get("error_description")
    if (desc) return { kind: "error", text: friendlyAuthError(desc) }
    return params.get("error") ? { kind: "error", text: "Sign-in failed. Please try again, or use email and password." } : null
  })

  const origin = typeof window !== "undefined" ? window.location.origin : SITE_URL

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    try {
      const supabase = getSupabase()
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) {
          setMessage({ kind: "error", text: error.message })
        } else {
          router.replace(next)
          router.refresh()
        }
      } else {
        if (password.length < 6) {
          setMessage({ kind: "error", text: "Use a password with at least 6 characters." })
          return
        }
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` },
        })
        if (error) setMessage({ kind: "error", text: error.message })
        else if (data.session) {
          router.replace(next)
          router.refresh()
        } else setMessage({ kind: "info", text: "Check your email for a confirmation link, then sign in." })
      }
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : "Something went wrong." })
    } finally {
      setBusy(false)
    }
  }

  const google = async () => {
    setMessage(null)
    try {
      const { error } = await getSupabase().auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` },
      })
      if (error) setMessage({ kind: "error", text: friendlyAuthError(error.message) })
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? friendlyAuthError(err.message) : "Google sign-in is unavailable." })
    }
  }

  return (
    <main className="flex min-h-[80vh] items-center justify-center px-4 py-10">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">{mode === "signin" ? "Welcome back" : "Create your account"}</CardTitle>
          <CardDescription>AI Examiner: FYP Defense &amp; Viva Coach</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button type="button" variant="outline" className="h-10 w-full" onClick={google}>
            Continue with Google
          </Button>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="h-px flex-1 bg-slate-200" /> or with email <span className="h-px flex-1 bg-slate-200" />
          </div>
          <form onSubmit={submit} className="space-y-4" noValidate={false}>
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {message && (
              <p role="alert" className={message.kind === "error" ? "text-sm text-red-700" : "text-sm text-emerald-800"}>
                {message.text}
              </p>
            )}
            <Button type="submit" className="h-10 w-full" disabled={busy}>
              {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
            </Button>
          </form>
          <p className="text-center text-sm text-slate-600">
            {mode === "signin" ? "New here?" : "Already have an account?"}{" "}
            <button type="button" className="font-medium text-blue-700 underline" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setMessage(null) }}>
              {mode === "signin" ? "Create an account" : "Sign in"}
            </button>
          </p>
          <p className="text-center text-xs text-slate-500">
            By continuing you agree to our <Link href="/privacy" className="underline">privacy notice</Link>.
          </p>
        </CardContent>
      </Card>
    </main>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  )
}
