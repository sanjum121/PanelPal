"use client"

import Link from "next/link"

export default function Home() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-blue-50 to-white">
      <div className="text-center max-w-4xl mx-auto px-6">
        <h1 className="text-5xl font-bold mb-6">FYP Defense & Viva Coach</h1>
        <p className="text-xl mb-8 text-gray-600">
          Practice your FYP defense before the real panel does.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link
            href="/app/(app)/dashboard"
            className="px-8 py-4 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-colors"
          >
            Start Practice
          </Link>
          <Link
            href="/app/(auth)/login"
            className="px-8 py-4 border border-gray-300 rounded-lg font-semibold hover:bg-gray-50 transition-colors"
          >
            Sign In
          </Link>
        </div>
      </div>
    </div>
  )
}