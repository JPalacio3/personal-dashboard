"use client"

import { useEffect, useRef, useState } from "react"
import {
  CameraIcon,
  MicrophoneIcon,
  PencilSquareIcon,
  SparklesIcon,
  ExclamationTriangleIcon,
} from "@heroicons/react/24/outline"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import PhotoUpload from "./PhotoUpload"
import VoiceRecord from "./VoiceRecord"
import AiSuggestionsReview from "./AiSuggestionsReview"
import type { ParsedFoodItem } from "@/lib/nutrition/ai-logger"

type Mode = "idle" | "photo" | "voice" | "text"
type Phase = "selecting" | "submitting" | "polling" | "ready" | "error"

interface AiLogResponse {
  status: "PENDING" | "PROCESSED" | "FAILED"
  foods?: ParsedFoodItem[] | null
  notes?: string | null
  errorMessage?: string | null
}

interface AiLoggingHubProps {
  onApply: (foods: ParsedFoodItem[]) => void
}

const POLL_INTERVAL_MS = 1500
const POLL_MAX_TRIES = 60 // ~90s

export default function AiLoggingHub({ onApply }: AiLoggingHubProps) {
  const [mode, setMode] = useState<Mode>("idle")
  const [phase, setPhase] = useState<Phase>("selecting")
  const [text, setText] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [foods, setFoods] = useState<ParsedFoodItem[]>([])
  const [notes, setNotes] = useState<string | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current)
    }
  }, [])

  const reset = (nextMode: Mode = "idle") => {
    stopPolling()
    setMode(nextMode)
    setPhase("selecting")
    setError(null)
    setFoods([])
    setNotes(null)
  }

  const fail = (message: string) => {
    stopPolling()
    setPhase("error")
    setError(message)
  }

  const submit = async (body: Record<string, unknown>) => {
    setPhase("submitting")
    setError(null)
    try {
      const res = await fetch("/api/nutrition/ai-log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        fail(json?.error || "Error al iniciar la solicitud.")
        return
      }
      if (json?.status === "FAILED") {
        fail(json.errorMessage || "La AI no pudo procesar la solicitud.")
        return
      }
      startPolling(json.id as string)
    } catch (err) {
      fail(err instanceof Error ? err.message : "Error de red.")
    }
  }

  const startPolling = (id: string) => {
    setPhase("polling")
    let tries = 0
    pollRef.current = setInterval(async () => {
      tries += 1
      if (tries > POLL_MAX_TRIES) {
        fail("Tiempo de espera agotado. Intenta de nuevo.")
        return
      }
      try {
        const res = await fetch(`/api/nutrition/ai-log/${id}`)
        if (!res.ok) {
          fail("Error consultando estado.")
          return
        }
        const json = (await res.json()) as AiLogResponse
        if (json.status === "PROCESSED") {
          stopPolling()
          setFoods(json.foods ?? [])
          setNotes(json.notes ?? null)
          setPhase("ready")
        } else if (json.status === "FAILED") {
          fail(json.errorMessage || "La AI rechazó la entrada.")
        }
      } catch (err) {
        fail(err instanceof Error ? err.message : "Error consultando estado.")
      }
    }, POLL_INTERVAL_MS)
  }

  const handlePhotoSubmit = (dataUrl: string) =>
    submit({ inputType: "PHOTO", inputDataUrl: dataUrl })
  const handleVoiceSubmit = (dataUrl: string) =>
    submit({ inputType: "VOICE", inputDataUrl: dataUrl })
  const handleTextSubmit = () => {
    const trimmed = text.trim()
    if (!trimmed) return
    submit({ inputType: "TEXT", inputText: trimmed })
  }

  const handleAccept = (next: ParsedFoodItem[]) => {
    onApply(next)
    reset("idle")
    setText("")
  }

  const busy = phase === "submitting" || phase === "polling"

  return (
    <div className="rounded-lg border border-orange-200 dark:border-orange-900/50 bg-gradient-to-br from-orange-50 to-amber-50 dark:from-orange-950/30 dark:to-amber-950/20 p-4 space-y-3">
      <div className="flex items-center gap-2">
        <SparklesIcon className="h-5 w-5 text-orange-600 dark:text-orange-400" />
        <p className="text-sm font-semibold text-gray-900 dark:text-white">
          Logging asistido por AI
        </p>
        <span className="ml-auto text-[10px] text-gray-500 dark:text-gray-400 uppercase tracking-wide">
          Beta
        </span>
      </div>

      {/* Mode selector */}
      {mode === "idle" && (
        <div className="grid grid-cols-3 gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => reset("photo")}
            className="h-16 flex flex-col gap-1 bg-white dark:bg-gray-900"
          >
            <CameraIcon className="h-5 w-5 text-orange-600" />
            <span className="text-xs">📷 Foto</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => reset("voice")}
            className="h-16 flex flex-col gap-1 bg-white dark:bg-gray-900"
          >
            <MicrophoneIcon className="h-5 w-5 text-orange-600" />
            <span className="text-xs">🎤 Voz</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => reset("text")}
            className="h-16 flex flex-col gap-1 bg-white dark:bg-gray-900"
          >
            <PencilSquareIcon className="h-5 w-5 text-orange-600" />
            <span className="text-xs">⌨️ Texto</span>
          </Button>
        </div>
      )}

      {/* Status bar (busy or error) */}
      {phase === "submitting" && (
        <p className="text-xs text-gray-600 dark:text-gray-400 text-center animate-pulse">
          Enviando…
        </p>
      )}
      {phase === "polling" && (
        <p className="text-xs text-gray-600 dark:text-gray-400 text-center animate-pulse">
          La AI está analizando la entrada…
        </p>
      )}
      {phase === "error" && error && (
        <div className="flex items-start gap-2 rounded-md border border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-950/30 p-3 text-xs text-red-700 dark:text-red-300">
          <ExclamationTriangleIcon className="h-4 w-4 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => reset(mode === "idle" ? "idle" : mode)}
              className="mt-1 underline"
            >
              Reintentar
            </button>
          </div>
        </div>
      )}

      {/* Mode-specific UIs */}
      {phase !== "ready" && (
        <>
          {mode === "photo" && (
            <PhotoUpload
              onSubmit={handlePhotoSubmit}
              onCancel={() => reset("idle")}
              disabled={busy}
            />
          )}
          {mode === "voice" && (
            <VoiceRecord
              onSubmit={handleVoiceSubmit}
              onCancel={() => reset("idle")}
              disabled={busy}
            />
          )}
          {mode === "text" && (
            <div className="space-y-2 rounded-md border border-orange-200 dark:border-orange-900/50 bg-white dark:bg-gray-900 p-3">
              <Textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Ej: 'comí 2 huevos con tortilla y un café con leche'"
                rows={3}
                disabled={busy}
                maxLength={2000}
              />
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => reset("idle")} disabled={busy}>
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={handleTextSubmit}
                  disabled={busy || text.trim().length === 0}
                  className="flex-1"
                >
                  {busy ? "Procesando..." : "Analizar texto"}
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {phase === "ready" && (
        <AiSuggestionsReview
          initialFoods={foods}
          notes={notes}
          onAccept={handleAccept}
          onCancel={() => reset("idle")}
        />
      )}
    </div>
  )
}
