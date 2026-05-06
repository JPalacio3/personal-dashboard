import { FireIcon } from "@heroicons/react/24/solid"

interface StreakCardProps {
  currentStreak: number
  longestStreak: number
  lastWorkoutDate: Date | null
}

export default function StreakCard({
  currentStreak,
  longestStreak,
  lastWorkoutDate,
}: StreakCardProps) {
  const hasStreak = currentStreak > 0
  const isLongest = currentStreak > 0 && currentStreak === longestStreak

  return (
    <div
      className={`rounded-lg border p-4 flex items-center gap-4 ${
        hasStreak
          ? "bg-orange-50 dark:bg-orange-900/10 border-orange-200 dark:border-orange-800"
          : "bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700"
      }`}
    >
      <div
        className={`flex items-center justify-center h-12 w-12 rounded-full ${
          hasStreak ? "bg-orange-500" : "bg-gray-300 dark:bg-gray-600"
        }`}
      >
        <FireIcon className="h-7 w-7 text-white" />
      </div>
      <div className="flex-1">
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {hasStreak ? "Racha activa" : "Sin racha activa"}
        </p>
        <p className="text-2xl font-bold text-gray-900 dark:text-white">
          {hasStreak ? `${currentStreak} ${currentStreak === 1 ? "día" : "días"}` : "0 días"}
        </p>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
          {isLongest && hasStreak ? (
            <span className="text-orange-600 dark:text-orange-400 font-medium">
              ¡Es tu récord! ·{" "}
            </span>
          ) : null}
          Récord: {longestStreak} {longestStreak === 1 ? "día" : "días"}
          {lastWorkoutDate && (
            <>
              {" · Último: "}
              {new Date(lastWorkoutDate).toLocaleDateString("es-MX", {
                timeZone: "America/Mexico_City",
                day: "numeric",
                month: "short",
              })}
            </>
          )}
        </p>
      </div>
    </div>
  )
}
