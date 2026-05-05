/**
 * Heart rate zones (Z1-Z5) using the Karvonen formula.
 *
 * Karvonen target HR = ((maxHR - restingHR) × intensity) + restingHR
 *
 * Zone bounds (intensity ranges over heart-rate reserve):
 *   Z1 (Recuperación):       50%-60%
 *   Z2 (Aeróbico ligero):    60%-70%
 *   Z3 (Aeróbico):           70%-80%
 *   Z4 (Umbral):             80%-90%
 *   Z5 (Anaeróbico/Máximo):  90%-100%
 *
 * If the user hasn't set maxHR/restingHR we default to maxHR=190, restingHR=60
 * (rough averages for a 30-year-old). The component will warn so the user
 * configures their profile for accurate zones.
 */

export interface HrZoneRange {
  zone: 1 | 2 | 3 | 4 | 5
  label: string
  minBpm: number
  maxBpm: number
}

export const ZONE_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: "Z1 Recuperación",
  2: "Z2 Aeróbico ligero",
  3: "Z3 Aeróbico",
  4: "Z4 Umbral",
  5: "Z5 Anaeróbico",
}

export const ZONE_COLORS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: "#9ca3af", // gray-400
  2: "#3b82f6", // blue-500
  3: "#10b981", // emerald-500
  4: "#f97316", // orange-500
  5: "#ef4444", // red-500
}

const ZONE_INTENSITIES: Array<[1 | 2 | 3 | 4 | 5, number, number]> = [
  [1, 0.5, 0.6],
  [2, 0.6, 0.7],
  [3, 0.7, 0.8],
  [4, 0.8, 0.9],
  [5, 0.9, 1.0],
]

const DEFAULT_MAX_HR = 190
const DEFAULT_RESTING_HR = 60

/**
 * Karvonen target for a given intensity (0..1).
 */
export function karvonenTarget(maxHr: number, restingHr: number, intensity: number): number {
  return Math.round((maxHr - restingHr) * intensity + restingHr)
}

/**
 * Compute zone bpm ranges from user's max/resting HR. Returns 5 zones in order.
 * Pass nullable values to use defaults.
 */
export function computeZones(
  maxHr: number | null | undefined,
  restingHr: number | null | undefined
): HrZoneRange[] {
  const max = maxHr && maxHr > 0 ? maxHr : DEFAULT_MAX_HR
  const rest = restingHr && restingHr > 0 ? restingHr : DEFAULT_RESTING_HR

  return ZONE_INTENSITIES.map(([zone, lo, hi]) => ({
    zone,
    label: ZONE_LABELS[zone],
    minBpm: karvonenTarget(max, rest, lo),
    maxBpm: karvonenTarget(max, rest, hi),
  }))
}

export interface HrSample {
  bpm: number
  /** Seconds since session start, or absolute timestamp ms. */
  t: number
}

export interface ZoneTimeBucket {
  zone: 1 | 2 | 3 | 4 | 5
  durationSeconds: number
  percentageInZone: number
}

/**
 * Given a chronological array of HR samples, return time spent in each zone.
 * Each sample's "duration" is the gap until the next sample, capped to avoid
 * gaps inflating one bucket if the watch dropped out for minutes.
 *
 * Cap: if a gap exceeds `maxGapSeconds` (default 60), the gap is truncated.
 */
export function classifySamples(
  samples: HrSample[],
  zones: HrZoneRange[],
  maxGapSeconds: number = 60
): ZoneTimeBucket[] {
  const buckets = new Map<1 | 2 | 3 | 4 | 5, number>()

  if (!Array.isArray(samples) || samples.length === 0) {
    return zonesToBuckets(zones, buckets)
  }

  const sorted = [...samples].sort((a, b) => a.t - b.t)

  for (let i = 0; i < sorted.length; i++) {
    const s = sorted[i]
    const next = sorted[i + 1]
    const gap = next ? Math.max(0, next.t - s.t) : 0
    const dur = Math.min(gap, maxGapSeconds)
    const z = findZone(s.bpm, zones)
    if (z !== null) {
      buckets.set(z, (buckets.get(z) ?? 0) + dur)
    }
  }

  return zonesToBuckets(zones, buckets)
}

function zonesToBuckets(
  zones: HrZoneRange[],
  buckets: Map<1 | 2 | 3 | 4 | 5, number>
): ZoneTimeBucket[] {
  const total = Array.from(buckets.values()).reduce((a, b) => a + b, 0)
  return zones.map((z) => {
    const dur = buckets.get(z.zone) ?? 0
    return {
      zone: z.zone,
      durationSeconds: Math.round(dur),
      percentageInZone:
        total > 0 ? Math.round((dur / total) * 1000) / 10 : 0,
    }
  })
}

function findZone(bpm: number, zones: HrZoneRange[]): 1 | 2 | 3 | 4 | 5 | null {
  // Below Z1 → still bucket as Z1; above Z5 → bucket as Z5
  if (bpm < zones[0].minBpm) return 1
  for (const z of zones) {
    if (bpm >= z.minBpm && bpm < z.maxBpm) return z.zone
  }
  return 5
}

/**
 * Build zone buckets directly from a percentages object (when user enters
 * percentages manually instead of samples). e.g. { 1: 0, 2: 10, 3: 60, ... }.
 *
 * Total session duration in seconds is required to compute durationSeconds.
 */
export function bucketsFromPercentages(
  percentages: Partial<Record<1 | 2 | 3 | 4 | 5, number>>,
  totalSeconds: number
): ZoneTimeBucket[] {
  const sumPct = (Object.values(percentages) as number[]).reduce(
    (a, b) => a + (b || 0),
    0
  )
  // If user-given percentages don't sum to ~100, normalize so the math doesn't lie
  const normalize = sumPct > 0 ? 100 / sumPct : 1

  return ([1, 2, 3, 4, 5] as const).map((z) => {
    const pct = (percentages[z] ?? 0) * normalize
    return {
      zone: z,
      durationSeconds: Math.round((pct / 100) * totalSeconds),
      percentageInZone: Math.round(pct * 10) / 10,
    }
  })
}
