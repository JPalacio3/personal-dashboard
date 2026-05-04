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

interface NativeNumberSelectProps {
  value: number | string
  onValueChange: (value: string) => void
  min?: number
  max?: number
  step?: number
  placeholder?: string
  className?: string
  triggerClassName?: string
  /** Optional suffix shown next to each option (e.g. "min", "bpm") */
  suffix?: string
}

/**
 * Number selector using Radix UI Select.
 * Mobile scroll is handled by the base Select component
 * (touch-pan-y + overscroll-contain + max-h fallback).
 * Supports decimal steps (e.g. step=0.5 for 0.5, 1.0, 1.5...).
 */
export default function NativeNumberSelect({
  value,
  onValueChange,
  min = 1,
  max = 30,
  step = 1,
  placeholder = "-",
  className,
  triggerClassName,
  suffix,
}: NativeNumberSelectProps) {
  const options = React.useMemo(() => {
    const count = Math.floor((max - min) / step) + 1
    const decimals = step % 1 !== 0 ? String(step).split(".")[1]?.length || 1 : 0
    return Array.from({ length: count }, (_, i) => {
      const val = min + i * step
      return Number(val.toFixed(decimals))
    })
  }, [min, max, step])

  return (
    <div className={cn("relative", className)}>
      <Select
        value={String(value || "")}
        onValueChange={onValueChange}
      >
        <SelectTrigger className={cn("h-8 text-sm", triggerClassName)}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((n) => (
            <SelectItem key={n} value={String(n)}>
              {n}{suffix ? ` ${suffix}` : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
