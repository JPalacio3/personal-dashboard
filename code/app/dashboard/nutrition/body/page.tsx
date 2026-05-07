import Link from "next/link"
import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import {
  getLatestMeasurement,
  getMeasurements,
  getBmi,
  classifyBmi,
} from "@/lib/nutrition/body"
import BodyMeasurementForm from "@/components/nutrition/body/BodyMeasurementForm"
import BodyMeasurementHistoryChart from "@/components/nutrition/body/BodyMeasurementHistoryChart"
import MeasurementsTimeline from "@/components/nutrition/body/MeasurementsTimeline"
import BodyProfileForm from "@/components/nutrition/body/BodyProfileForm"

export const dynamic = "force-dynamic"

export default async function BodyPage() {
  const user = await requireAuth()

  const [profile, latest, measurements] = await Promise.all([
    prisma.user.findUnique({
      where: { id: user.id },
      select: { heightCm: true, targetWeightKg: true },
    }),
    getLatestMeasurement(user.id),
    getMeasurements(user.id, 90),
  ])

  const bmi = getBmi(latest?.weightKg ?? null, profile?.heightCm ?? null)
  const bmiBand = classifyBmi(bmi)

  const chartData = [...measurements]
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .map((m) => ({
      date: m.date.toISOString(),
      weightKg: m.weightKg,
      bodyFatPercent: m.bodyFatPercent,
    }))

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 md:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
            Composición corporal
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Registra peso, body fat y medidas a lo largo del tiempo.
          </p>
        </div>
        <Link
          href="/dashboard/nutrition"
          className="text-sm text-emerald-700 hover:underline dark:text-emerald-400"
        >
          ← Nutrición
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat
          label="Último peso"
          value={latest?.weightKg ? `${latest.weightKg} kg` : "—"}
          hint={latest?.date ? new Date(latest.date).toLocaleDateString("es-MX") : null}
        />
        <Stat
          label="BMI"
          value={bmi !== null ? bmi.toFixed(1) : "—"}
          hint={bmiBand?.label ?? null}
          hintColor={bmiBand?.color ?? null}
        />
        <Stat
          label="Body fat"
          value={latest?.bodyFatPercent ? `${latest.bodyFatPercent}%` : "—"}
          hint={null}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <BodyMeasurementHistoryChart
            data={chartData}
            targetWeightKg={profile?.targetWeightKg ?? null}
          />
          <MeasurementsTimeline measurements={measurements} />
        </div>
        <div className="space-y-6">
          <BodyMeasurementForm
            defaults={{
              weightKg: latest?.weightKg ?? null,
              bodyFatPercent: latest?.bodyFatPercent ?? null,
              waistCm: latest?.waistCm ?? null,
              hipCm: latest?.hipCm ?? null,
              chestCm: latest?.chestCm ?? null,
              armCm: latest?.armCm ?? null,
              thighCm: latest?.thighCm ?? null,
              neckCm: latest?.neckCm ?? null,
              restingHeartRate: latest?.restingHeartRate ?? null,
            }}
          />
          <BodyProfileForm
            heightCm={profile?.heightCm ?? null}
            targetWeightKg={profile?.targetWeightKg ?? null}
          />
        </div>
      </div>
    </div>
  )
}

function Stat({
  label,
  value,
  hint,
  hintColor,
}: {
  label: string
  value: string
  hint: string | null
  hintColor?: string | null
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
      <p className="text-xs uppercase tracking-wider text-gray-500">{label}</p>
      <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-gray-900 dark:text-gray-100">
        {value}
      </p>
      {hint && (
        <p className={`mt-0.5 text-xs ${hintColor ?? "text-gray-500"}`}>{hint}</p>
      )}
    </div>
  )
}
