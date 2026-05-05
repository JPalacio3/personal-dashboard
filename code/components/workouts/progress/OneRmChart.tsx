"use client"

import { useEffect, useState, useMemo } from "react"
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts"
import ChartSkeleton from "@/components/analytics/ChartSkeleton"

interface OneRmDataPoint {
  id: string
  value: number
  formula: string
  achievedAt: string
  exerciseTypeId: string
  exerciseTypeName: string
}

interface OneRmChartProps {
  exerciseTypeId?: string
  monthsBack?: number
}

export default function OneRmChart({
  exerciseTypeId,
  monthsBack = 12,
}: OneRmChartProps) {
  const [data, setData] = useState<OneRmDataPoint[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const params = new URLSearchParams({ mode: "history" })
        if (exerciseTypeId) params.set("exerciseTypeId", exerciseTypeId)
        const res = await fetch(`/api/exercises/one-rm?${params}`)
        const json = await res.json()
        if (!res.ok) throw new Error(json.error || "Error al cargar 1RM")
        setData(json.data)
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Error desconocido")
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [exerciseTypeId])

  const chartData = useMemo(() => {
    if (data.length === 0) return []
    const cutoff = new Date()
    cutoff.setMonth(cutoff.getMonth() - monthsBack)

    const filtered = data.filter((d) => new Date(d.achievedAt) >= cutoff)

    if (exerciseTypeId) {
      return filtered.map((d) => ({
        date: new Date(d.achievedAt).toLocaleDateString("es-MX", {
          timeZone: "America/Mexico_City",
          month: "short",
          day: "numeric",
          year: "2-digit",
        }),
        value: Math.round(d.value * 10) / 10,
      }))
    }

    // Multi-exercise: group by date, one column per exercise
    const dateMap = new Map<string, Record<string, number | string>>()
    const names = new Set<string>()
    for (const d of filtered) {
      const label = new Date(d.achievedAt).toLocaleDateString("es-MX", {
        timeZone: "America/Mexico_City",
        month: "short",
        day: "numeric",
        year: "2-digit",
      })
      names.add(d.exerciseTypeName)
      const row = dateMap.get(label) ?? { date: label }
      const prev = (row[d.exerciseTypeName] as number) ?? 0
      if (d.value > prev) row[d.exerciseTypeName] = Math.round(d.value * 10) / 10
      dateMap.set(label, row)
    }
    return Array.from(dateMap.values())
  }, [data, exerciseTypeId, monthsBack])

  const exerciseNames = useMemo(() => {
    if (exerciseTypeId) return []
    return Array.from(new Set(data.map((d) => d.exerciseTypeName)))
  }, [data, exerciseTypeId])

  if (loading) return <ChartSkeleton />
  if (error)
    return (
      <div className="w-full h-64 flex items-center justify-center text-red-600 text-sm">
        {error}
      </div>
    )

  if (chartData.length === 0)
    return (
      <div className="w-full h-48 flex items-center justify-center text-gray-500 text-sm">
        Sin records de 1RM aún
      </div>
    )

  const colors = [
    "#8884d8",
    "#82ca9d",
    "#ffc658",
    "#ff7300",
    "#0088fe",
    "#00c49f",
    "#a4de6c",
    "#d0ed57",
  ]

  return (
    <div className="w-full">
      <h3 className="text-lg font-semibold mb-4">
        1RM estimado{" "}
        <span className="text-xs text-gray-500 font-normal">
          (últimos {monthsBack} meses)
        </span>
      </h3>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="date" tick={{ fontSize: 11 }} />
          <YAxis
            tick={{ fontSize: 11 }}
            width={50}
            label={{ value: "kg", angle: -90, position: "insideLeft", style: { fontSize: 11 } }}
          />
          <Tooltip />
          {exerciseTypeId ? (
            <Line
              type="monotone"
              dataKey="value"
              stroke="#10b981"
              strokeWidth={2}
              dot={{ r: 4 }}
              activeDot={{ r: 6 }}
              name="1RM (kg)"
            />
          ) : (
            <>
              <Legend />
              {exerciseNames.map((n, i) => (
                <Line
                  key={n}
                  type="monotone"
                  dataKey={n}
                  stroke={colors[i % colors.length]}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  connectNulls
                />
              ))}
            </>
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
