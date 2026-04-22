import { z } from "zod"

export const MobileLoginRequest = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  deviceId: z.string().uuid(),
  deviceName: z.string().min(1).max(100).optional(),
  platform: z.enum(["android", "ios"]),
  appVersion: z.string().min(1).max(20),
  userAgent: z.string().max(500).optional(),
})
export type MobileLoginRequest = z.infer<typeof MobileLoginRequest>

export const MobileRefreshRequest = z.object({
  refreshToken: z.string().min(1),
})
export type MobileRefreshRequest = z.infer<typeof MobileRefreshRequest>

export const MobileLoginResponse = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  accessTokenExpiresAt: z.number().int(),
  refreshTokenExpiresAt: z.number().int(),
  user: z.object({
    id: z.string(),
    email: z.string().email(),
    name: z.string().nullable(),
    role: z.string(),
  }),
  device: z.object({
    id: z.string().uuid(),
    registeredAt: z.number().int(),
  }),
})
export type MobileLoginResponse = z.infer<typeof MobileLoginResponse>
