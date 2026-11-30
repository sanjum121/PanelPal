import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"

/** OAuth / email-confirmation landing: exchanges the code for a session cookie, then redirects. */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const code = url.searchParams.get("code")
  const providerError = url.searchParams.get("error_description") ?? url.searchParams.get("error")
  if (providerError) {
    const back = new URL("/login", url.origin)
    back.searchParams.set("error_description", providerError)
    return NextResponse.redirect(back)
  }
  const nextParam = url.searchParams.get("next") ?? "/dashboard"
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/dashboard"

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(new URL(next, url.origin))
  }
  return NextResponse.redirect(new URL("/login?error=auth", url.origin))
}
