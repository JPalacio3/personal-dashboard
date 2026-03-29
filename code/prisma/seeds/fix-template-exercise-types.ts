/**
 * Fix Template Exercise Types
 *
 * Script para:
 * 1. Crear los nuevos exercise catalog items que faltan
 * 2. Actualizar los WorkoutTemplateExercise existentes que tienen exerciseTypeId = null
 *
 * Ejecutar: npx ts-node --compiler-options '{"module":"CommonJS"}' prisma/seeds/fix-template-exercise-types.ts
 */

import { PrismaClient } from '@prisma/client'
import { seedGymCatalogItems } from './catalog-items-gym'

const prisma = new PrismaClient()

// Mapeo: nota del ejercicio → slug del catalog item
const EXERCISE_NOTE_TO_SLUG: Record<string, string> = {
  'Calentamiento: Rotación Externa con Banda (series submaximales)': 'external-rotation',
  'Patada de Tríceps con Mancuerna (por brazo)': 'tricep-kickbacks',
  'Empuje Abajo con Brazos Rectos (Pullover en polea)': 'straight-arm-pulldown',
  'Pullover con Mancuerna de Una y Media Repetición': 'pullover',
  'Calentamiento: Hiperextensión Inversa (activación sin fatiga)': 'reverse-hyperextension',
  'Face Pulls con cuerda en polea alta': 'face-pulls',
  'Calentamiento: Separación con Banda (series submaximales)': 'band-pull-aparts',
  'Calentamiento: Preparador de Jalones a la Cara (2 series deliberadas)': 'face-pulls',
  'Jalón Alto con Mancuernas': 'high-pulls',
  'Remo Invertido': 'inverted-rows',
  'Empuje de Cadera (Hip Thrust) con Barra': 'hip-thrust',
}

async function main() {
  console.log('🔧 Fix Template Exercise Types\n')

  // Step 1: Run gym catalog seed (upsert mode - safe to re-run)
  console.log('📦 Step 1: Upserting gym catalog items...\n')
  await seedGymCatalogItems()

  // Step 2: Find and update template exercises with null exerciseTypeId
  console.log('\n📦 Step 2: Updating template exercises with null exerciseTypeId...\n')

  const nullExercises = await prisma.workoutTemplateExercise.findMany({
    where: { exerciseTypeId: null },
    include: {
      template: { select: { name: true } }
    }
  })

  console.log(`Found ${nullExercises.length} exercises with exerciseTypeId = null\n`)

  let updated = 0
  let skipped = 0

  for (const exercise of nullExercises) {
    const notes = exercise.notes?.trim() || ''
    const slug = EXERCISE_NOTE_TO_SLUG[notes]

    if (!slug) {
      console.log(`  ⚠️  No mapping for: "${notes}" (template: ${exercise.template.name})`)
      skipped++
      continue
    }

    // Find the catalog item by slug
    const catalogItem = await prisma.catalogItem.findFirst({
      where: { catalogType: 'exercise_category', slug, isSystem: true }
    })

    if (!catalogItem) {
      console.log(`  ❌ Catalog item not found for slug: ${slug} (note: "${notes}")`)
      skipped++
      continue
    }

    // Update the template exercise
    await prisma.workoutTemplateExercise.update({
      where: { id: exercise.id },
      data: { exerciseTypeId: catalogItem.id }
    })

    console.log(`  ✅ Updated: "${notes}" → ${catalogItem.name} (${slug})`)
    updated++
  }

  console.log(`\n📊 Summary:`)
  console.log(`   Updated: ${updated}`)
  console.log(`   Skipped: ${skipped}`)
  console.log(`   Total processed: ${nullExercises.length}`)
}

main()
  .then(() => {
    console.log('\n✅ Fix completed successfully')
    process.exit(0)
  })
  .catch((error) => {
    console.error('\n❌ Fix failed:', error)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
