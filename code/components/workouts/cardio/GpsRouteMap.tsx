"use client"

import dynamic from "next/dynamic"
import type { GpsTracePoint } from "./GpsRouteMapInner"

// Leaflet touches `window` at module-eval, so the inner component must be
// loaded with `ssr: false`. Wrapper exists so callers can import GpsRouteMap
// from anywhere (server or client) without worrying about SSR.
const GpsRouteMapInner = dynamic(() => import("./GpsRouteMapInner"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-80 flex items-center justify-center rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-500">
      Cargando mapa…
    </div>
  ),
})

export interface GpsRouteMapProps {
  trace: GpsTracePoint[]
  height?: number
}

export default function GpsRouteMap(props: GpsRouteMapProps) {
  return <GpsRouteMapInner {...props} />
}

export type { GpsTracePoint }
