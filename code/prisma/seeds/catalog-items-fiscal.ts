/**
 * Seed: Categorías de Deducción Fiscal
 * catalogType: 'fiscal_deduction_category'
 *
 * metadata JSON incluye:
 *   - capType: 'fixed' | 'umas' | 'income_pct' | 'salary_pct' | 'tuition' | null
 *   - capValue: number | null
 *   - regimes: string[] (regímenes aplicables, vacío = personal/todos)
 *   - exempt: boolean (si aplica exención fiscal)
 */

import { PrismaClient } from "@prisma/client"

const prisma = new PrismaClient()

interface FiscalCatalogSeed {
  name: string
  slug: string
  description?: string
  icon?: string
  sortOrder: number
  metadata: {
    capType?: string
    capValue?: number
    regimes: string[]
    exempt?: boolean
    tuitionLevel?: string
  }
}

const PERSONAL_DEDUCTIONS: FiscalCatalogSeed[] = [
  {
    name: "Gastos Médicos",
    slug: "gastos-medicos",
    description: "Honorarios médicos, dentales, psicológicos y hospitalarios",
    icon: "🏥",
    sortOrder: 1,
    metadata: { regimes: [] },
  },
  {
    name: "Lentes Ópticos",
    slug: "lentes-opticos",
    description: "Lentes ópticos graduados (tope $2,500 por persona)",
    icon: "👓",
    sortOrder: 2,
    metadata: { capType: "fixed", capValue: 2500, regimes: [] },
  },
  {
    name: "Seguros de Gastos Médicos",
    slug: "seguros-gastos-medicos",
    description: "Primas de seguros de gastos médicos mayores",
    icon: "🛡️",
    sortOrder: 3,
    metadata: { regimes: [] },
  },
  {
    name: "Ahorro para el Retiro",
    slug: "ahorro-retiro",
    description: "Aportaciones complementarias de retiro (tope $152,000)",
    icon: "🏦",
    sortOrder: 4,
    metadata: { capType: "fixed", capValue: 152000, regimes: [], exempt: true },
  },
  {
    name: "Gastos Funerarios",
    slug: "gastos-funerarios",
    description: "Gastos funerarios (tope 1 UMA anual)",
    icon: "⚱️",
    sortOrder: 5,
    metadata: { capType: "umas", capValue: 1, regimes: [] },
  },
  {
    name: "Intereses Hipotecarios",
    slug: "intereses-hipotecarios",
    description: "Intereses reales de créditos hipotecarios para casa habitación",
    icon: "🏠",
    sortOrder: 6,
    metadata: { regimes: [] },
  },
  {
    name: "Colegiaturas - Preescolar",
    slug: "colegiaturas-preescolar",
    description: "Colegiaturas nivel preescolar (tope $14,200)",
    icon: "🎒",
    sortOrder: 7,
    metadata: { capType: "tuition", regimes: [], tuitionLevel: "preescolar" },
  },
  {
    name: "Colegiaturas - Primaria",
    slug: "colegiaturas-primaria",
    description: "Colegiaturas nivel primaria (tope $12,900)",
    icon: "📚",
    sortOrder: 8,
    metadata: { capType: "tuition", regimes: [], tuitionLevel: "primaria" },
  },
  {
    name: "Colegiaturas - Secundaria",
    slug: "colegiaturas-secundaria",
    description: "Colegiaturas nivel secundaria (tope $19,900)",
    icon: "📖",
    sortOrder: 9,
    metadata: { capType: "tuition", regimes: [], tuitionLevel: "secundaria" },
  },
  {
    name: "Colegiaturas - Profesional Técnico",
    slug: "colegiaturas-prof-tecnico",
    description: "Colegiaturas nivel profesional técnico (tope $17,100)",
    icon: "🔧",
    sortOrder: 10,
    metadata: { capType: "tuition", regimes: [], tuitionLevel: "prof-tecnico" },
  },
  {
    name: "Colegiaturas - Bachillerato",
    slug: "colegiaturas-bachillerato",
    description: "Colegiaturas nivel bachillerato (tope $24,500)",
    icon: "🎓",
    sortOrder: 11,
    metadata: { capType: "tuition", regimes: [], tuitionLevel: "bachillerato" },
  },
  {
    name: "Donativos",
    slug: "donativos",
    description: "Donativos a donatarias autorizadas (tope 7% de ingresos)",
    icon: "❤️",
    sortOrder: 12,
    metadata: { capType: "income_pct", capValue: 0.07, regimes: [], exempt: true },
  },
  {
    name: "Transporte Escolar",
    slug: "transporte-escolar",
    description: "Transporte escolar obligatorio",
    icon: "🚌",
    sortOrder: 13,
    metadata: { regimes: [] },
  },
  {
    name: "Impuestos Locales sobre Salarios",
    slug: "impuestos-locales-salario",
    description: "Impuestos locales sobre salarios (tope 5% del salario, solo R605)",
    icon: "🏛️",
    sortOrder: 14,
    metadata: { capType: "salary_pct", capValue: 0.05, regimes: ["R605_SUELDOS"] },
  },
]

const R612_DEDUCTIONS: FiscalCatalogSeed[] = [
  {
    name: "Sueldos y Salarios de Empleados",
    slug: "sueldos-empleados",
    icon: "👥",
    sortOrder: 20,
    metadata: { regimes: ["R612_EMPRESARIAL"] },
  },
  {
    name: "Cuotas IMSS",
    slug: "cuotas-imss",
    icon: "🏥",
    sortOrder: 21,
    metadata: { regimes: ["R612_EMPRESARIAL"] },
  },
  {
    name: "Renta de Local",
    slug: "renta-local",
    icon: "🏢",
    sortOrder: 22,
    metadata: { regimes: ["R612_EMPRESARIAL"] },
  },
  {
    name: "Servicios Operativos",
    slug: "servicios-operativos",
    icon: "⚙️",
    sortOrder: 23,
    metadata: { regimes: ["R612_EMPRESARIAL"] },
  },
  {
    name: "Papelería y Materiales",
    slug: "papeleria",
    icon: "📝",
    sortOrder: 24,
    metadata: { regimes: ["R612_EMPRESARIAL"] },
  },
  {
    name: "Activo Fijo",
    slug: "activo-fijo",
    icon: "🖥️",
    sortOrder: 25,
    metadata: { regimes: ["R612_EMPRESARIAL"] },
  },
  {
    name: "Combustible",
    slug: "combustible",
    icon: "⛽",
    sortOrder: 26,
    metadata: { regimes: ["R612_EMPRESARIAL"] },
  },
  {
    name: "Depreciación",
    slug: "depreciacion",
    icon: "📉",
    sortOrder: 27,
    metadata: { regimes: ["R612_EMPRESARIAL"] },
  },
]

const R606_DEDUCTIONS: FiscalCatalogSeed[] = [
  {
    name: "Mantenimiento de Inmueble",
    slug: "mantenimiento-inmueble",
    icon: "🔨",
    sortOrder: 30,
    metadata: { regimes: ["R606_ARRENDAMIENTO"] },
  },
  {
    name: "Predial",
    slug: "predial",
    icon: "🏛️",
    sortOrder: 31,
    metadata: { regimes: ["R606_ARRENDAMIENTO"] },
  },
  {
    name: "Seguros de Inmueble",
    slug: "seguros-inmueble",
    icon: "🛡️",
    sortOrder: 32,
    metadata: { regimes: ["R606_ARRENDAMIENTO"] },
  },
  {
    name: "Intereses de Crédito Inmobiliario",
    slug: "intereses-credito-inmueble",
    icon: "🏠",
    sortOrder: 33,
    metadata: { regimes: ["R606_ARRENDAMIENTO"] },
  },
  {
    name: "Comisiones Inmobiliarias",
    slug: "comisiones-inmobiliaria",
    icon: "🤝",
    sortOrder: 34,
    metadata: { regimes: ["R606_ARRENDAMIENTO"] },
  },
]

const R607_DEDUCTIONS: FiscalCatalogSeed[] = [
  {
    name: "Costo de Adquisición",
    slug: "costo-adquisicion",
    icon: "💰",
    sortOrder: 40,
    metadata: { regimes: ["R607_ENAJENACION"] },
  },
  {
    name: "Mejoras y Construcciones",
    slug: "mejoras-construcciones",
    icon: "🏗️",
    sortOrder: 41,
    metadata: { regimes: ["R607_ENAJENACION"] },
  },
  {
    name: "Gastos Notariales",
    slug: "gastos-notariales",
    icon: "📜",
    sortOrder: 42,
    metadata: { regimes: ["R607_ENAJENACION"] },
  },
  {
    name: "Comisiones de Venta",
    slug: "comisiones-venta",
    icon: "🏷️",
    sortOrder: 43,
    metadata: { regimes: ["R607_ENAJENACION"] },
  },
  {
    name: "Avalúos",
    slug: "avaluos",
    icon: "📋",
    sortOrder: 44,
    metadata: { regimes: ["R607_ENAJENACION"] },
  },
]

const ALL_DEDUCTIONS = [
  ...PERSONAL_DEDUCTIONS,
  ...R612_DEDUCTIONS,
  ...R606_DEDUCTIONS,
  ...R607_DEDUCTIONS,
]

export async function seedFiscalCatalogItems() {
  console.log("🌱 Seeding Fiscal deduction categories...")

  for (const item of ALL_DEDUCTIONS) {
    // Find existing system item by catalogType + slug + userId IS NULL
    const existing = await prisma.catalogItem.findFirst({
      where: {
        catalogType: "fiscal_deduction_category",
        slug: item.slug,
        userId: null,
        isSystem: true,
      },
    })

    if (existing) {
      await prisma.catalogItem.update({
        where: { id: existing.id },
        data: {
          name: item.name,
          description: item.description,
          icon: item.icon,
          sortOrder: item.sortOrder,
          metadata: item.metadata,
          isActive: true,
        },
      })
    } else {
      await prisma.catalogItem.create({
        data: {
          catalogType: "fiscal_deduction_category",
          name: item.name,
          slug: item.slug,
          description: item.description,
          icon: item.icon,
          sortOrder: item.sortOrder,
          metadata: item.metadata,
          isSystem: true,
          level: 0,
          isActive: true,
        },
      })
    }
  }

  console.log(`✅ Fiscal catalog seeded (${ALL_DEDUCTIONS.length} categories)`)
}
