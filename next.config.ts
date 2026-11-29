import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // pdf-parse (pdf.js) must run as a native Node module, not be bundled.
  serverExternalPackages: ["pdf-parse"],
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
