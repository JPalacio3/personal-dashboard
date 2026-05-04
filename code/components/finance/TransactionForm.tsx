"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { createTransaction, updateTransaction } from "@/app/dashboard/finance/actions"
import CategorySelector from "@/components/catalog/CategorySelector"
import QuickCategoryBar from "@/components/finance/QuickCategoryBar"
import AccountSelector from "@/components/finance/accounts/AccountSelector"
import CreditCardSelector from "@/components/finance/cards/CreditCardSelector"
import { CheckIcon } from "@heroicons/react/24/outline"
import { useKeyboardVisible } from "@/lib/hooks/useKeyboardVisible"
import { Label } from "@/components/ui/label"
import { HelpTooltip } from "@/components/ui/HelpTooltip"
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
import UnsavedChangesDialog from "@/components/ui/UnsavedChangesDialog"
import { useUnsavedChanges } from "@/lib/hooks/useUnsavedChanges"
import { usePageKeyboardScroll } from "@/lib/hooks/usePageKeyboardScroll"

interface TransactionFormProps {
  transaction?: {
    id: string
    typeId?: string | null
    categoryId?: string | null
    type?: string | null
    category?: string | null
    amount: number
    currency?: string
    description?: string | null
    date: Date
    fromAccountId?: string | null
    creditCardId?: string | null
    toAccountId?: string | null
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

export default function TransactionForm({ transaction, onCancel }: TransactionFormProps) {
  const router = useRouter()
  const isKeyboardVisible = useKeyboardVisible()
  const formRef = usePageKeyboardScroll()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const [typeId, setTypeId] = useState(transaction?.typeId || transaction?.type || "")
  const [categoryId, setCategoryId] = useState(transaction?.categoryId || transaction?.category || "")
  const [amount, setAmount] = useState(transaction?.amount?.toString() || "")
  const [currency, setCurrency] = useState(transaction?.currency || "MXN")
  const [description, setDescription] = useState(transaction?.description || "")
  const [date, setDate] = useState(
    transaction?.date ? new Date(transaction.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]
  )

  // Funding source state
  const [fundingSource, setFundingSource] = useState<"account" | "card">(
    transaction?.creditCardId ? "card" : "account"
  )
  const [fromAccountId, setFromAccountId] = useState(transaction?.fromAccountId || "")
  const [creditCardId, setCreditCardId] = useState(transaction?.creditCardId || "")
  const [toAccountId, setToAccountId] = useState(transaction?.toAccountId || "")

  // Available accounts and cards
  const [accounts, setAccounts] = useState<AccountData[]>([])
  const [cards, setCards] = useState<CreditCardData[]>([])
  const [loadingFunding, setLoadingFunding] = useState(true)

  const isEditing = !!transaction
  const [hasChanges, setHasChanges] = useState(false)

  const { showDialog, requestNavigation, confirmNavigation, cancelNavigation } =
    useUnsavedChanges(hasChanges)

  // Get parent type for cascading category selection
  const [selectedTypeItem, setSelectedTypeItem] = useState<{ slug?: string; name?: string } | null>(null)

  // Check if current type is "Transferencia"
  const isTransfer = selectedTypeItem?.slug === "transferencia" || selectedTypeItem?.name?.toLowerCase().includes("transferencia")

  const markChanged = () => setHasChanges(true)

  const handleQuickSelect = (quickTypeId: string, quickCategoryId: string, lastAmount: number | null) => {
    setTypeId(quickTypeId)
    setCategoryId(quickCategoryId)
    if (!amount && lastAmount !== null) {
      setAmount(lastAmount.toString())
    }
    markChanged()
  }

  // Fetch accounts and cards
  useEffect(() => {
    async function fetchFundingSources() {
      try {
        const [accRes, cardRes] = await Promise.all([
          fetch("/api/finance/accounts/list"),
          fetch("/api/finance/cards/list"),
        ])
        const accData = await accRes.json()
        const cardData = await cardRes.json()
        setAccounts(accData.accounts || [])
        setCards(cardData.cards || [])
      } catch {
        // Silently fail
      } finally {
        setLoadingFunding(false)
      }
    }
    fetchFundingSources()
  }, [])

  // Fetch the current typeId's catalog item. Resets when typeId clears are
  // handled in the change handlers (handleTypeIdChange / handleQuickSelect)
  // so this effect only does the async fetch — no synchronous setState.
  useEffect(() => {
    if (!typeId) return
    let cancelled = false
    ;(async () => {
      try {
        const response = await fetch(`/api/catalog/${typeId}`)
        const data = await response.json()
        if (!cancelled && data.item) {
          setSelectedTypeItem(data.item)
        }
      } catch (err) {
        console.error("Failed to fetch type item:", err)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [typeId])

  function handleTypeIdChange(nextTypeId: string) {
    setTypeId(nextTypeId)
    if (!nextTypeId) {
      setSelectedTypeItem(null)
      setCategoryId("")
    }
    markChanged()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")

    try {
      const formData = new FormData()
      formData.append("typeId", typeId)
      formData.append("amount", amount)
      formData.append("currency", currency)
      formData.append("categoryId", categoryId)
      if (description) formData.append("description", description)
      formData.append("date", date)

      // Funding source
      if (fundingSource === "account" && fromAccountId) {
        formData.append("fromAccountId", fromAccountId)
      }
      if (fundingSource === "card" && creditCardId) {
        formData.append("creditCardId", creditCardId)
      }
      if (isTransfer && toAccountId) {
        formData.append("toAccountId", toAccountId)
      }

      const result = transaction
        ? await updateTransaction(transaction.id, formData)
        : await createTransaction(formData)

      if (result.success) {
        router.push("/dashboard/finance")
        router.refresh()
      } else {
        setError(result.error || "Algo salio mal")
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error al guardar la transaccion")
    } finally {
      setLoading(false)
    }
  }

  const hasFundingSources = accounts.length > 0 || cards.length > 0

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 text-red-600 dark:text-red-400 px-4 py-3 rounded-md">
          {error}
        </div>
      )}

      {!isEditing && (
        <QuickCategoryBar onQuickSelect={handleQuickSelect} />
      )}

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 space-y-4">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Detalles de la Transaccion</h3>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>Tipo * <HelpTooltip text="Clasifica tu transaccion: Ingreso, Gasto, Transferencia, etc. Define las categorias disponibles." /></Label>
            <CategorySelector
              catalogType="transaction_category"
              value={typeId}
              onChange={(id) => handleTypeIdChange(id)}
              rootOnly
              placeholder="Seleccionar tipo"
              required
            />
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Seleccionar tipo de transaccion
            </p>
          </div>

          <div>
            <Label>Monto * <HelpTooltip text="Cantidad de dinero de la transaccion. Selecciona la moneda (MXN o USD) junto al campo." /></Label>
            <div className="flex gap-2">
              <Input
                type="number"
                value={amount}
                onChange={(e) => { setAmount(e.target.value); markChanged() }}
                required
                min="0"
                step="0.01"
                className="flex-1"
                placeholder="0.00"
              />
              <Select value={currency} onValueChange={(v) => { setCurrency(v); markChanged() }}>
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
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>Categoria * <HelpTooltip text="Subcategoria de la transaccion para un mejor desglose. Primero selecciona el tipo para ver las opciones." /></Label>
            <CategorySelector
              catalogType="transaction_category"
              value={categoryId}
              onChange={(id) => { setCategoryId(id); markChanged() }}
              parentId={typeId}
              placeholder={typeId ? "Seleccionar categoria" : "Seleccionar tipo primero"}
              required
              disabled={!typeId}
            />
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              {typeId ? "Seleccionar una categoria especifica" : "Elige un tipo primero para ver las categorias"}
            </p>
          </div>

          <div>
            <Label>Fecha * <HelpTooltip text="Fecha en que se realizo la transaccion. Importante para el seguimiento mensual de tus finanzas." /></Label>
            <Input
              type="date"
              value={date}
              onChange={(e) => { setDate(e.target.value); markChanged() }}
              required
            />
          </div>
        </div>

        <div>
          <Label>Descripcion <HelpTooltip text="Notas opcionales sobre la transaccion. Ej: 'Compra en Costco', 'Nomina quincenal'." /></Label>
          <Textarea
            value={description}
            onChange={(e) => { setDescription(e.target.value); markChanged() }}
            rows={2}
            maxLength={200}
            placeholder="Notas opcionales..."
          />
        </div>
      </div>

      {/* Funding Source Section */}
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 space-y-4">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Origen de Fondos</h3>

        {!loadingFunding && !hasFundingSources && (
          <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 text-amber-700 dark:text-amber-400 px-4 py-3 rounded-md text-sm">
            No tienes cuentas ni tarjetas registradas. Puedes{" "}
            <a href="/dashboard/finance/accounts/new" className="underline font-medium">crear una cuenta</a>{" "}
            o{" "}
            <a href="/dashboard/finance/cards/new" className="underline font-medium">agregar una tarjeta</a>{" "}
            para asociar tus transacciones.
          </div>
        )}

        {hasFundingSources && (
          <>
            <div className="flex gap-2">
              {accounts.length > 0 && (
                <Button
                  type="button"
                  variant={fundingSource === "account" ? "default" : "outline"}
                  onClick={() => { setFundingSource("account"); setCreditCardId("") }}
                >
                  Cuenta
                </Button>
              )}
              {cards.length > 0 && (
                <Button
                  type="button"
                  variant={fundingSource === "card" ? "default" : "outline"}
                  onClick={() => { setFundingSource("card"); setFromAccountId("") }}
                >
                  Tarjeta de Credito
                </Button>
              )}
            </div>

            {fundingSource === "account" && accounts.length > 0 && (
              <div>
                <Label>Cuenta de Origen <HelpTooltip text="Cuenta de donde sale el dinero. Puede ser tu tarjeta de debito, efectivo o cuenta de ahorro." /></Label>
                <AccountSelector
                  accounts={accounts}
                  value={fromAccountId}
                  onChange={(id) => setFromAccountId(id)}
                  placeholder="Seleccionar cuenta"
                />
              </div>
            )}

            {fundingSource === "card" && cards.length > 0 && (
              <div>
                <Label>Tarjeta de Credito <HelpTooltip text="Tarjeta de credito usada para esta compra. Los cargos se reflejaran en el saldo de la tarjeta." /></Label>
                <CreditCardSelector
                  cards={cards}
                  value={creditCardId}
                  onChange={(id) => setCreditCardId(id)}
                  placeholder="Seleccionar tarjeta"
                />
              </div>
            )}

            {isTransfer && accounts.length > 1 && (
              <div>
                <Label>Cuenta Destino <HelpTooltip text="Cuenta que recibe el dinero en una transferencia. Solo aplica para transacciones de tipo transferencia." /></Label>
                <AccountSelector
                  accounts={accounts.filter(a => a.id !== fromAccountId)}
                  value={toAccountId}
                  onChange={(id) => setToAccountId(id)}
                  placeholder="Seleccionar cuenta destino"
                />
              </div>
            )}
          </>
        )}
      </div>

      <div className="flex justify-end space-x-3">
        {onCancel && (
          <Button type="button" variant="outline" onClick={() => requestNavigation(onCancel)}>
            Cancelar
          </Button>
        )}
        <Button type="submit" disabled={loading}>
          {loading ? "Guardando..." : transaction ? "Actualizar Transaccion" : "Crear Transaccion"}
        </Button>
      </div>

      <UnsavedChangesDialog
        open={showDialog}
        onConfirm={confirmNavigation}
        onCancel={cancelNavigation}
      />

      {/* Floating Action Button - Submit */}
      {!isKeyboardVisible && (
        <button
          type="submit"
          disabled={loading}
          className="
            fixed bottom-20 right-6 sm:bottom-10 sm:right-10
            z-50 flex h-14 w-14 sm:h-16 sm:w-16
            items-center justify-center
            rounded-full bg-green-600 text-white
            shadow-[0_8px_30px_rgb(0,0,0,0.12)]
            transition-all
            hover:bg-green-700 hover:scale-110
            active:scale-95
            focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2
            disabled:opacity-50 disabled:cursor-not-allowed
          "
          title={transaction ? "Actualizar transaccion" : "Guardar transaccion"}
        >
          <CheckIcon className="h-8 w-8 sm:h-9 sm:w-9 stroke-[2.5]" />
        </button>
      )}
    </form>
  )
}
