# Seeds Strategy & Idempotency

## Overview

Seeds en este proyecto se ejecutan para:

- Crear catálogos iniciales (ejercicios, planes de comida, categorías fiscales).
- Inicializar valores por defecto (monedas, unidades de peso).
- Establecer datos de sistema inmutables.

## Seguridad: No son destructivas

**Regla crítica:** Seeds **NUNCA** deben:

- Borrar datos existentes de usuarios.
- Sobrescribir configuraciones personalizadas.
- Eliminar tablas sin confirmación.

## Idempotencia: Ejecutar múltiples veces

Seeds deben ser **idempotentes** — correr `npm run prisma:seed` 2, 3, o 100 veces debe producir el mismo estado sin errores.

### Patrón correcto:

```typescript
// ✅ CORRECTO — uses upsert
await prisma.catalogItem.upsert({
  where: { systemId_catalogType: { systemId: "EXERCISE_001", catalogType: "GYM_EXERCISE" } },
  update: { description: "Updated description" }, // Update en caso de existir
  create: {
    systemId: "EXERCISE_001",
    catalogType: "GYM_EXERCISE",
    name: "Bench Press",
    description: "Chest exercise",
    isSystem: true,
  },
})

// ❌ EVITAR — puede fallar si ya existe
await prisma.catalogItem.create({
  data: { systemId: "EXERCISE_001", ... },
})
```

### Transacciones para múltiples operaciones:

```typescript
await prisma.$transaction(
  [
    catalogItem.upsert(...),
    catalogItem.upsert(...),
    catalogItem.upsert(...),
  ],
  { isolationLevel: "Serializable" }
)
```

## Ejecución

### Desarrollo (desde host, NO Docker container):

```bash
cd code
DATABASE_URL="postgresql://dashboard_user:PASSWORD@localhost:5434/dashboard" \
  npm run prisma:seed
```

Razón: Container `nextjs-dashboard` no tiene `ts-node` instalado.

### Producción (via Docker):

Seeds se ejecutan automáticamente en `docker-entrypoint.sh`:

```bash
npm run prisma:migrate
npm run prisma:seed
npm run start
```

## Rollback Strategy

Si un seed falla o corrompe datos:

1. **Identify:** Revisar logs y `LOGS_AUDIT` table

   ```sql
   SELECT * FROM audit_logs WHERE entity = 'CatalogItem' AND createdAt > NOW() - INTERVAL 1 HOUR;
   ```

2. **Backup first:**

   ```bash
   make backup
   ```

3. **Rollback migration si es necesario:**

   ```bash
   # Revertar última migration
   npx prisma migrate resolve --rolled-back <migration_name>
   ```

4. **Fix seed code** y retest localmente antes de aplicar.

5. **Reapply:**
   ```bash
   npx prisma migrate deploy
   npm run prisma:seed
   ```

## Current Seeds

| Seed                         | Idempotent?     | Notes                                   |
| ---------------------------- | --------------- | --------------------------------------- |
| `catalog-items-gym.ts`       | ✅ Yes (upsert) | Ejercicios + templates de entrenamiento |
| `catalog-items-nutrition.ts` | ✅ Yes (upsert) | Alimentos + nutrientes                  |
| `catalog-items-fiscal.ts`    | ✅ Yes (upsert) | Categorías fiscales SAT 2026            |
| `currencies.ts`              | ✅ Yes (upsert) | USD, MXN, etc.                          |

## Best Practices

- ✅ Always use `upsert` para items de sistema.
- ✅ Test seeds en dev antes de producción.
- ✅ Log cada creación/actualización.
- ✅ Usar `prisma.$transaction()` para operaciones multi-step.
- ❌ NUNCA hardcode IDs de usuario en seeds.
- ❌ NUNCA incluir datos sensibles (passwords, tokens).

## Testing Seeds Locally

```bash
# 1. Levantar DB limpia
make down
docker compose up -d dashboard-postgres dashboard-redis

# 2. Esperar a que esté lista
sleep 30

# 3. Aplicar migrations + seeds
cd code
npx prisma migrate deploy
npm run prisma:seed

# 4. Verificar
psql postgresql://dashboard_user:PASSWORD@localhost:5434/dashboard
SELECT COUNT(*) FROM catalog_items;
```

---

**Last Updated:** 2026-05-24
**Maintainer:** Development Team
**Review:** Every 3 months or when seeds change
