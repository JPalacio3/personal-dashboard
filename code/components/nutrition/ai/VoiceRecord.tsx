"use client"

import { useEffect, useRef, useState } from "react"
import { MicrophoneIcon, StopIcon, XMarkIcon } from "@heroicons/react/24/outline"
import { Button } from "@/components/ui/button"

interface VoiceRecordProps {
  onSubmit: (dataUrl: string) => void
  onCancel: () => void
  disabled?: boolean
}

const MAX_DURATION_S = 60

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result)
      else reject(new Error("Lectura de audio falló"))
    }
    reader.onerror = () => reject(new Error("Lectura de audio falló"))
    reader.readAsDataURL(blob)
  })
}

export default function VoiceRecord({ onSubmit, onCancel, disabled }: VoiceRecordProps) {
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [audioDataUrl, setAudioDataUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    return () => {
      if (tickRef.current) clearInterval(tickRef.current)
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop()
      }
      if (audioUrl) URL.revokeObjectURL(audioUrl)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const start = async () => {
    setError(null)
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Tu navegador no soporta grabación de audio.")
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mr = new MediaRecorder(stream)
      chunksRef.current = []
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || "audio/webm" })
        try {
          const dataUrl = await blobToDataUrl(blob)
          setAudioDataUrl(dataUrl)
          setAudioUrl(URL.createObjectURL(blob))
        } catch (err) {
          setError(err instanceof Error ? err.message : "Error al procesar el audio.")
        }
      }
      mr.start()
      recorderRef.current = mr
      setRecording(true)
      setSeconds(0)
      tickRef.current = setInterval(() => {
        setSeconds((s) => {
          if (s + 1 >= MAX_DURATION_S) {
            stop()
            return MAX_DURATION_S
          }
          return s + 1
        })
      }, 1000)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Permiso de micrófono rechazado.")
    }
  }

  const stop = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop()
    }
    if (tickRef.current) {
      clearInterval(tickRef.current)
      tickRef.current = null
    }
    setRecording(false)
  }

  const reset = () => {
    setAudioDataUrl(null)
    if (audioUrl) URL.revokeObjectURL(audioUrl)
    setAudioUrl(null)
    setSeconds(0)
  }

  const submit = () => {
    if (audioDataUrl) onSubmit(audioDataUrl)
  }

  return (
    <div className="space-y-3 rounded-md border border-orange-200 dark:border-orange-900/50 bg-orange-50/50 dark:bg-orange-950/20 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-gray-900 dark:text-white">Logging por voz</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Describe lo que comiste — la AI lo transcribe y extrae los alimentos. Máx. {MAX_DURATION_S}s.
          </p>
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={onCancel} className="h-7 w-7">
          <XMarkIcon className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex flex-col items-center gap-2">
        {!audioDataUrl ? (
          <>
            <Button
              type="button"
              onClick={recording ? stop : start}
              disabled={disabled}
              className={`h-20 w-20 rounded-full ${
                recording
                  ? "bg-red-600 hover:bg-red-700"
                  : "bg-orange-600 hover:bg-orange-700"
              }`}
            >
              {recording ? <StopIcon className="h-8 w-8" /> : <MicrophoneIcon className="h-8 w-8" />}
            </Button>
            <p className="text-sm font-mono tabular-nums text-gray-700 dark:text-gray-300">
              {recording ? `${seconds}s grabando...` : "Toca para grabar"}
            </p>
          </>
        ) : (
          <div className="w-full space-y-2">
            {audioUrl && <audio src={audioUrl} controls className="w-full" />}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={reset} disabled={disabled}>
                Re-grabar
              </Button>
              <Button type="button" onClick={submit} disabled={disabled} className="flex-1">
                {disabled ? "Procesando..." : "Analizar audio"}
              </Button>
            </div>
          </div>
        )}
      </div>

      {error && <p className="text-xs text-red-600 dark:text-red-400 text-center">{error}</p>}
    </div>
  )
}
