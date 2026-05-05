# Decisión — Librería de mapa GPS para cardio

**Fecha:** 2026-05-05
**Fase:** C2 (cardio enrichment)
**Decisión:** **`react-leaflet` + `leaflet`** con tiles públicos de OpenStreetMap.

## Contexto

La fase C2 introduce visualización de rutas GPS para sesiones de carrera/ciclismo. El plan dejó la librería pendiente: "leaflet o react-map-gl (CDN tiles, sin API key)".

## Opciones evaluadas

| Opción | Pros | Cons | Bundle (gzip) |
|---|---|---|---|
| `react-leaflet` + leaflet (1.9.4 / 5.0.0) | Sin API key; tiles OSM directos; ecosistema maduro; MIT; fácil onboarding | SSR-quirky en Next.js (necesita `dynamic({ ssr: false })`); rendering 2D raster (no vectorial) | ~50 KB |
| `react-map-gl` + Mapbox GL JS | Vectorial GPU; mejor UX y heatmaps; estilos personalizables | Requiere cuenta y API key Mapbox (free hasta 50k loads/mes); secret en env var; lock-in | ~250 KB |
| `react-map-gl/maplibre` (fork OSS de Mapbox) | Sin API key estricta; vectorial; mismo API que react-map-gl | Tiles libres limitados; en práctica se necesita un provider con tier free (MapTiler/Stadia → otra key) | ~200 KB |

## Decisión

**`react-leaflet` + `leaflet`**

**Razones:**

1. **Sin API key ni cuenta externa.** Encaja con el principio del repo de no depender de servicios externos para funcionalidad core. Tiles de OSM cubren 100% del globo sin signup.
2. **Bundle size** (~50 KB gzipped) es la mitad o menos que las alternativas vectoriales. El mapa es un nice-to-have para el detalle de cardio, no la pantalla principal.
3. **Madurez y estabilidad.** Leaflet existe desde 2011, react-leaflet desde 2015. Cero riesgo de abandono.
4. **SSR-quirky es un problema resuelto.** El patrón `next/dynamic({ ssr: false })` ya se usa en otros lugares del repo y se aplicó aquí en `GpsRouteMap.tsx` envolviendo `GpsRouteMapInner.tsx`.
5. **Calidad de visualización es suficiente** para el caso de uso (mostrar una traza coloreada con marcadores de inicio/fin). No necesitamos rendering vectorial GPU para 100-1000 puntos.

## Trade-offs aceptados

- **No hay heatmaps elegantes ni 3D-tilt.** Si en el futuro queremos heatmap de actividad estilo Strava (fase C3 ya prevé heatmap pero a nivel calendario, no GPS), reevaluaremos.
- **Iconos de marcador.** Leaflet ships los iconos como assets que Webpack/Next no resuelven bien. Solución aplicada: re-binding manual a `unpkg.com/leaflet@1.9.4/dist/images/marker-*` en `GpsRouteMapInner.tsx`. Trade-off: dependencia de unpkg para iconos. Si bloquea offline-first en algún momento, copiamos los PNGs al `public/`.
- **Atribución obligatoria de OSM.** El componente la renderiza por defecto (`&copy; OpenStreetMap contributors`). Cumplimos la licencia ODbL.

## Implementación

- Wrapper `GpsRouteMap.tsx` (export público, server-safe) → `dynamic(() => import("./GpsRouteMapInner"), { ssr: false })`
- Inner `GpsRouteMapInner.tsx` (`'use client'`) hace el `import` real de `react-leaflet` y `leaflet`. Auto-fits bounds a la traza, marcadores en inicio y fin, polyline color emerald-500.

## Referencias

- https://react-leaflet.js.org/
- https://leafletjs.com/
- https://operations.osmfoundation.org/policies/tiles/ (uso de tiles permitido para apps)

## Reevaluación

Reabrir esta decisión si:

- Se necesita heatmap GPS denso (entonces evaluar `leaflet.heat` plugin antes de cambiar de librería).
- Se llega a >50k tile loads/mes (mover a CDN propio o cambiar a react-map-gl con Mapbox).
- Se requiere offline-first (Leaflet también soporta MBTiles servidos localmente; no es bloqueador).
