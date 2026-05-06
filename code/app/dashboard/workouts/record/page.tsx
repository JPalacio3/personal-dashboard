import { requireAuth } from "@/lib/auth/utils"
import { getUserCatalogItems } from "@/lib/catalog/queries"
import LiveRecordRoot from "@/components/workouts/record/LiveRecordRoot"

export const dynamic = "force-dynamic"

export default async function LiveRecordPage() {
  const user = await requireAuth()

  // Show only leaf-level exercise types (level >= 1) so the picker is a flat
  // list of actionable exercises rather than top-level groupings like "Chest".
  const allItems = await getUserCatalogItems(user.id, "exercise_category")
  const exercises = allItems
    .filter((it) => it.level >= 1)
    .map((it) => ({ id: it.id, name: it.name }))
    .sort((a, b) => a.name.localeCompare(b.name))

  return <LiveRecordRoot exercises={exercises} />
}
