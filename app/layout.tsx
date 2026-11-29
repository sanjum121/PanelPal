import type { Metadata, Viewport } from "next"
import { SiteFooter } from "@/components/SiteFooter"
import { ToastProvider } from "@/components/ui/toast"
import "./globals.css"

export const metadata: Metadata = {
  title: "AI Examiner: FYP Defense & Viva Coach",
  description: "Practice your FYP defense before the real panel does.",
}

export const viewport: Viewport = { width: "device-width", initialScale: 1 }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">
          Skip to content
        </a>
        <ToastProvider>
          <div id="main" className="flex-1">
            {children}
          </div>
        </ToastProvider>
        <SiteFooter />
      </body>
    </html>
  )
}
