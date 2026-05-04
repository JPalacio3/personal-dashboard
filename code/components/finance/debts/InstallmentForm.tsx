"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { CheckIcon } from "@heroicons/react/24/outline"
import type { InstallmentKind } from "@prisma/client"
import {
  createInstallment,
  updateInstallment,
} from "@/app/dashboard/finance/debts/actions"
import AccountSelector from "@/components/finance/accounts/AccountSelector"
import CreditCardSelector from "@/components/finance/cards/CreditCardSelector"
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
import { INSTALLMENT_KINDS } from "@/lib/validations/installment"

interface InstallmentFormProps {
  installment?: {
    id: string
    name: string
    kind: InstallmentKind
    principal: number
    currency: string
    installmentAmount: number
    totalInstallments: number
    paidInstallments: number
    startDate: Date
    paymentDay: number
    creditCardId: string | null
    fromAccountId: string | null
    interestRate: number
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

const KIND_LABELS: Record<InstallmentKind, string> = {
  CC_MSI: "MSI tarjeta",
  PERSONAL_LOAN: "Préstamo personal",
  BNPL: "Compra en pagos (BNPL)",
}

function dateInputValue(date: Date | null | undefined): string {
  if (!date) return ""
  return new Date(date).toISOString().split("T")[0]
}

export default function InstallmentForm({ installment, onCancel }: InstallmentFormProps) {
  const router = useRouter()
  const isKeyboardVisible = useKeyboardVisible()
  const isEditing = !!installment

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const [name, setName] = useState(installment?.name ?? "")
  const [kind, setKind] = useState<InstallmentKind>(installment?.kind ?? "CC_MSI")
  const [principal, setPrincipal] = useState(installment?.principal?.toString() ?? "")
  const [currency, setCurrency] = useState(installment?.currency ?? "MXN")
  const [installmentAmount, setInstallmentAmount] = useState(
    installment?.installmentAmount?.toString() ?? "",
  )
  const [totalInstallments, setTotalInstallments] = useState(
    installment?.totalInstallments?.toString() ?? "12",
  )
  const [paidInstallments, setPaidInstallments] = useState(
    installment?.paidInstallments?.toString() ?? "0",
  )
  const [startDate, setStartDate] = useState(
    installment?.startDate
      ? dateInputValue(installment.startDate)
      : new Date().toISOString().split("T")[0],
  )
  const [paymentDay, setPaymentDay] = useState(installment?.paymentDay?.toString() ?? "1")
  const [fundingSource, setFundingSource] = useState<"account" | "card" | "none">(
    installment?.creditCardId ? "card" : installment?.fromAccountId ? "account" : "none",
  )
  const [fromAccountId, setFromAccountId] = useState(installment?.fromAccountId ?? "")
  const [creditCardId, setCreditCardId] = useState(installment?.creditCardId ?? "")
  const [interestRate, setInterestRate] = useState(installment?.interestRate?.toString() ?? "0")
  const [notes, setNotes] = useState(installment?.notes ?? "")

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

  function handleKindChange(next: InstallmentKind) {
    setKind(next)
    // Force CC source when MSI is chosen — MSI is paid through a credit card by definition.
    if (next === "CC_MSI" && fundingSource !== "card") {
      setFundingSource("card")
      setFromAccountId("")
    }
  }

  // Suggest installmentAmount when principal/total change and user hasn't typed one.
  const suggestedInstallmentAmount = useMemo(() => {
    const p = parseFloat(principal)
    const n = parseInt(totalInstallments, 10)
    if (!p || !n || n <= 0) return null
    return (p / n).toFixed(2)
  }, [principal, totalInstallments])

  function applySuggested() {
    if (suggestedInstallmentAmount) setInstallmentAmount(suggestedInstallmentAmount)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError("")

    try {
      const formData = new FormData()
      formData.append("name", name)
      formData.append("kind", kind)
      formData.append("principal", principal)
      formData.append("currency", currency)
      formData.append("installmentAmount", installmentAmount)
      formData.append("totalInstallments", totalInstallments)
      formData.append("paidInstallments", paidInstallments)
      formData.append("startDate", startDate)
      formData.append("paymentDay", paymentDay)
      if (fundingSource === "account" && fromAccountId)
        formData.append("fromAccountId", fromAccountId)
      if (fundingSource === "card" && creditCardId)
        formData.append("creditCardId", creditCardId)
      formData.append("interestRate", interestRate || "0")
      if (notes) formData.append("notes", notes)

      const result = installment
        ? await updateInstallment(installment.id, formData)
        : await createInstallment(formData)

      if (result.success) {
        router.push("/dashboard/finance/debts")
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
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Datos de la deuda</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <Label>Nombre *</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={120}
              placeholder="iPhone 16, Préstamo banco, ..."
            />
          </div>
          <div>
            <Label>Tipo *</Label>
            <Select value={kind} onValueChange={(v) => handleKindChange(v as InstallmentKind)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {INSTALLMENT_KINDS.map((k) => (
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
            <Label>Principal *</Label>
            <div className="flex gap-2">
              <Input
                type="number"
                value={principal}
                onChange={(e) => setPrincipal(e.target.value)}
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
          <div>
            <Label>Tasa anual (opcional)</Label>
            <Input
              type="number"
              min="0"
              max="200"
              step="0.01"
              value={interestRate}
              onChange={(e) => setInterestRate(e.target.value)}
              placeholder="0 (MSI sin intereses)"
            />
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 space-y-4">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Plan de pagos</h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <Label># mensualidades *</Label>
            <Input
              type="number"
              min="1"
              max="120"
              value={totalInstallments}
              onChange={(e) => setTotalInstallments(e.target.value)}
              required
            />
          </div>
          <div>
            <Label>Pagadas</Label>
            <Input
              type="number"
              min="0"
              max={totalInstallments || "120"}
              value={paidInstallments}
              onChange={(e) => setPaidInstallments(e.target.value)}
            />
          </div>
          <div>
            <Label>Día de cobro *</Label>
            <Input
              type="number"
              min="1"
              max="31"
              value={paymentDay}
              onChange={(e) => setPaymentDay(e.target.value)}
              required
            />
          </div>
        </div>

        <div>
          <Label>Pago mensual *</Label>
          <div className="flex gap-2">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={installmentAmount}
              onChange={(e) => setInstallmentAmount(e.target.value)}
              required
              className="flex-1"
              placeholder="0.00"
            />
            {suggestedInstallmentAmount && (
              <Button type="button" variant="outline" onClick={applySuggested}>
                Sugerir ${suggestedInstallmentAmount}
              </Button>
            )}
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            Para MSI sin intereses suele ser principal / mensualidades.
          </p>
        </div>

        <div>
          <Label>Inicio *</Label>
          <Input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            required
          />
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 space-y-4">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Origen del cobro</h3>

        <div className="flex gap-2">
          <Button
            type="button"
            variant={fundingSource === "none" ? "default" : "outline"}
            disabled={kind === "CC_MSI"}
            onClick={() => {
              setFundingSource("none")
              setFromAccountId("")
              setCreditCardId("")
            }}
          >
            Sin asociar
          </Button>
          <Button
            type="button"
            variant={fundingSource === "account" ? "default" : "outline"}
            disabled={kind === "CC_MSI"}
            onClick={() => {
              setFundingSource("account")
              setCreditCardId("")
            }}
          >
            Cuenta
          </Button>
          <Button
            type="button"
            variant={fundingSource === "card" ? "default" : "outline"}
            onClick={() => {
              setFundingSource("card")
              setFromAccountId("")
            }}
          >
            Tarjeta
          </Button>
        </div>

        {kind === "CC_MSI" && (
          <p className="text-xs text-violet-600 dark:text-violet-400">
            MSI requiere asignar una tarjeta de crédito.
          </p>
        )}

        {fundingSource === "account" && (
          <div>
            <Label>Cuenta de origen</Label>
            <AccountSelector
              accounts={accounts}
              value={fromAccountId}
              onChange={setFromAccountId}
              placeholder="Seleccionar cuenta"
            />
          </div>
        )}

        {fundingSource === "card" && (
          <div>
            <Label>Tarjeta {kind === "CC_MSI" ? "*" : ""}</Label>
            <CreditCardSelector
              cards={cards}
              value={creditCardId}
              onChange={setCreditCardId}
              placeholder="Seleccionar tarjeta"
            />
          </div>
        )}

        <div>
          <Label>Notas</Label>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder="Detalles, contrato, número de referencia..."
          />
        </div>
      </div>

      <div className="flex justify-end space-x-3">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button type="submit" disabled={loading}>
          {loading ? "Guardando..." : isEditing ? "Actualizar" : "Crear deuda"}
        </Button>
      </div>

      {!isKeyboardVisible && (
        <button
          type="submit"
          disabled={loading}
          className="fixed bottom-20 right-6 sm:bottom-10 sm:right-10 z-50 flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full bg-violet-600 text-white shadow-[0_8px_30px_rgb(0,0,0,0.12)] transition-all hover:bg-violet-700 hover:scale-110 active:scale-95 focus:outline-none focus:ring-2 focus:ring-violet-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
          title={isEditing ? "Actualizar deuda" : "Guardar deuda"}
        >
          <CheckIcon className="h-8 w-8 sm:h-9 sm:w-9 stroke-[2.5]" />
        </button>
      )}
    </form>
  )
}
