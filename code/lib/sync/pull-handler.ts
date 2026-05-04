import { prisma } from "@/lib/db/prisma"
import { SYNC_ENTITIES, isSyncEntity, type SyncEntityName } from "./entities"
import type { SyncPullRequest } from "@/lib/validations/mobile-sync"

export interface PullBucket {
  upserts: unknown[]
  deletes: string[]
  nextCursor: { updatedAt: number; id: string } | null
  hasMore: boolean
}

export interface PullResult {
  serverTime: number
  entities: Record<string, PullBucket>
}

interface Row {
  id: string
  updatedAt: Date
  deletedAt?: Date | null
}

export async function handlePull(
  userId: string,
  req: SyncPullRequest
): Promise<PullResult> {
  const serverTime = Date.now()
  const result: PullResult = { serverTime, entities: {} }

  for (const entityName of req.entities) {
    if (!isSyncEntity(entityName)) continue
    const config = SYNC_ENTITIES[entityName as SyncEntityName]

    const cursor = req.cursors[entityName]
    const since = cursor?.updatedAt ?? req.since

    const scope: Record<string, unknown> = config.userScoped
      ? { userId }
      : config.parentRef!.scope(userId)

    const where = {
      ...scope,
      OR: [
        { updatedAt: { gt: new Date(since) } },
        { deletedAt: { gt: new Date(since) } },
      ],
    }

    const rows = (await config.delegate.findMany({
      where,
      orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
      take: req.pageSize + 1,
    })) as Row[]

    const hasMore = rows.length > req.pageSize
    const page = hasMore ? rows.slice(0, req.pageSize) : rows

    const upserts: unknown[] = []
    const deletes: string[] = []
    for (const row of page) {
      if (row.deletedAt) {
        deletes.push(row.id)
      } else {
        upserts.push(row)
      }
    }

    const last = page[page.length - 1]
    const nextCursor = last
      ? { updatedAt: last.updatedAt.getTime(), id: last.id }
      : null

    result.entities[entityName] = { upserts, deletes, nextCursor, hasMore }
  }

  await prisma.syncDevice.update({
    where: { id: req.deviceId },
    data: { lastSyncAt: new Date(serverTime) },
  })

  return result
}
