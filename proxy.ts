import type { NextRequest } from "next/server"
import { updateSession } from "@/lib/supabase/proxy"

// Next.js 16: "middleware" was renamed to "proxy".
export async function proxy(request: NextRequest) {
  return updateSession(request)
}

export const config = {
  matcher: ["/dashboard/:path*", "/project/:path*", "/session/:path*", "/login"],
}
