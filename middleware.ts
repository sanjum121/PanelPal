import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

// This function can be marked `async` if using `await` inside
export function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname

  // Protecting routes under /app
  if (path.startsWith("/app")) {
    const token = request.cookies.get("auth-token")

    // If no token is present, redirect to login
    if (!token) {
      return NextResponse.redirect(new URL("/login", request.url))
    }
  }

  // Continue with the request
  return NextResponse.next()
}

// See "Matching Paths" below to learn more
export const config = {
  matcher: ["/app/:path*"]
}
