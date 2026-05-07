"use client"

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

interface ChartPoint {
  date: string
  weightKg: number | null
  bodyFatPercent: number | null
}

function formatDateShort(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleDateString("es-MX", { day: "2-digit", month: "short" })
}

export default function BodyMeasurementHistoryChart({
  data,
  targetWeightKg,
}: {
  data: ChartPoint[]
  targetWeightKg: number | null
}) {
  if (data.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500 dark:border-gray-700">
        Aún no hay mediciones. Registra al menos una para ver la tendencia.
      </div>
    )
  }

  const formatted = data.map((d) => ({
    label: formatDateShort(d.date),
    weight: d.weightKg,
    bodyFat: d.bodyFatPercent,
  }))

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
      <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
        Tendencia (peso + body fat)
      </h2>
      <div className="mt-3 h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={formatted} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" className="dark:stroke-gray-700" />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
            <YAxis yAxisId="weight" tick={{ fontSize: 11 }} unit="kg" />
            <YAxis yAxisId="bf" orientation="right" tick={{ fontSize: 11 }} unit="%" />
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {targetWeightKg && (
              <ReferenceLine
                yAxisId="weight"
                y={targetWeightKg}
                stroke="#10b981"
                strokeDasharray="4 4"
                label={{ value: "meta", position: "right", fill: "#10b981", fontSize: 11 }}
              />
            )}
            <Line
              yAxisId="weight"
              type="monotone"
              dataKey="weight"
              name="Peso (kg)"
              stroke="#3b82f6"
              strokeWidth={2}
              dot={{ r: 3 }}
              connectNulls
            />
            <Line
              yAxisId="bf"
              type="monotone"
              dataKey="bodyFat"
              name="Body fat (%)"
              stroke="#f97316"
              strokeWidth={2}
              dot={{ r: 3 }}
              connectNulls
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
