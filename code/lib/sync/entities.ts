import { prisma } from "@/lib/db/prisma"

export type SyncEntityName =
  | "workout"
  | "cardio_session"
  | "exercise"
  | "exercise_set"
  | "meal"
  | "food_item"
  | "nutrition_goal"
  | "financial_account"
  | "credit_card"
  | "transaction"
  | "budget"
  | "family_member"
  | "time_log"
  | "event"
  | "reminder"
  | "body_measurement"

type PrismaDelegate = {
  findMany: (args: unknown) => Promise<unknown[]>
  findUnique: (args: unknown) => Promise<unknown>
  create: (args: unknown) => Promise<unknown>
  update: (args: unknown) => Promise<unknown>
}

export interface ParentRefConfig {
  /** Campo FK en la tabla hija (p. ej. "workoutId") */
  foreignKey: string
  /** Nombre de la entidad padre */
  parentEntity: SyncEntityName
  /** Where clause nested para scoping por userId del root */
  scope: (userId: string) => Record<string, unknown>
}

export interface SyncEntityConfig {
  name: SyncEntityName
  delegate: PrismaDelegate
  userScoped: boolean
  parentRef?: ParentRefConfig
  /** Orden de dependencia: parents antes que children */
  order: number
}

export const SYNC_ENTITIES: Record<SyncEntityName, SyncEntityConfig> = {
  workout: {
    name: "workout",
    delegate: prisma.workout as unknown as PrismaDelegate,
    userScoped: true,
    order: 1,
  },
  cardio_session: {
    name: "cardio_session",
    delegate: prisma.cardioSession as unknown as PrismaDelegate,
    userScoped: false,
    parentRef: {
      foreignKey: "workoutId",
      parentEntity: "workout",
      scope: (userId) => ({ workout: { userId } }),
    },
    order: 2,
  },
  exercise: {
    name: "exercise",
    delegate: prisma.exercise as unknown as PrismaDelegate,
    userScoped: false,
    parentRef: {
      foreignKey: "workoutId",
      parentEntity: "workout",
      scope: (userId) => ({ workout: { userId } }),
    },
    order: 2,
  },
  exercise_set: {
    name: "exercise_set",
    delegate: prisma.exerciseSet as unknown as PrismaDelegate,
    userScoped: false,
    parentRef: {
      foreignKey: "exerciseId",
      parentEntity: "exercise",
      scope: (userId) => ({ exercise: { workout: { userId } } }),
    },
    order: 3,
  },
  meal: {
    name: "meal",
    delegate: prisma.meal as unknown as PrismaDelegate,
    userScoped: true,
    order: 1,
  },
  food_item: {
    name: "food_item",
    delegate: prisma.foodItem as unknown as PrismaDelegate,
    userScoped: false,
    parentRef: {
      foreignKey: "mealId",
      parentEntity: "meal",
      scope: (userId) => ({ meal: { userId } }),
    },
    order: 2,
  },
  nutrition_goal: {
    name: "nutrition_goal",
    delegate: prisma.nutritionGoal as unknown as PrismaDelegate,
    userScoped: true,
    order: 1,
  },
  financial_account: {
    name: "financial_account",
    delegate: prisma.financialAccount as unknown as PrismaDelegate,
    userScoped: true,
    order: 1,
  },
  credit_card: {
    name: "credit_card",
    delegate: prisma.creditCard as unknown as PrismaDelegate,
    userScoped: true,
    order: 1,
  },
  transaction: {
    name: "transaction",
    delegate: prisma.transaction as unknown as PrismaDelegate,
    userScoped: true,
    order: 2,
  },
  budget: {
    name: "budget",
    delegate: prisma.budget as unknown as PrismaDelegate,
    userScoped: true,
    order: 1,
  },
  family_member: {
    name: "family_member",
    delegate: prisma.familyMember as unknown as PrismaDelegate,
    userScoped: true,
    order: 1,
  },
  time_log: {
    name: "time_log",
    delegate: prisma.timeLog as unknown as PrismaDelegate,
    userScoped: true,
    order: 2,
  },
  event: {
    name: "event",
    delegate: prisma.event as unknown as PrismaDelegate,
    userScoped: true,
    order: 2,
  },
  reminder: {
    name: "reminder",
    delegate: prisma.reminder as unknown as PrismaDelegate,
    userScoped: true,
    order: 1,
  },
  body_measurement: {
    name: "body_measurement",
    delegate: prisma.bodyMeasurement as unknown as PrismaDelegate,
    userScoped: true,
    order: 1,
  },
}

export const SYNC_ENTITY_ORDER: SyncEntityName[] = Object.values(SYNC_ENTITIES)
  .sort((a, b) => a.order - b.order)
  .map((e) => e.name)

export function isSyncEntity(name: string): name is SyncEntityName {
  return name in SYNC_ENTITIES
}
