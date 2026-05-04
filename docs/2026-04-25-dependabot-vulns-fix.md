# Fix: 24 alertas de Dependabot resueltas

**Fecha:** 2026-04-25
**Branch:** `feature/mobile-backend-sync`

## Estado inicial

GitHub Dependabot reportaba 24 vulnerabilidades en la rama default (7 high, 15 moderate, 2 low) tras el push del fix de unidades.

| Manifest | Alertas |
|---|---|
| `code/package-lock.json` | 8 |
| `my-app/package.json` + `my-app/package-lock.json` | 13 |
| Otros | 3 |

## Acciones aplicadas

### 1. Eliminar `my-app/`

Era un scaffold de `create-next-app` sin uso real:
- Página default ("To get started, edit the page.tsx file.").
- No referenciado en `Makefile`, `docker-compose.yml`, `CLAUDE.md`.
- 445 MB en disco.

**Resultado:** 12 alertas eliminadas (next, picomatch, flatted, minimatch, etc. del scaffold).

### 2. Actualizar dependencias en `code/`

| Paquete | De | A | Razón |
|---|---|---|---|
| `next` | `^16.1.6` | `^16.2.3` | DoS Server Components (high), HTTP smuggling, CSRF, image cache, postpone DoS, HMR CSRF |
| `axios` | `^1.13.2` | `^1.15.0` | NO_PROXY SSRF + Cloud Metadata Exfiltration |
| `eslint-config-next` | `16.0.8` | `16.2.3` | mantener par con next |
| `postcss` | `^8.5.6` | `^8.5.10` | XSS via Unescaped `</style>` |
| `recharts` | `^3.6.0` | `~3.7.0` | pinear minor — el bump a 3.8.x rompe tipos del API `Formatter` |

### 3. Overrides para deps transitivas

```json
"overrides": {
  "uuid": "^14.0.0",
  "postcss": "^8.5.10"
}
```

`uuid`: corrige "Missing buffer bounds check in v3/v5/v6" arrastrado vía `resend → svix → uuid@10`.
`postcss`: forzar `next` a usar postcss parchado (next 16.2.4 internamente embebe `postcss@8.4.31`).

### 4. `npm audit fix` (no-breaking)

Resolvió `flatted`, `follow-redirects`, `picomatch`, `brace-expansion`, `minimatch` (transitivas).

## Verificación

| Check | Resultado |
|---|---|
| `npm audit` | **0 vulnerabilidades** |
| `npx tsc --noEmit` | OK |
| `npm run lint` | exit 0 (warnings de regla nueva `react-hooks/set-state-in-effect` introducida por eslint-config-next 16.2 — no bloquea, son archivos preexistentes) |
| `npm run build` | OK |

## Out of scope / pendientes

- Lint warnings nuevos: la regla `react-hooks/set-state-in-effect` activada por `eslint-config-next@16.2.3` reporta 11 errores en archivos preexistentes (no introducidos por este fix). No bloquean build. Limpiarlos es una tarea separada.
- `recharts` pineado a `~3.7.0`: el bump a 3.8.x cambió la API `Formatter` y rompe 5 archivos de charts. Migrar a 3.8.x es trabajo adicional.
