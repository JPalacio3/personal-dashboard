import { type AchievementCategory } from "@prisma/client"

export interface AchievementCardData {
  id: string
  code: string
  name: string
  description: string
  icon: string
  category: AchievementCategory
  unlocked: boolean
  unlockedAt: Date | null
  /** 0..1 */
  progress: number
}

function formatDate(d: Date | null): string {
  if (!d) return ""
  return d.toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" })
}

export default function AchievementCard({ achievement }: { achievement: AchievementCardData }) {
  const pct = Math.round(achievement.progress * 100)
  return (
    <div
      className={`relative overflow-hidden rounded-xl border p-4 transition ${
        achievement.unlocked
          ? "border-amber-300/40 bg-gradient-to-br from-amber-50 to-orange-50 dark:border-amber-500/30 dark:from-amber-950/40 dark:to-orange-950/30"
          : "border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800"
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-3xl ${
            achievement.unlocked
              ? "bg-amber-400/20"
              : "bg-gray-100 grayscale opacity-60 dark:bg-gray-700"
          }`}
        >
          {achievement.icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3
              className={`text-sm font-bold ${
                achievement.unlocked
                  ? "text-gray-900 dark:text-amber-100"
                  : "text-gray-700 dark:text-gray-200"
              }`}
            >
              {achievement.name}
            </h3>
            {achievement.unlocked && (
              <span className="text-[10px] uppercase tracking-wider font-semibold text-amber-600 dark:text-amber-300">
                ✓ Desbloqueado
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-400">
            {achievement.description}
          </p>

          {achievement.unlocked && achievement.unlockedAt && (
            <p className="mt-2 text-[11px] text-amber-700 dark:text-amber-300">
              {formatDate(achievement.unlockedAt)}
            </p>
          )}

          {!achievement.unlocked && achievement.progress > 0 && (
            <div className="mt-2">
              <div className="flex items-center justify-between text-[11px] text-gray-500 dark:text-gray-400">
                <span>Progreso</span>
                <span className="tabular-nums">{pct}%</span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
