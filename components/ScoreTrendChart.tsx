"use client"

import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

export interface TrendSeries {
  key: string
  name: string
  color: string
}

interface Props {
  data: Record<string, string | number | null>[]
  series: TrendSeries[]
  xKey?: string
  domain?: [number, number]
  height?: number
  ariaLabel: string
}

/** Small reusable Recharts line chart (rubric scores, confidence, eye-contact trend). */
export function ScoreTrendChart({ data, series, xKey = "label", domain = [0, 5], height = 280, ariaLabel }: Props) {
  return (
    <div style={{ height }} className="w-full" role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -12 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey={xKey} tick={{ fontSize: 12 }} />
          <YAxis domain={domain} tick={{ fontSize: 12 }} allowDecimals={false} />
          <Tooltip />
          <Legend />
          {series.map((s) => (
            <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} dot={{ r: 3 }} connectNulls />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
