"use client"

import { useMemo } from "react"
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
  CartesianGrid,
} from "recharts"
import { ZONE_COLORS, ZONE_LABELS, type HrZoneRange } from "@/lib/workouts/cardio/hr-zones"

interface HrZonesChartProps {
  zones: HrZoneRange[]
  buckets: Array<{ zone: number; durationSeconds: number; percentageInZone: number }>
}

function formatMinutes(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  if (s === 0) return `${m} min`
  return `${m}:${s.toString().padStart(2, "0")} min`
}

export default function HrZonesChart({ zones, buckets }: HrZonesChartProps) {
  const data = useMemo(() => {
    return zones.map((z) => {
      const b = buckets.find((bk) => bk.zone === z.zone)
      return {
        zone: z.zone,
        label: ZONE_LABELS[z.zone],
        range: `${z.minBpm}-${z.maxBpm} bpm`,
        minutes: b ? Math.round((b.durationSeconds / 60) * 10) / 10 : 0,
        durationSeconds: b?.durationSeconds ?? 0,
        percentageInZone: b?.percentageInZone ?? 0,
        color: ZONE_COLORS[z.zone],
      }
    })
  }, [zones, buckets])

  const total = data.reduce((a, b) => a + b.durationSeconds, 0)
  if (total === 0) {
    return (
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Sin datos de zonas de FC para esta sesión.
      </p>
    )
  }

  return (
    <div className="w-full">
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} layout="vertical" margin={{ top: 8, right: 24, left: 8, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" horizontal={false} />
          <XAxis type="number" tick={{ fontSize: 11 }} />
          <YAxis
            type="category"
            dataKey="label"
            tick={{ fontSize: 11 }}
            width={140}
          />
          <Tooltip
            formatter={(_value, _name, item) => {
              const row = (item as { payload?: (typeof data)[number] }).payload
              if (!row) return ["", ""]
              return [
                `${formatMinutes(row.durationSeconds)} (${row.percentageInZone}%) · ${row.range}`,
                row.label,
              ]
            }}
          />
          <Bar dataKey="minutes" radius={[0, 4, 4, 0]}>
            {data.map((d, i) => (
              <Cell key={i} fill={d.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
