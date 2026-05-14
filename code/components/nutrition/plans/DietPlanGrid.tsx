"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import DietPlanCard from "./DietPlanCard"
import DietPlanDetail from "./DietPlanDetail"
import type { DietPlanTemplate, DietPlan } from "@prisma/client"

export default function DietPlanGrid() {
  const router = useRouter()
  const [templates, setTemplates] = useState<DietPlanTemplate[]>([])
  const [activePlan, setActivePlan] = useState<DietPlan>("BALANCED")
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<DietPlanTemplate | null>(null)
  const [applying, setApplying] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch("/api/nutrition/diet-plans")
      .then((r) => r.json())
      .then((j) => {
        if (cancelled) return
        setTemplates(j.templates ?? [])
        setActivePlan(j.activePlan ?? "BALANCED")
      })
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [])

  const handleApply = async (plan: DietPlan) => {
    setApplying(true)
    setFeedback(null)
    try {
      const res = await fetch("/api/nutrition/diet-plans/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      })
      const json = await res.json()
      if (!res.ok || !json.success) {
        setFeedback({ kind: "error", message: json.error ?? "Error al aplicar el plan." })
        return
      }
      setActivePlan(plan)
      setFeedback({
        kind: "success",
        message: `Plan aplicado: ${json.goal.calories} kcal · P${Math.round((json.goal.protein * 4 / json.goal.calories) * 100)}% C${Math.round((json.goal.carbs * 4 / json.goal.calories) * 100)}% G${Math.round((json.goal.fats * 9 / json.goal.calories) * 100)}%`,
      })
      setSelected(null)
      router.refresh()
    } catch (err) {
      setFeedback({ kind: "error", message: err instanceof Error ? err.message : "Error de red." })
    } finally {
      setApplying(false)
    }
  }

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-40 rounded-xl bg-gray-200 dark:bg-gray-800 animate-pulse" />
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`rounded-md border p-3 text-sm ${
            feedback.kind === "success"
              ? "border-emerald-200 dark:border-emerald-900/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200"
              : "border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300"
          }`}
        >
          {feedback.message}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {templates.map((t) => (
          <DietPlanCard
            key={t.id}
            template={t}
            isActive={t.plan === activePlan}
            onSelect={() => setSelected(t)}
          />
        ))}
      </div>

      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-2xl">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{selected.name}</DialogTitle>
                <DialogDescription>{selected.description}</DialogDescription>
              </DialogHeader>
              <DietPlanDetail template={selected} />
              <DialogFooter>
                <Button variant="outline" onClick={() => setSelected(null)} disabled={applying}>
                  Cancelar
                </Button>
                <Button
                  onClick={() => handleApply(selected.plan)}
                  disabled={applying || selected.plan === activePlan}
                >
                  {applying
                    ? "Aplicando..."
                    : selected.plan === activePlan
                      ? "Plan activo"
                      : "Aplicar plan"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
