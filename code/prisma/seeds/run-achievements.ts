/**
 * Standalone runner — seeds only the achievements catalog without touching
 * other catalog tables. Exists because the orchestrator deletes catalog rows
 * (which fail when referenced by existing transactions in prod-like DBs).
 */
import { PrismaClient } from '@prisma/client'
import { seedAchievements } from './achievements'

async function run() {
  const prisma = new PrismaClient()
  try {
    await seedAchievements(prisma)
    const total = await prisma.achievement.count()
    console.log(`Total achievements in DB: ${total}`)
  } finally {
    await prisma.$disconnect()
  }
}

run().catch((e) => {
  console.error(e)
  process.exit(1)
})
