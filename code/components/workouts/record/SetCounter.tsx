"use client"

interface SetCounterProps {
  label: string
  value: number
  step: number
  min?: number
  max?: number
  onChange: (next: number) => void
  unit?: string
}

export default function SetCounter({
  label,
  value,
  step,
  min = 0,
  max = 9999,
  onChange,
  unit,
}: SetCounterProps) {
  const dec = () => onChange(Math.max(min, value - step))
  const inc = () => onChange(Math.min(max, value + step))

  return (
    <div className="flex flex-col items-center gap-2">
      <span className="text-xs font-medium uppercase tracking-wider text-gray-400">
        {label}
      </span>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={dec}
          aria-label={`Disminuir ${label}`}
          className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-3xl font-bold text-white transition active:scale-95 active:bg-white/10"
        >
          −
        </button>
        <div className="flex min-w-[112px] flex-col items-center">
          <input
            type="number"
            inputMode="decimal"
            value={value}
            min={min}
            max={max}
            step={step}
            onChange={(e) => {
              const n = parseFloat(e.target.value)
              if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)))
            }}
            className="w-full bg-transparent text-center font-mono text-5xl font-bold tabular-nums text-white outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          {unit && <span className="text-xs text-gray-400">{unit}</span>}
        </div>
        <button
          type="button"
          onClick={inc}
          aria-label={`Aumentar ${label}`}
          className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-3xl font-bold text-white transition active:scale-95 active:bg-white/10"
        >
          +
        </button>
      </div>
    </div>
  )
}
