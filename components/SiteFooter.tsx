import Link from "next/link"

export function SiteFooter() {
  return (
    <footer className="mt-12 border-t bg-white py-6 text-center text-xs text-slate-600">
      <p>
        <b>Practice feedback only. Not a grade prediction.</b> Your video never leaves your device.{" "}
        <Link href="/privacy" className="underline">
          Privacy
        </Link>
      </p>
    </footer>
  )
}
