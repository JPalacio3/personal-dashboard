"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  ArrowsRightLeftIcon,
  WalletIcon,
  CreditCardIcon,
  ChartBarIcon,
  LinkIcon,
  CalculatorIcon,
  ReceiptPercentIcon,
  CalendarDaysIcon,
  BanknotesIcon,
} from "@heroicons/react/24/outline"

interface FinanceModeTabsProps {
  accountCount?: number
  cardCount?: number
  walletCount?: number
  billCount?: number
  installmentCount?: number
}

const tabs = [
  { href: "/dashboard/finance/calendar", label: "Calendario", icon: CalendarDaysIcon },
  { href: "/dashboard/finance", label: "Transacciones", icon: ArrowsRightLeftIcon },
  { href: "/dashboard/finance/bills", label: "Bills", countKey: "billCount" as const, icon: ReceiptPercentIcon },
  { href: "/dashboard/finance/debts", label: "Deudas", countKey: "installmentCount" as const, icon: BanknotesIcon },
  { href: "/dashboard/finance/accounts", label: "Cuentas", countKey: "accountCount" as const, icon: WalletIcon },
  { href: "/dashboard/finance/cards", label: "Tarjetas", countKey: "cardCount" as const, icon: CreditCardIcon },
  { href: "/dashboard/finance/progress", label: "Progreso", icon: ChartBarIcon },
  { href: "/dashboard/finance/onchain", label: "On-Chain", countKey: "walletCount" as const, icon: LinkIcon },
  { href: "/dashboard/finance/fiscal", label: "Fiscal", icon: CalculatorIcon },
]

export default function FinanceModeTabs({
  accountCount,
  cardCount,
  walletCount,
  billCount,
  installmentCount,
}: FinanceModeTabsProps) {
  const pathname = usePathname()

  const counts: Record<string, number | undefined> = {
    accountCount,
    cardCount,
    walletCount,
    billCount,
    installmentCount,
  }

  return (
    <div className="flex overflow-x-auto scrollbar-hide gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1 mb-6">
      {tabs.map((tab) => {
        const isActive = tab.href === "/dashboard/finance"
          ? pathname === "/dashboard/finance"
          : pathname.startsWith(tab.href)
        const count = tab.countKey ? counts[tab.countKey] : undefined
        const Icon = tab.icon

        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium whitespace-nowrap transition-colors ${
              isActive
                ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm"
                : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
            }`}
          >
            <Icon className="w-5 h-5" />
            {tab.label}
            {count !== undefined && count > 0 && (
              <span className="text-xs opacity-60 ml-1">({count})</span>
            )}
          </Link>
        )
      })}
    </div>
  )
}
