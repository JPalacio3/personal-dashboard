import { requireAuth } from "@/lib/auth/utils"
import { prisma } from "@/lib/db/prisma"
import { onManualEvaluation } from "@/lib/achievements/triggers"
import AchievementGrid from "@/components/achievements/AchievementGrid"
import type { AchievementCardData } from "@/components/achievements/AchievementCard"

export const dynamic = "force-dynamic"

export default async function AchievementsPage() {
  const user = await requireAuth()

  // Refresh progress on visit so locked cards show up-to-date bars without
  // needing to wait for the next workout/meal create.
  await onManualEvaluation(user.id)

  const [achievements, userAchievements] = await Promise.all([
    prisma.achievement.findMany({
      where: { isActive: true },
      orderBy: [{ category: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.userAchievement.findMany({
      where: { userId: user.id },
      select: { achievementId: true, progress: true, unlockedAt: true },
    }),
  ])

  const userMap = new Map(userAchievements.map((u) => [u.achievementId, u]))
  const cards: AchievementCardData[] = achievements.map((a) => {
    const u = userMap.get(a.id)
    const progress = u?.progress ?? 0
    const unlocked = progress >= 1
    return {
      id: a.id,
      code: a.code,
      name: a.name,
      description: a.description,
      icon: a.icon,
      category: a.category,
      unlocked,
      unlockedAt: unlocked ? u?.unlockedAt ?? null : null,
      progress,
    }
  })

  const totalUnlocked = cards.filter((c) => c.unlocked).length

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 md:p-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Logros</h1>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Tu colección de hitos. {totalUnlocked} de {cards.length} desbloqueados.
        </p>
      </header>

      <AchievementGrid achievements={cards} />
    </div>
  )
}
