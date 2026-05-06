"use client"

import { useEffect, useRef, useState } from "react"

interface RestTimerProps {
  durationSeconds: number
  audioEnabled: boolean
  onComplete: () => void
  onSkip: () => void
}

function pad(n: number): string {
  return n.toString().padStart(2, "0")
}

/**
 * Plays a short beep when the timer hits zero. Uses the Web Audio API so we
 * don't ship an audio asset; the browser may prompt for autoplay permission
 * the first time, which the user can grant by interacting with the page.
 */
function playBeep() {
  if (typeof window === "undefined") return
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new Ctor()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.frequency.value = 880
    osc.type = "sine"
    gain.gain.value = 0.2
    osc.connect(gain).connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.2)
    setTimeout(() => ctx.close(), 400)
  } catch {
    // Audio context blocked — silently ignore.
  }
}

export default function RestTimer({
  durationSeconds,
  audioEnabled,
  onComplete,
  onSkip,
}: RestTimerProps) {
  // Component is keyed on rest epoch in the parent — when a new rest starts,
  // the parent unmounts/remounts this so initial state is always correct.
  const [remaining, setRemaining] = useState(durationSeconds)
  const completedRef = useRef(false)
  const onCompleteRef = useRef(onComplete)

  useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  useEffect(() => {
    const start = Date.now()
    const id = setInterval(() => {
      const elapsed = Math.floor((Date.now() - start) / 1000)
      const next = Math.max(0, durationSeconds - elapsed)
      setRemaining(next)
      if (next <= 0 && !completedRef.current) {
        completedRef.current = true
        if (audioEnabled) playBeep()
        clearInterval(id)
        onCompleteRef.current()
      }
    }, 250)

    return () => clearInterval(id)
  }, [durationSeconds, audioEnabled])

  const minutes = Math.floor(remaining / 60)
  const seconds = remaining % 60
  const pct = (remaining / durationSeconds) * 100

  return (
    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-center">
      <p className="text-xs uppercase tracking-wider text-amber-300">Descanso</p>
      <p className="mt-1 font-mono text-4xl font-bold tabular-nums text-amber-200">
        {pad(minutes)}:{pad(seconds)}
      </p>
      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-amber-900/40">
        <div
          className="h-full rounded-full bg-amber-400 transition-[width] duration-200 ease-linear"
          style={{ width: `${pct}%` }}
        />
      </div>
      <button
        onClick={onSkip}
        className="mt-3 text-xs font-medium text-amber-300 underline-offset-2 hover:underline"
      >
        Saltar descanso
      </button>
    </div>
  )
}
