import Link from "next/link"
import { requireAuth } from "@/lib/auth/utils"
import DietPlanGrid from "@/components/nutrition/plans/DietPlanGrid"

export const dynamic = "force-dynamic"

export default async function NutritionDietPlansPage() {
  await requireAuth()

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 md:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Planes de dieta</h1>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Selecciona un patrón alimenticio. Aplicarlo ajusta tu meta de macros para hoy
            preservando las calorías que ya tenías.
          </p>
        </div>
        <Link
          href="/dashboard/nutrition"
          className="text-sm text-orange-600 hover:underline dark:text-orange-400"
        >
          ← Nutrición
        </Link>
      </div>

      <DietPlanGrid />
    </div>
  )
}
