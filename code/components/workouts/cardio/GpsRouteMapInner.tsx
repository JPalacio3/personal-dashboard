"use client"

import { useEffect, useMemo } from "react"
import { MapContainer, TileLayer, Polyline, Marker, useMap } from "react-leaflet"
import L from "leaflet"
import "leaflet/dist/leaflet.css"

// react-leaflet ships marker icon assets via Webpack URLs that break under
// Next.js — re-bind them to the public CDN paths so markers render.
delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
})

export interface GpsTracePoint {
  lat: number
  lng: number
  elevation?: number
  timestamp?: string | number
}

interface FitBoundsProps {
  points: Array<[number, number]>
}

function FitBounds({ points }: FitBoundsProps) {
  const map = useMap()
  useEffect(() => {
    if (points.length === 0) return
    const bounds = L.latLngBounds(points.map(([la, ln]) => [la, ln] as [number, number]))
    map.fitBounds(bounds, { padding: [20, 20] })
  }, [points, map])
  return null
}

interface GpsRouteMapInnerProps {
  trace: GpsTracePoint[]
  height?: number
}

export default function GpsRouteMapInner({ trace, height = 320 }: GpsRouteMapInnerProps) {
  const points = useMemo<Array<[number, number]>>(
    () =>
      trace
        .filter(
          (p) =>
            typeof p.lat === "number" &&
            typeof p.lng === "number" &&
            !Number.isNaN(p.lat) &&
            !Number.isNaN(p.lng)
        )
        .map((p) => [p.lat, p.lng]),
    [trace]
  )

  if (points.length < 2) {
    return (
      <div
        className="w-full flex items-center justify-center rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-500"
        style={{ height }}
      >
        No hay traza GPS para mostrar (requiere ≥2 puntos)
      </div>
    )
  }

  const start = points[0]
  const end = points[points.length - 1]

  return (
    <div className="w-full overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700">
      <MapContainer
        center={start}
        zoom={13}
        scrollWheelZoom={false}
        style={{ height, width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Polyline positions={points} color="#10b981" weight={4} opacity={0.85} />
        <Marker position={start} />
        <Marker position={end} />
        <FitBounds points={points} />
      </MapContainer>
    </div>
  )
}
