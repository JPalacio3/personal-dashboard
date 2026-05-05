/**
 * Cardio splits (laps) — generation and helpers.
 *
 * Two ways splits are produced:
 *  1. User enters them manually (form): we just persist the rows.
 *  2. We auto-generate them from total distance + duration when the user
 *     hasn't entered laps. Useful for runs/rides logged without GPS.
 */

export interface SplitInput {
  splitNumber: number
  distance: number // km (or m for swimming)
  duration: number // seconds
  pace?: number | null // min/km
  avgHeartRate?: number | null
  elevationGain?: number | null
}

export interface GpsPoint {
  lat: number
  lng: number
  elevation?: number
  timestamp: string | number
}

const KM_TO_M = 1000

/**
 * Auto-generate evenly-spaced splits from a total distance + duration.
 * Used when the user logs the workout without per-lap detail.
 *
 * - `splitDistance` is in the same unit as `distance` (default 1 km / 1000 m).
 * - The last split absorbs any remainder, so totals match exactly.
 *
 * Returns [] if any input is invalid.
 */
export function calculateSplits(args: {
  distance: number // km or m
  duration: number // seconds
  splitDistance?: number
  unit?: "km" | "m"
}): SplitInput[] {
  const { distance, duration, unit = "km" } = args
  const splitSize = args.splitDistance ?? (unit === "km" ? 1 : 100)

  if (distance <= 0 || duration <= 0 || splitSize <= 0) return []

  const fullSplits = Math.floor(distance / splitSize)
  const remainder = distance - fullSplits * splitSize
  const totalSplits = remainder > 0 ? fullSplits + 1 : fullSplits
  if (totalSplits === 0) return []

  // Average pace (sec per unit-of-splitSize)
  const totalUnits = distance
  const pacePerUnitSec = duration / totalUnits

  const out: SplitInput[] = []
  for (let i = 0; i < totalSplits; i++) {
    const isLast = i === totalSplits - 1
    const distInThis = isLast && remainder > 0 ? remainder : splitSize
    const durInThis = Math.round(pacePerUnitSec * distInThis)

    out.push({
      splitNumber: i + 1,
      distance: Math.round(distInThis * 100) / 100,
      duration: durInThis,
      // Pace returned in min/km — convert if user gave m
      pace: paceMinPerKm(distInThis, durInThis, unit),
    })
  }
  return out
}

function paceMinPerKm(distance: number, durationSec: number, unit: "km" | "m"): number | null {
  const km = unit === "km" ? distance : distance / KM_TO_M
  if (km <= 0) return null
  const minutes = durationSec / 60
  return Math.round((minutes / km) * 100) / 100
}

/**
 * Compute splits from a raw GPS trace by accumulating distance via the
 * haversine formula until each split boundary is crossed.
 * Returns [] if there are fewer than 2 points or invalid data.
 */
export function splitsFromGpsTrace(
  trace: GpsPoint[],
  splitDistanceKm: number = 1
): SplitInput[] {
  if (!Array.isArray(trace) || trace.length < 2 || splitDistanceKm <= 0) return []

  const splits: SplitInput[] = []
  let cumulativeKm = 0
  let nextBoundaryKm = splitDistanceKm
  let splitStartTs = toMillis(trace[0].timestamp)
  let splitStartIdx = 0
  let splitElevationGain = 0

  for (let i = 1; i < trace.length; i++) {
    const a = trace[i - 1]
    const b = trace[i]
    const segKm = haversineKm(a.lat, a.lng, b.lat, b.lng)
    cumulativeKm += segKm

    if (a.elevation !== undefined && b.elevation !== undefined) {
      const dz = b.elevation - a.elevation
      if (dz > 0) splitElevationGain += dz
    }

    while (cumulativeKm >= nextBoundaryKm) {
      const splitEndTs = toMillis(b.timestamp)
      const distInSplit = splitDistanceKm
      const durInSplit = Math.max(0, Math.round((splitEndTs - splitStartTs) / 1000))
      splits.push({
        splitNumber: splits.length + 1,
        distance: Math.round(distInSplit * 100) / 100,
        duration: durInSplit,
        pace: paceMinPerKm(distInSplit, durInSplit, "km"),
        elevationGain: splitElevationGain > 0 ? Math.round(splitElevationGain * 10) / 10 : null,
      })
      splitStartTs = splitEndTs
      splitStartIdx = i
      splitElevationGain = 0
      nextBoundaryKm += splitDistanceKm
    }
  }

  // Trailing partial split
  const totalKm = cumulativeKm
  const lastBoundaryKm = nextBoundaryKm - splitDistanceKm
  const remainder = totalKm - lastBoundaryKm
  if (remainder > 0.01) {
    const splitEndTs = toMillis(trace[trace.length - 1].timestamp)
    const durInSplit = Math.max(0, Math.round((splitEndTs - splitStartTs) / 1000))
    splits.push({
      splitNumber: splits.length + 1,
      distance: Math.round(remainder * 100) / 100,
      duration: durInSplit,
      pace: paceMinPerKm(remainder, durInSplit, "km"),
      elevationGain: splitElevationGain > 0 ? Math.round(splitElevationGain * 10) / 10 : null,
    })
  }

  void splitStartIdx
  return splits
}

function toMillis(ts: string | number): number {
  if (typeof ts === "number") return ts < 1e12 ? ts * 1000 : ts
  const parsed = Date.parse(ts)
  return Number.isFinite(parsed) ? parsed : 0
}

const EARTH_RADIUS_KM = 6371

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return EARTH_RADIUS_KM * c
}
