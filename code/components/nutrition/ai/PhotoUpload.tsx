"use client"

import { useRef, useState } from "react"
import { CameraIcon, PhotoIcon, XMarkIcon } from "@heroicons/react/24/outline"
import { Button } from "@/components/ui/button"

interface PhotoUploadProps {
  onSubmit: (dataUrl: string) => void
  onCancel: () => void
  disabled?: boolean
}

const MAX_BYTES = 5 * 1024 * 1024

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result)
      else reject(new Error("Lectura de archivo falló"))
    }
    reader.onerror = () => reject(new Error("Lectura de archivo falló"))
    reader.readAsDataURL(file)
  })
}

export default function PhotoUpload({ onSubmit, onCancel, disabled }: PhotoUploadProps) {
  const cameraInput = useRef<HTMLInputElement>(null)
  const galleryInput = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleFile = async (file: File | undefined) => {
    setError(null)
    if (!file) return
    if (!file.type.startsWith("image/")) {
      setError("Selecciona un archivo de imagen.")
      return
    }
    if (file.size > MAX_BYTES) {
      setError("La imagen pesa más de 5MB. Reduce el tamaño antes de subirla.")
      return
    }
    try {
      const dataUrl = await readAsDataUrl(file)
      setPreview(dataUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al leer la imagen.")
    }
  }

  const handleSubmit = () => {
    if (preview) onSubmit(preview)
  }

  return (
    <div className="space-y-3 rounded-md border border-orange-200 dark:border-orange-900/50 bg-orange-50/50 dark:bg-orange-950/20 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-gray-900 dark:text-white">Logging por foto</p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Toma una foto del plato o sube una imagen. La AI detectará los alimentos.
          </p>
        </div>
        <Button type="button" variant="ghost" size="icon" onClick={onCancel} className="h-7 w-7">
          <XMarkIcon className="h-4 w-4" />
        </Button>
      </div>

      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      <input
        ref={galleryInput}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      {!preview ? (
        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => cameraInput.current?.click()}
            disabled={disabled}
            className="h-20 flex flex-col gap-1"
          >
            <CameraIcon className="h-5 w-5" />
            <span className="text-xs">Cámara</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => galleryInput.current?.click()}
            disabled={disabled}
            className="h-20 flex flex-col gap-1"
          >
            <PhotoIcon className="h-5 w-5" />
            <span className="text-xs">Galería</span>
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={preview}
            alt="Vista previa"
            className="w-full max-h-64 object-contain rounded-md bg-white dark:bg-gray-900"
          />
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setPreview(null)} disabled={disabled}>
              Cambiar
            </Button>
            <Button type="button" onClick={handleSubmit} disabled={disabled} className="flex-1">
              {disabled ? "Procesando..." : "Analizar foto"}
            </Button>
          </div>
        </div>
      )}

      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
    </div>
  )
}
