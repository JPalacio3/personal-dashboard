"use client"

import * as React from "react"
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"

const NONE_SENTINEL = "__none__"

interface WeightSelectProps {
  value: number | null | undefined
  onValueChange: (value: number | null) => void
  unit: "kg" | "lbs"
  placeholder?: string
  className?: string
  triggerClassName?: string
}

function generateOptions(unit: "kg" | "lbs"): number[] {
  if (unit === "lbs") {
    // 5, 10, 15, ..., 200
    return Array.from({ length: 40 }, (_, i) => (i + 1) * 5)
  }
  // 2.5, 5, 7.5, ..., 120
  return Array.from({ length: 48 }, (_, i) => (i + 1) * 2.5)
}

export default function WeightSelect({
  value,
  onValueChange,
  unit,
  placeholder = "--",
  className,
  triggerClassName,
}: WeightSelectProps) {
  const standardOptions = React.useMemo(() => generateOptions(unit), [unit])

  // If current value is non-null and not in standard options, insert it
  const options = React.useMemo(() => {
    if (value == null || standardOptions.includes(value)) {
      return standardOptions
    }
    const merged = [...standardOptions, value].sort((a, b) => a - b)
    return merged
  }, [standardOptions, value])

  const selectValue = value == null ? NONE_SENTINEL : String(value)

  const handleChange = (v: string) => {
    onValueChange(v === NONE_SENTINEL ? null : Number(v))
  }

  return (
    <div className={cn("relative", className)}>
      <Select value={selectValue} onValueChange={handleChange}>
        <SelectTrigger className={cn("h-8 text-sm", triggerClassName)}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE_SENTINEL}>{placeholder}</SelectItem>
          {options.map((n) => (
            <SelectItem key={n} value={String(n)}>
              {n}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
