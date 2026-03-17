"use client"

interface FiscalYearSelectorProps {
  currentYear: number
  onChange: (year: number) => void
}

export default function FiscalYearSelector({ currentYear, onChange }: FiscalYearSelectorProps) {
  return (
    <select
      value={currentYear}
      onChange={(e) => onChange(Number(e.target.value))}
      className="rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-1.5 text-sm font-medium text-gray-900 dark:text-white"
    >
      {[2024, 2025, 2026, 2027, 2028, 2029, 2030].map((y) => (
        <option key={y} value={y}>{y}</option>
      ))}
    </select>
  )
}
