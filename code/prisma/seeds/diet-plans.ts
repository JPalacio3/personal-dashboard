/**
 * Diet plan templates seed (D3).
 *
 * Idempotent — re-running updates rows by `plan` (which is @unique). Sample
 * meals are illustrative, not prescriptive; the UI may add provenance notes.
 */

import { PrismaClient, DietPlan } from "@prisma/client"

interface DietPlanSeed {
  plan: DietPlan
  name: string
  description: string
  dailyCalories: number
  proteinPercent: number
  carbsPercent: number
  fatsPercent: number
  sampleMeals: Array<{ mealType: string; name: string; items: string[] }>
  sortOrder: number
}

const PLANS: DietPlanSeed[] = [
  {
    plan: "BALANCED",
    name: "Balanceado",
    description:
      "Reparto equilibrado de macros (30/40/30). Buen punto de partida si no tienes un objetivo específico.",
    dailyCalories: 2000,
    proteinPercent: 30,
    carbsPercent: 40,
    fatsPercent: 30,
    sortOrder: 1,
    sampleMeals: [
      { mealType: "BREAKFAST", name: "Avena con frutas", items: ["50g avena", "1 plátano", "1 cda almendras"] },
      { mealType: "LUNCH", name: "Pollo con arroz y verduras", items: ["180g pollo", "150g arroz", "200g brócoli"] },
      { mealType: "DINNER", name: "Salmón con quinoa", items: ["150g salmón", "100g quinoa", "ensalada"] },
    ],
  },
  {
    plan: "KETO",
    name: "Keto",
    description:
      "Muy bajo en carbohidratos (<10%) y alto en grasas. Cetosis nutricional para pérdida de grasa o claridad mental.",
    dailyCalories: 2000,
    proteinPercent: 25,
    carbsPercent: 5,
    fatsPercent: 70,
    sortOrder: 2,
    sampleMeals: [
      { mealType: "BREAKFAST", name: "Huevos con aguacate", items: ["3 huevos", "1/2 aguacate", "tocino"] },
      { mealType: "LUNCH", name: "Bowl de salmón con vegetales bajos en carbos", items: ["180g salmón", "espinacas", "1 cda aceite oliva"] },
      { mealType: "DINNER", name: "Bistec con coliflor", items: ["200g res", "200g coliflor", "mantequilla"] },
    ],
  },
  {
    plan: "MEDITERRANEAN",
    name: "Mediterránea",
    description:
      "Aceite de oliva, pescado, vegetales y granos enteros. Patrón asociado a longevidad y salud cardiovascular.",
    dailyCalories: 2000,
    proteinPercent: 20,
    carbsPercent: 50,
    fatsPercent: 30,
    sortOrder: 3,
    sampleMeals: [
      { mealType: "BREAKFAST", name: "Yogur griego con miel y nueces", items: ["200g yogur griego", "1 cda miel", "30g nueces"] },
      { mealType: "LUNCH", name: "Ensalada griega con pollo", items: ["120g pollo", "vegetales", "queso feta", "aceite oliva"] },
      { mealType: "DINNER", name: "Pasta integral con sardinas", items: ["80g pasta integral", "100g sardinas", "tomate"] },
    ],
  },
  {
    plan: "HIGH_PROTEIN",
    name: "Alta proteína",
    description:
      "Para hipertrofia y recomposición. ≥40% calorías de proteína, ideal con entrenamiento de fuerza frecuente.",
    dailyCalories: 2200,
    proteinPercent: 40,
    carbsPercent: 35,
    fatsPercent: 25,
    sortOrder: 4,
    sampleMeals: [
      { mealType: "BREAKFAST", name: "Tortilla de claras con avena", items: ["6 claras", "50g avena", "fruta"] },
      { mealType: "LUNCH", name: "Pollo + arroz + brócoli", items: ["220g pollo", "120g arroz", "200g brócoli"] },
      { mealType: "DINNER", name: "Atún con batata", items: ["200g atún fresco", "150g batata", "ensalada"] },
    ],
  },
  {
    plan: "LOW_CARB",
    name: "Bajo en carbohidratos",
    description:
      "Reduce carbos sin entrar a cetosis estricta. Útil para sensibilidad insulínica o fases de definición.",
    dailyCalories: 2000,
    proteinPercent: 35,
    carbsPercent: 20,
    fatsPercent: 45,
    sortOrder: 5,
    sampleMeals: [
      { mealType: "BREAKFAST", name: "Huevos revueltos con espinaca", items: ["3 huevos", "100g espinaca", "queso"] },
      { mealType: "LUNCH", name: "Ensalada de pollo y aguacate", items: ["180g pollo", "1/2 aguacate", "vegetales"] },
      { mealType: "DINNER", name: "Pescado al horno con verduras", items: ["180g pescado blanco", "verduras asadas"] },
    ],
  },
  {
    plan: "VEGAN",
    name: "Vegano",
    description: "100% vegetal. Cuida la proteína (legumbres, tofu, seitán) y suplementa B12.",
    dailyCalories: 2000,
    proteinPercent: 20,
    carbsPercent: 55,
    fatsPercent: 25,
    sortOrder: 6,
    sampleMeals: [
      { mealType: "BREAKFAST", name: "Tofu scramble con tortilla integral", items: ["150g tofu", "1 tortilla integral", "vegetales"] },
      { mealType: "LUNCH", name: "Bowl de quinoa con garbanzos", items: ["100g quinoa", "150g garbanzos", "verduras"] },
      { mealType: "DINNER", name: "Curry de lentejas con arroz", items: ["180g lentejas cocidas", "120g arroz", "leche de coco"] },
    ],
  },
  {
    plan: "VEGETARIAN",
    name: "Vegetariano",
    description: "Sin carne ni pescado, permite huevos y lácteos. Buen balance proteico con fuentes lácteas.",
    dailyCalories: 2000,
    proteinPercent: 22,
    carbsPercent: 53,
    fatsPercent: 25,
    sortOrder: 7,
    sampleMeals: [
      { mealType: "BREAKFAST", name: "Yogur con granola y fruta", items: ["200g yogur", "60g granola", "fruta"] },
      { mealType: "LUNCH", name: "Pasta con queso y verduras", items: ["100g pasta", "queso", "vegetales"] },
      { mealType: "DINNER", name: "Tortilla española con ensalada", items: ["3 huevos", "100g papa", "ensalada"] },
    ],
  },
]

export async function seedDietPlans(prisma: PrismaClient): Promise<void> {
  console.log("🌱 Seeding diet plan templates...")
  for (const seed of PLANS) {
    await prisma.dietPlanTemplate.upsert({
      where: { plan: seed.plan },
      create: {
        plan: seed.plan,
        name: seed.name,
        description: seed.description,
        dailyCalories: seed.dailyCalories,
        proteinPercent: seed.proteinPercent,
        carbsPercent: seed.carbsPercent,
        fatsPercent: seed.fatsPercent,
        sampleMeals: seed.sampleMeals,
        sortOrder: seed.sortOrder,
      },
      update: {
        name: seed.name,
        description: seed.description,
        dailyCalories: seed.dailyCalories,
        proteinPercent: seed.proteinPercent,
        carbsPercent: seed.carbsPercent,
        fatsPercent: seed.fatsPercent,
        sampleMeals: seed.sampleMeals,
        sortOrder: seed.sortOrder,
      },
    })
  }
  const count = await prisma.dietPlanTemplate.count()
  console.log(`   ✅ ${count} diet plan templates ready`)
}
