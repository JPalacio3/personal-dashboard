import Link from "next/link"
import {
  ArrowDownIcon,
  ChartBarIcon,
  ExclamationTriangleIcon,
  WalletIcon,
} from "@heroicons/react/24/outline"
import type { SafeToSpendResult } from "@/lib/finance/safe-to-spend"

interface SafeToSpendCardProps {
  data: SafeToSpendResult
  compact?: boolean
}

const fmtMXN = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 0,
})

const fmtMXNCents = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  minimumFractionDigits: 2,
})

export default function SafeToSpendCard({ data, compact = false }: SafeToSpendCardProps) {
  const { available, breakdown } = data
  const overdrawn = breakdown.effectiveCap < 0

  // Visual state buckets
  let accent: "healthy" | "warning" | "danger" = "healthy"
  if (overdrawn) accent = "danger"
  else if (available < 100) accent = "warning"

  const accentClass = {
    healthy: "from-emerald-600 to-emerald-700",
    warning: "from-amber-500 to-amber-600",
    danger: "from-rose-600 to-rose-700",
  }[accent]

  const subtitle = overdrawn
    ? `Tus bills proyectados exceden tu liquidez en ${fmtMXN.format(Math.abs(breakdown.effectiveCap))}.`
    : `${fmtMXN.format(breakdown.effectiveCap)} para los próximos ${breakdown.daysRemainingInMonth} días.`

  return (
    <div className={`bg-gradient-to-r ${accentClass} rounded-lg shadow-lg p-4 text-white`}>
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wide opacity-80 flex items-center gap-1">
            <ChartBarIcon className="h-3.5 w-3.5" />
            Safe-to-spend hoy
          </p>
          <p className={`${compact ? "text-2xl" : "text-3xl"} font-bold mt-1`}>
            {overdrawn ? "—" : fmtMXNCents.format(available)}
          </p>
          <p className="text-xs opacity-90 mt-1">{subtitle}</p>
        </div>
        {overdrawn && <ExclamationTriangleIcon className="h-6 w-6 text-white/80 shrink-0" />}
      </div>

      {!compact && (
        <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
          <Pill
            label="Liquidez"
            value={fmtMXN.format(breakdown.liquidBalance)}
            icon={<WalletIcon className="h-3 w-3" />}
          />
          <Pill
            label="Bills hasta fin de mes"
            value={fmtMXN.format(breakdown.upcomingBillsTotal)}
            icon={<ArrowDownIcon className="h-3 w-3" />}
            negative
          />
          <Pill
            label={breakdown.hasBudget ? "Budget restante" : "Sin budget"}
            value={
              breakdown.hasBudget
                ? fmtMXN.format(breakdown.monthlyBudgetRemaining)
                : "—"
            }
            icon={<ChartBarIcon className="h-3 w-3" />}
            muted={!breakdown.hasBudget}
          />
        </div>
      )}

      {!compact && !breakdown.hasBudget && (
        <p className="text-[11px] opacity-80 mt-3">
          Tip: define{" "}
          <Link href="/dashboard/finance#budgets" className="underline">
            un budget mensual
          </Link>{" "}
          para refinar este cálculo con tu límite real de gasto.
        </p>
      )}

      {compact && (
        <p className="text-[11px] opacity-80 mt-2">
          Liquidez {fmtMXN.format(breakdown.liquidBalance)} · Bills{" "}
          {fmtMXN.format(breakdown.upcomingBillsTotal)}
          {breakdown.hasBudget
            ? ` · Budget ${fmtMXN.format(breakdown.monthlyBudgetRemaining)}`
            : ""}
        </p>
      )}
    </div>
  )
}

function Pill({
  label,
  value,
  icon,
  negative = false,
  muted = false,
}: {
  label: string
  value: string
  icon?: React.ReactNode
  negative?: boolean
  muted?: boolean
}) {
  return (
    <div className={`bg-white/10 rounded-md px-2 py-1.5 ${muted ? "opacity-70" : ""}`}>
      <p className="text-[10px] opacity-80 uppercase flex items-center gap-1">
        {icon}
        {label}
      </p>
      <p className="text-xs font-semibold mt-0.5">
        {negative && value !== "—" ? "−" : ""}
        {value}
      </p>
    </div>
  )
}
