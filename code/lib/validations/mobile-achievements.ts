import { z } from "zod"

export const UpdateNotifiedRequest = z.object({
  notified: z.literal(true),
})
export type UpdateNotifiedRequest = z.infer<typeof UpdateNotifiedRequest>
