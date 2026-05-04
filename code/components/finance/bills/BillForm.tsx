"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { CheckIcon } from "@heroicons/react/24/outline"
import { createBill, updateBill } from "@/app/dashboard/finance/bills/actions"
import AccountSelector from "@/components/finance/accounts/AccountSelector"
import CreditCardSelector from "@/components/finance/cards/CreditCardSelector"
import CategorySelector from "@/components/catalog/CategorySelector"
import { useKeyboardVisible } from "@/lib/hooks/useKeyboardVisible"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select"
import { BILL_KINDS, RECURRENCE_FREQUENCIES } from "@/lib/validations/bill"
import type { BillKind, RecurrenceFrequency } from "@prisma/client"

interface BillFormProps {
  bill?: {
    id: string
    name: string
    kind: BillKind
    amount: number
    currency: string
    frequency: RecurrenceFrequency
    dayOfMonth: number | null
    dayOfWeek: number | null
    startDate: Date
    endDate: Date | null
    fromAccountId: string | null
    creditCardId: string | null
    categoryId: string | null
    isAutoCharge: boolean
    reminderDaysBefore: number
    isIncome: boolean
    notes: string | null
  }
  onCancel?: () => void
}

interface AccountData {
  id: string
  accountType: string
  name: string
  balance: number
  currency: string
  icon?: string | null
}

interface CreditCardData {
  id: string
  name: string
  creditLimit: number
  currentBalance: number
  cutoffDay: number
  paymentDay: number
  color?: string | null
}

const KIND_LABELS: Record<BillKind, string> = {
  SUBSCRIPTION: "Suscripcion",
  UTILITY: "Servicio",
  RENT: "Renta",
  INSURANCE: "Seguro",
  LOAN: "Prestamo",
  MEMBERSHIP: "Membresia",
  OTHER: "Otro",
}

const FREQUENCY_LABELS: Record<RecurrenceFrequency, string> = {
  DAILY: "Diario",
  WEEKLY: "Semanal",
  BIWEEKLY: "Quincenal",
  MONTHLY: "Mensual",
  BIMONTHLY: "Bimestral",
  QUARTERLY: "Trimestral",
  YEARLY: "Anual",
}

const DAY_OF_WEEK_LABELS = ["Domingo", "Lunes", "Martes", "Miercoles", "Jueves", "Viernes", "Sabado"]

const FREQUENCIES_WITH_DAY_OF_MONTH = new Set<RecurrenceFrequency>([
  "MONTHLY",
  "BIMONTHLY",
  "QUARTERLY",
  "YEARLY",
])
const FREQUENCIES_WITH_DAY_OF_WEEK = new Set<RecurrenceFrequency>(["WEEKLY", "BIWEEKLY"])

function dateInputValue(date: Date | null | undefined): string {
  if (!date) return ""
  return new Date(date).toISOString().split("T")[0]
}

export default function BillForm({ bill, onCancel }: BillFormProps) {
  const router = useRouter()
  const isKeyboardVisible = useKeyboardVisible()
  const isEditing = !!bill

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const [name, setName] = useState(bill?.name ?? "")
  const [kind, setKind] = useState<BillKind>(bill?.kind ?? "SUBSCRIPTION")
  const [amount, setAmount] = useState(bill?.amount?.toString() ?? "")
  const [currency, setCurrency] = useState(bill?.currency ?? "MXN")
  const [frequency, setFrequency] = useState<RecurrenceFrequency>(bill?.frequency ?? "MONTHLY")
  const [dayOfMonth, setDayOfMonth] = useState<string>(bill?.dayOfMonth?.toString() ?? "1")
  const [dayOfWeek, setDayOfWeek] = useState<string>(bill?.dayOfWeek?.toString() ?? "1")
  const [startDate, setStartDate] = useState(
    bill?.startDate ? dateInputValue(bill.startDate) : new Date().toISOString().split("T")[0],
  )
  const [endDate, setEndDate] = useState(dateInputValue(bill?.endDate))
  const [fundingSource, setFundingSource] = useState<"account" | "card" | "none">(
    bill?.creditCardId ? "card" : bill?.fromAccountId ? "account" : "none",
  )
  const [fromAccountId, setFromAccountId] = useState(bill?.fromAccountId ?? "")
  const [creditCardId, setCreditCardId] = useState(bill?.creditCardId ?? "")
  const [categoryId, setCategoryId] = useState(bill?.categoryId ?? "")
  const [isAutoCharge, setIsAutoCharge] = useState(bill?.isAutoCharge ?? false)
  const [reminderDaysBefore, setReminderDaysBefore] = useState(bill?.reminderDaysBefore?.toString() ?? "3")
  const [isIncome, setIsIncome] = useState(bill?.isIncome ?? false)
  const [notes, setNotes] = useState(bill?.notes ?? "")

  const [accounts, setAccounts] = useState<AccountData[]>([])
  const [cards, setCards] = useState<CreditCardData[]>([])

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const [accRes, cardRes] = await Promise.all([
          fetch("/api/finance/accounts/list"),
          fetch("/api/finance/cards/list"),
        ])
        const accData = await accRes.json()
        const cardData = await cardRes.json()
        if (cancelled) return
        setAccounts(accData.accounts || [])
        setCards(cardData.cards || [])
      } catch {
        // silent: form still works without preselect
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  const showDayOfMonth = FREQUENCIES_WITH_DAY_OF_MONTH.has(frequency)
  const showDayOfWeek = FREQUENCIES_WITH_DAY_OF_WEEK.has(frequency)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError("")

    try {
      const formData = new FormData()
      formData.append("name", name)
      formData.append("kind", kind)
      formData.append("amount", amount)
      formData.append("currency", currency)
      formData.append("frequency", frequency)
      if (showDayOfMonth) formData.append("dayOfMonth", dayOfMonth)
      if (showDayOfWeek) formData.append("dayOfWeek", dayOfWeek)
      formData.append("startDate", startDate)
      if (endDate) formData.append("endDate", endDate)
      if (fundingSource === "account" && fromAccountId) formData.append("fromAccountId", fromAccountId)
      if (fundingSource === "card" && creditCardId) formData.append("creditCardId", creditCardId)
      if (categoryId) formData.append("categoryId", categoryId)
      formData.append("isAutoCharge", isAutoCharge ? "true" : "false")
      formData.append("reminderDaysBefore", reminderDaysBefore)
      formData.append("isIncome", isIncome ? "true" : "false")
      if (notes) formData.append("notes", notes)

      const result = bill ? await updateBill(bill.id, formData) : await createBill(formData)

      if (result.success) {
        router.push("/dashboard/finance/bills")
        router.refresh()
      } else {
        setError(result.error || "Error al guardar")
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error inesperado")
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 text-red-600 dark:text-red-400 px-4 py-3 rounded-md">
          {error}
        </div>
      )}

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 space-y-4">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Datos del bill</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Label>Nombre *</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} placeholder="Netflix, Renta, Spotify..." />
          </div>
          <div>
            <Label>Tipo *</Label>
            <Select value={kind} onValueChange={(v) => setKind(v as BillKind)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BILL_KINDS.map((k) => (
                  <SelectItem key={k} value={k}>
                    {KIND_LABELS[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Label>Monto *</Label>
            <div className="flex gap-2">
              <Input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                min="0"
                step="0.01"
                className="flex-1"
                placeholder="0.00"
              />
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger className="w-20">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MXN">MXN</SelectItem>
                  <SelectItem value="USD">USD</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="flex items-end gap-3">
            <label className="inline-flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
              <input type="checkbox" checked={isIncome} onChange={(e) => setIsIncome(e.target.checked)} className="h-4 w-4" />
              Es ingreso (no gasto)
            </label>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 space-y-4">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Recurrencia</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Label>Frecuencia *</Label>
            <Select value={frequency} onValueChange={(v) => setFrequency(v as RecurrenceFrequency)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RECURRENCE_FREQUENCIES.map((f) => (
                  <SelectItem key={f} value={f}>
                    {FREQUENCY_LABELS[f]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {showDayOfMonth && (
            <div>
              <Label>Dia del mes *</Label>
              <Input type="number" min="1" max="31" value={dayOfMonth} onChange={(e) => setDayOfMonth(e.target.value)} required />
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Si el mes no tiene ese dia, usa el ultimo dia disponible.</p>
            </div>
          )}
          {showDayOfWeek && (
            <div>
              <Label>Dia de la semana *</Label>
              <Select value={dayOfWeek} onValueChange={setDayOfWeek}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DAY_OF_WEEK_LABELS.map((label, idx) => (
                    <SelectItem key={idx} value={idx.toString()}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Label>Inicio *</Label>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
          </div>
          <div>
            <Label>Fin (opcional)</Label>
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Label>Recordatorio</Label>
            <Input type="number" min="0" max="30" value={reminderDaysBefore} onChange={(e) => setReminderDaysBefore(e.target.value)} />
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Dias antes del cobro para notificar (0 = sin recordatorio).</p>
          </div>
          <div className="flex items-end">
            <label className="inline-flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
              <input type="checkbox" checked={isAutoCharge} onChange={(e) => setIsAutoCharge(e.target.checked)} className="h-4 w-4" />
              Cobro automatico
            </label>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 space-y-4">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Origen / Categoria</h3>

        <div className="flex gap-2">
          <Button type="button" variant={fundingSource === "none" ? "default" : "outline"} onClick={() => { setFundingSource("none"); setFromAccountId(""); setCreditCardId("") }}>
            Sin asociar
          </Button>
          <Button type="button" variant={fundingSource === "account" ? "default" : "outline"} onClick={() => { setFundingSource("account"); setCreditCardId("") }}>
            Cuenta
          </Button>
          <Button type="button" variant={fundingSource === "card" ? "default" : "outline"} onClick={() => { setFundingSource("card"); setFromAccountId("") }}>
            Tarjeta
          </Button>
        </div>

        {fundingSource === "account" && (
          <div>
            <Label>Cuenta de origen</Label>
            <AccountSelector accounts={accounts} value={fromAccountId} onChange={setFromAccountId} placeholder="Seleccionar cuenta" />
          </div>
        )}

        {fundingSource === "card" && (
          <div>
            <Label>Tarjeta</Label>
            <CreditCardSelector cards={cards} value={creditCardId} onChange={setCreditCardId} placeholder="Seleccionar tarjeta" />
          </div>
        )}

        <div>
          <Label>Categoria (opcional)</Label>
          <CategorySelector
            catalogType="transaction_category"
            value={categoryId}
            onChange={setCategoryId}
            placeholder="Sin categoria"
          />
        </div>

        <div>
          <Label>Notas</Label>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={500} placeholder="Detalles, numero de poliza, contacto..." />
        </div>
      </div>

      <div className="flex justify-end space-x-3">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button type="submit" disabled={loading}>
          {loading ? "Guardando..." : isEditing ? "Actualizar" : "Crear bill"}
        </Button>
      </div>

      {!isKeyboardVisible && (
        <button
          type="submit"
          disabled={loading}
          className="fixed bottom-20 right-6 sm:bottom-10 sm:right-10 z-50 flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full bg-green-600 text-white shadow-[0_8px_30px_rgb(0,0,0,0.12)] transition-all hover:bg-green-700 hover:scale-110 active:scale-95 focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
          title={isEditing ? "Actualizar bill" : "Guardar bill"}
        >
          <CheckIcon className="h-8 w-8 sm:h-9 sm:w-9 stroke-[2.5]" />
        </button>
      )}
    </form>
  )
}
