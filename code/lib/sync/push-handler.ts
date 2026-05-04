import { prisma } from "@/lib/db/prisma"
import { SYNC_ENTITIES, isSyncEntity, type SyncEntityName } from "./entities"
import type {
  SyncPushRequest,
  SyncPushOperation,
} from "@/lib/validations/mobile-sync"

export interface PushOpResult {
  opId: string
  status: "applied" | "conflict" | "rejected"
  serverId?: string
  serverUpdatedAt?: number
  reason?: string
  serverVersion?: unknown
}

export interface PushResult {
  serverTime: number
  results: PushOpResult[]
}

interface RowWithTombstone {
  id: string
  updatedAt: Date
  deletedAt?: Date | null
}

export async function handlePush(
  userId: string,
  deviceId: string,
  req: SyncPushRequest
): Promise<PushResult> {
  const serverTime = Date.now()
  const results: PushOpResult[] = []
  const idMap = new Map<string, string>()

  const ordered = [...req.operations].sort((a, b) => {
    const oa = isSyncEntity(a.entity) ? SYNC_ENTITIES[a.entity].order : 99
    const ob = isSyncEntity(b.entity) ? SYNC_ENTITIES[b.entity].order : 99
    return oa - ob
  })

  for (const op of ordered) {
    const logged = await prisma.syncOperationLog.findUnique({
      where: { opId: op.opId },
      select: { serverId: true },
    })
    if (logged) {
      results.push({
        opId: op.opId,
        status: "applied",
        serverId: logged.serverId ?? undefined,
      })
      if (logged.serverId) idMap.set(op.opId, logged.serverId)
      continue
    }

    try {
      const result = await applyOperation(userId, op, idMap)
      results.push(result)
      if (result.status === "applied") {
        await prisma.syncOperationLog.create({
          data: {
            opId: op.opId,
            deviceId,
            serverId: result.serverId ?? null,
          },
        })
        if (result.serverId) idMap.set(op.opId, result.serverId)
      }
    } catch (err) {
      results.push({
        opId: op.opId,
        status: "rejected",
        reason: err instanceof Error ? err.message : "unknown",
      })
    }
  }

  await prisma.syncDevice.update({
    where: { id: deviceId },
    data: { lastPushedAt: new Date(serverTime) },
  })

  return { serverTime, results }
}

async function applyOperation(
  userId: string,
  op: SyncPushOperation,
  idMap: Map<string, string>
): Promise<PushOpResult> {
  if (!isSyncEntity(op.entity)) {
    return { opId: op.opId, status: "rejected", reason: "unknown_entity" }
  }
  const config = SYNC_ENTITIES[op.entity]
  const delegate = config.delegate

  const data = resolveParentRefs(op, config.parentRef?.foreignKey, idMap)

  if (op.op === "delete") {
    if (!op.serverId) {
      return { opId: op.opId, status: "rejected", reason: "missing_server_id" }
    }
    const existing = (await delegate.findUnique({
      where: { id: op.serverId },
    })) as RowWithTombstone | null
    if (!existing) return { opId: op.opId, status: "applied" }
    if (!(await isOwnedByUser(op.entity, existing, userId))) {
      return { opId: op.opId, status: "rejected", reason: "forbidden" }
    }
    if (existing.updatedAt.getTime() > op.clientUpdatedAt) {
      return {
        opId: op.opId,
        status: "conflict",
        reason: "server_newer",
        serverVersion: existing,
      }
    }
    const updated = (await delegate.update({
      where: { id: op.serverId },
      data: { deletedAt: new Date() },
    })) as RowWithTombstone
    return {
      opId: op.opId,
      status: "applied",
      serverId: updated.id,
      serverUpdatedAt: updated.updatedAt.getTime(),
    }
  }

  // op.op === "upsert"
  if (op.serverId) {
    const existing = (await delegate.findUnique({
      where: { id: op.serverId },
    })) as RowWithTombstone | null

    if (existing) {
      if (!(await isOwnedByUser(op.entity, existing, userId))) {
        return { opId: op.opId, status: "rejected", reason: "forbidden" }
      }
      if (existing.deletedAt) {
        return {
          opId: op.opId,
          status: "conflict",
          reason: "deleted_on_server",
          serverVersion: existing,
        }
      }
      if (existing.updatedAt.getTime() > op.clientUpdatedAt) {
        return {
          opId: op.opId,
          status: "conflict",
          reason: "server_newer",
          serverVersion: existing,
        }
      }
      const updated = (await delegate.update({
        where: { id: op.serverId },
        data: sanitizeData(data),
      })) as RowWithTombstone
      return {
        opId: op.opId,
        status: "applied",
        serverId: updated.id,
        serverUpdatedAt: updated.updatedAt.getTime(),
      }
    }
  }

  const createData = {
    ...sanitizeData(data),
    ...(config.userScoped ? { userId } : {}),
  }

  // Nested entities must have their FK resolved at this point.
  if (config.parentRef && !(config.parentRef.foreignKey in createData)) {
    return {
      opId: op.opId,
      status: "rejected",
      reason: `missing_${config.parentRef.foreignKey}`,
    }
  }

  const created = (await delegate.create({ data: createData })) as RowWithTombstone
  return {
    opId: op.opId,
    status: "applied",
    serverId: created.id,
    serverUpdatedAt: created.updatedAt.getTime(),
  }
}

function resolveParentRefs(
  op: SyncPushOperation,
  foreignKey: string | undefined,
  idMap: Map<string, string>
): Record<string, unknown> {
  const data = { ...(op.data ?? {}) }
  if (op.parentRef && foreignKey) {
    const resolved = idMap.get(op.parentRef.opId)
    if (resolved) {
      data[foreignKey] = resolved
    }
  }
  return data
}

function sanitizeData(data: Record<string, unknown>): Record<string, unknown> {
  const clean = { ...data }
  delete clean.userId
  delete clean.id
  delete clean.createdAt
  delete clean.updatedAt
  delete clean.deletedAt
  return clean
}

/**
 * Verifica que la fila que estamos a punto de mutar pertenece al usuario.
 * Para user-scoped: row.userId === userId.
 * Para nested: consultar la cadena de parents hasta encontrar el userId raíz.
 */
async function isOwnedByUser(
  entity: SyncEntityName,
  row: RowWithTombstone & { userId?: string; workoutId?: string; exerciseId?: string; mealId?: string },
  userId: string
): Promise<boolean> {
  const config = SYNC_ENTITIES[entity]
  if (config.userScoped) {
    return row.userId === userId
  }
  if (entity === "cardio_session" || entity === "exercise") {
    if (!row.workoutId) return false
    const parent = await prisma.workout.findUnique({
      where: { id: row.workoutId },
      select: { userId: true },
    })
    return parent?.userId === userId
  }
  if (entity === "exercise_set") {
    if (!row.exerciseId) return false
    const parent = await prisma.exercise.findUnique({
      where: { id: row.exerciseId },
      select: { workout: { select: { userId: true } } },
    })
    return parent?.workout?.userId === userId
  }
  if (entity === "food_item") {
    if (!row.mealId) return false
    const parent = await prisma.meal.findUnique({
      where: { id: row.mealId },
      select: { userId: true },
    })
    return parent?.userId === userId
  }
  return false
}
