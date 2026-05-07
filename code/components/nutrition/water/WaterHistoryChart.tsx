"use client"

import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import type { DailyWaterTotal } from "@/lib/nutrition/water"

const DAY_LABELS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"]

function formatDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return DAY_LABELS[date.getUTCDay()]
}

export default function WaterHistoryChart({
  history,
  goalMl,
}: {
  history: DailyWaterTotal[]
  goalMl: number
}) {
  const data = history.map((h) => ({
    label: formatDay(h.date),
    iso: h.date,
    ml: h.totalMl,
  }))

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
        Últimos 7 días
      </h2>
      <div className="mt-3 h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" className="dark:stroke-gray-700" />
            <XAxis dataKey="label" tick={{ fontSize: 12 }} />
            <YAxis tick={{ fontSize: 12 }} unit="ml" />
            <Tooltip
              formatter={(value) => [`${value as number} ml`, "Total"]}
              labelFormatter={(label) => `Día: ${label}`}
            />
            <ReferenceLine y={goalMl} stroke="#0ea5e9" strokeDasharray="4 4" label={{ value: `meta`, position: "right", fill: "#0ea5e9", fontSize: 11 }} />
            <Bar dataKey="ml" fill="#38bdf8" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
