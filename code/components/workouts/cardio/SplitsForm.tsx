"use client"

import { useState, useEffect } from "react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { PlusIcon, TrashIcon } from "@heroicons/react/24/outline"

export interface SplitFormRow {
  splitNumber: number
  distance: number | ""
  duration: number | "" // seconds
  avgHeartRate?: number | ""
}

interface SplitsFormProps {
  initialSplits?: SplitFormRow[]
  unit?: "km" | "m"
  onChange: (splits: SplitFormRow[]) => void
}

export default function SplitsForm({
  initialSplits,
  unit = "km",
  onChange,
}: SplitsFormProps) {
  const [splits, setSplits] = useState<SplitFormRow[]>(initialSplits ?? [])

  useEffect(() => {
    onChange(splits)
  }, [splits, onChange])

  const addSplit = () => {
    setSplits((prev) => [
      ...prev,
      {
        splitNumber: prev.length + 1,
        distance: unit === "km" ? 1 : 100,
        duration: "",
      },
    ])
  }

  const removeSplit = (idx: number) => {
    setSplits((prev) =>
      prev
        .filter((_, i) => i !== idx)
        .map((s, i) => ({ ...s, splitNumber: i + 1 }))
    )
  }

  const updateSplit = <K extends keyof SplitFormRow>(
    idx: number,
    key: K,
    value: SplitFormRow[K]
  ) => {
    setSplits((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, [key]: value } : s))
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label className="text-sm">Splits manuales (opcional)</Label>
        <Button type="button" size="sm" variant="outline" onClick={addSplit}>
          <PlusIcon className="h-4 w-4 mr-1" />
          Añadir lap
        </Button>
      </div>

      {splits.length === 0 ? (
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Si no añades splits manuales, se autogeneran a partir de distancia y duración totales.
        </p>
      ) : (
        <div className="space-y-2">
          {splits.map((s, i) => (
            <div
              key={i}
              className="grid grid-cols-12 gap-2 items-end bg-gray-50 dark:bg-gray-800/50 p-2 rounded-md"
            >
              <div className="col-span-1 text-center text-sm text-gray-500 pb-2 font-mono">
                #{s.splitNumber}
              </div>
              <div className="col-span-3">
                <Label className="text-xs">Dist. ({unit})</Label>
                <Input
                  type="number"
                  step={unit === "km" ? "0.01" : "1"}
                  min="0"
                  value={s.distance}
                  onChange={(e) =>
                    updateSplit(
                      i,
                      "distance",
                      e.target.value === "" ? "" : Number(e.target.value)
                    )
                  }
                  className="h-9"
                />
              </div>
              <div className="col-span-3">
                <Label className="text-xs">Tiempo (s)</Label>
                <Input
                  type="number"
                  min="0"
                  step="1"
                  value={s.duration}
                  placeholder="seg"
                  onChange={(e) =>
                    updateSplit(
                      i,
                      "duration",
                      e.target.value === "" ? "" : Number(e.target.value)
                    )
                  }
                  className="h-9"
                />
              </div>
              <div className="col-span-3">
                <Label className="text-xs">FC (bpm)</Label>
                <Input
                  type="number"
                  min="30"
                  max="250"
                  value={s.avgHeartRate ?? ""}
                  placeholder="opc."
                  onChange={(e) =>
                    updateSplit(
                      i,
                      "avgHeartRate",
                      e.target.value === "" ? "" : Number(e.target.value)
                    )
                  }
                  className="h-9"
                />
              </div>
              <div className="col-span-2 flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => removeSplit(i)}
                  aria-label={`Eliminar split ${s.splitNumber}`}
                >
                  <TrashIcon className="h-4 w-4 text-red-500" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
