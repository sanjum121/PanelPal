"use client"

import Link from "next/link"
import { useState } from "react"

export default function DashboardPage() {
  const [sessions] = useState([
    {
      id: "1",
      mode: "fyp",
      practiceMode: "text",
      createdAt: "2026-11-28",
      score: 4.2,
    },
  ])

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Dashboard</h1>
            <p className="text-gray-600">Track your FYP practice progress</p>
          </div>
          <Link
            href="/app/(app)/session/new"
            className="px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition-colors"
          >
            Start New Session
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white p-6 rounded-lg shadow">
            <h3 className="text-sm font-medium text-gray-500">Total Sessions</h3>
            <p className="text-3xl font-bold mt-2">1</p>
          </div>
          <div className="bg-white p-6 rounded-lg shadow">
            <h3 className="text-sm font-medium text-gray-500">Average Score</h3>
            <p className="text-3xl font-bold mt-2">4.2 / 5.0</p>
          </div>
          <div className="bg-white p-6 rounded-lg shadow">
            <h3 className="text-sm font-medium text-gray-500">Last Practice</h3>
            <p className="text-3xl font-bold mt-2">Today</p>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-bold mb-4">Recent Sessions</h2>
          <div className="space-y-4">
            {sessions.map((session) => (
              <div
                key={session.id}
                className="flex justify-between items-center p-4 border rounded-lg hover:bg-gray-50"
              >
                <div>
                  <span className="inline-block px-2 py-1 text-xs font-semibold bg-blue-100 text-blue-800 rounded mr-2">
                    {session.mode.toUpperCase()}
                  </span>
                  <span className="text-sm text-gray-500">
                    Mode: {session.practiceMode}
                  </span>
                  <p className="text-xs text-gray-400 mt-1">
                    {session.createdAt}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-bold text-lg">{session.score}</span>
                  <Link
                    href={`/app/(app)/session/${session.id}/summary`}
                    className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                  >
                    View Details
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}