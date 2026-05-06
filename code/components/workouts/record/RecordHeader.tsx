"use client"

import LiveTimer from "./LiveTimer"

interface RecordHeaderProps {
  workoutName: string
  startedAt: number
  audioEnabled: boolean
  onToggleAudio: () => void
  onFinish: () => void
  onCancel: () => void
  finishing?: boolean
}

export default function RecordHeader({
  workoutName,
  startedAt,
  audioEnabled,
  onToggleAudio,
  onFinish,
  onCancel,
  finishing,
}: RecordHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
      <div className="flex items-baseline gap-3 min-w-0">
        <LiveTimer startedAt={startedAt} />
        <p className="truncate text-sm text-gray-400">{workoutName}</p>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleAudio}
          aria-pressed={audioEnabled}
          className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
            audioEnabled
              ? "bg-amber-500/20 text-amber-200 hover:bg-amber-500/30"
              : "bg-white/5 text-gray-400 hover:bg-white/10"
          }`}
        >
          {audioEnabled ? "🔊 Beep on" : "🔇 Beep off"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full px-3 py-1.5 text-xs font-medium text-gray-400 hover:bg-white/5 hover:text-white"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={onFinish}
          disabled={finishing}
          className="rounded-full bg-emerald-500 px-4 py-1.5 text-sm font-bold text-white shadow-lg shadow-emerald-900/40 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {finishing ? "Guardando..." : "Finalizar"}
        </button>
      </div>
    </header>
  )
}
