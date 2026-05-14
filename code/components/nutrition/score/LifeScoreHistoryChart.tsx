"use client"

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import type { WeeklyLifeScore } from "@/lib/nutrition/life-score"

function formatWeekLabel(iso: string): string {
  // Compact: dd MMM (e.g. "12 mar")
  const d = new Date(iso)
  const months = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]}`
}

export default function LifeScoreHistoryChart({ history }: { history: WeeklyLifeScore[] }) {
  const data = history.map((w) => ({
    label: formatWeekLabel(typeof w.weekStart === "string" ? w.weekStart : new Date(w.weekStart).toISOString()),
    score: w.score,
  }))

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
        Últimas {history.length} semanas
      </h2>
      <div className="mt-3 h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" className="dark:stroke-gray-700" />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
            <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
            <Tooltip
              formatter={(value) => [`${value} / 100`, "Score"]}
              labelFormatter={(label) => `Semana del ${label}`}
            />
            <ReferenceLine
              y={75}
              stroke="#10b981"
              strokeDasharray="4 4"
              label={{ value: "buena", position: "right", fill: "#10b981", fontSize: 10 }}
            />
            <ReferenceLine
              y={50}
              stroke="#f59e0b"
              strokeDasharray="4 4"
              label={{ value: "media", position: "right", fill: "#f59e0b", fontSize: 10 }}
            />
            <Line
              type="monotone"
              dataKey="score"
              stroke="#ea580c"
              strokeWidth={2.5}
              dot={{ r: 3, fill: "#ea580c" }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
