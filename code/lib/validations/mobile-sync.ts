import { z } from "zod"

export const SyncCursor = z.object({
  updatedAt: z.number().int(),
  id: z.string(),
})
export type SyncCursor = z.infer<typeof SyncCursor>

export const SyncPullRequest = z.object({
  deviceId: z.string().uuid(),
  since: z.number().int().min(0).default(0),
  entities: z.array(z.string()).min(1),
  cursors: z.record(z.string(), SyncCursor).optional().default({}),
  pageSize: z.number().int().min(1).max(1000).default(500),
})
export type SyncPullRequest = z.infer<typeof SyncPullRequest>

export const SyncPushOperation = z.object({
  opId: z.string().uuid(),
  entity: z.string(),
  op: z.enum(["upsert", "delete"]),
  localId: z.string(),
  serverId: z.string().nullable().optional(),
  parentRef: z
    .object({ entity: z.string(), opId: z.string().uuid() })
    .optional(),
  clientUpdatedAt: z.number().int(),
  data: z.record(z.string(), z.any()).optional(),
})
export type SyncPushOperation = z.infer<typeof SyncPushOperation>

export const SyncPushRequest = z.object({
  deviceId: z.string().uuid(),
  clientTime: z.number().int(),
  operations: z.array(SyncPushOperation).min(1).max(500),
})
export type SyncPushRequest = z.infer<typeof SyncPushRequest>
