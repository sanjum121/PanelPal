import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // pdf-parse (pdf.js) must run as a native Node module, not be bundled.
  serverExternalPackages: ["pdf-parse"],
  const nextConfig: NextConfig = {
  // pdf-parse (pdf.js) must run as a native Node module, not be bundled.
  serverExternalPackages: ["pdf-parse"],
  // Make sure Vercel ships pdf-parse and its native canvas binary with the PDF route.
  outputFileTracingIncludes: {
    "/api/ingest": ["./node_modules/pdf-parse/**/*", "./node_modules/@napi-rs/canvas*/**/*"],
  },
  async headers() {
    // ...keep your existing headers code as it is
  },
}
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Camera/mic are only ever used by our own pages (Video/Voice practice modes).
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
        ],
      },
    ]
  },
}

export default nextConfig
