"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { getSupabase } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"

const links = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/project/new", label: "New project" },
  { href: "/session/new", label: "New session" },
]

export function AppNav() {
  const pathname = usePathname()
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  const signOut = async () => {
    setBusy(true)
    await getSupabase().auth.signOut()
    router.replace("/login")
    router.refresh()
  }

  return (
    <header className="border-b bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3">
        <Link href="/dashboard" className="text-base font-bold text-slate-900">
          🎓 AI Examiner
        </Link>
        <nav aria-label="Main" className="flex flex-wrap items-center gap-1">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={pathname === l.href ? "page" : undefined}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium",
                pathname === l.href ? "bg-blue-50 text-blue-800" : "text-slate-700 hover:bg-slate-100"
              )}
            >
              {l.label}
            </Link>
          ))}
          <Link href="/privacy" className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100">
            Privacy
          </Link>
          <Button variant="outline" size="sm" onClick={signOut} disabled={busy}>
            Sign out
          </Button>
        </nav>
      </div>
    </header>
  )
}
