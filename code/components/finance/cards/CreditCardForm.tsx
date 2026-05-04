"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { createCreditCard, updateCreditCard } from "@/app/dashboard/finance/cards/actions"
import { CheckIcon } from "@heroicons/react/24/outline"
import { useKeyboardVisible } from "@/lib/hooks/useKeyboardVisible"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { HelpTooltip } from "@/components/ui/HelpTooltip"
import NativeNumberSelect from "@/components/ui/native-number-select"
import UnsavedChangesDialog from "@/components/ui/UnsavedChangesDialog"
import { useUnsavedChanges } from "@/lib/hooks/useUnsavedChanges"
import { usePageKeyboardScroll } from "@/lib/hooks/usePageKeyboardScroll"

const CARD_COLORS = [
  { value: "#3B82F6", label: "Azul" },
  { value: "#EF4444", label: "Rojo" },
  { value: "#10B981", label: "Verde" },
  { value: "#F59E0B", label: "Amarillo" },
  { value: "#8B5CF6", label: "Morado" },
  { value: "#EC4899", label: "Rosa" },
  { value: "#6366F1", label: "Indigo" },
  { value: "#14B8A6", label: "Teal" },
]

interface CreditCardFormProps {
  card?: {
    id: string
    name: string
    creditLimit: number
    currentBalance: number
    annualInterestRate: number
    cutoffDay: number
    paymentDay: number
    icon?: string | null
    color?: string | null
    minimumPaymentRate?: number | null
    lastStatementBalance?: number | null
    lastStatementDate?: Date | string | null
  }
  onCancel?: () => void
}

export default function CreditCardForm({ card, onCancel }: CreditCardFormProps) {
  const router = useRouter()
  const isKeyboardVisible = useKeyboardVisible()
  const formRef = usePageKeyboardScroll()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  const [name, setName] = useState(card?.name || "")
  const [creditLimit, setCreditLimit] = useState(card?.creditLimit?.toString() || "")
  const [currentBalance, setCurrentBalance] = useState(card?.currentBalance?.toString() || "0")
  const [annualInterestRate, setAnnualInterestRate] = useState(card?.annualInterestRate?.toString() || "")
  const [cutoffDay, setCutoffDay] = useState(card?.cutoffDay?.toString() || "")
  const [paymentDay, setPaymentDay] = useState(card?.paymentDay?.toString() || "")
  const [color, setColor] = useState(card?.color || "#3B82F6")
  const [minimumPaymentPct, setMinimumPaymentPct] = useState(
    card?.minimumPaymentRate != null ? (card.minimumPaymentRate * 100).toString() : "5",
  )
  const [lastStatementBalance, setLastStatementBalance] = useState(
    card?.lastStatementBalance != null ? card.lastStatementBalance.toString() : "",
  )
  const [lastStatementDate, setLastStatementDate] = useState(
    card?.lastStatementDate
      ? new Date(card.lastStatementDate).toISOString().substring(0, 10)
      : "",
  )

  const isEditing = !!card
  const [hasChanges, setHasChanges] = useState(false)
  const { showDialog, requestNavigation, confirmNavigation, cancelNavigation } =
    useUnsavedChanges(hasChanges)
  const markChanged = () => setHasChanges(true)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")

    try {
      const formData = new FormData()
      formData.append("name", name)
      formData.append("creditLimit", creditLimit)
      formData.append("currentBalance", currentBalance)
      formData.append("annualInterestRate", annualInterestRate)
      formData.append("cutoffDay", cutoffDay)
      formData.append("paymentDay", paymentDay)
      formData.append("icon", "💳")
      formData.append("color", color)
      const minRate = parseFloat(minimumPaymentPct)
      if (!Number.isNaN(minRate)) formData.append("minimumPaymentRate", (minRate / 100).toString())
      if (lastStatementBalance) formData.append("lastStatementBalance", lastStatementBalance)
      if (lastStatementDate) formData.append("lastStatementDate", lastStatementDate)

      const result = card
        ? await updateCreditCard(card.id, formData)
        : await createCreditCard(formData)

      if (result.success) {
        router.push("/dashboard/finance/cards")
        router.refresh()
      } else {
        setError(result.error || "Algo salio mal")
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error al guardar la tarjeta")
    } finally {
      setLoading(false)
    }
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 text-red-600 dark:text-red-400 px-4 py-3 rounded-md">
          {error}
        </div>
      )}

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 space-y-4">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
          {isEditing ? "Editar Tarjeta" : "Nueva Tarjeta de Credito"}
        </h3>

        <div>
          <Label>Nombre de la Tarjeta * <HelpTooltip text="Nombre para identificar tu tarjeta. Ej: 'BBVA Oro', 'Nu', 'Citibanamex Platinum'." /></Label>
          <Input
            type="text"
            value={name}
            onChange={(e) => { setName(e.target.value); markChanged() }}
            required
            maxLength={100}
            className="mt-1"
            placeholder="Ej: BBVA Oro, Nu, Citibanamex"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>Limite de Credito * <HelpTooltip text="Limite maximo de credito aprobado por el banco. Rango comun: $5,000 - $200,000 MXN." /></Label>
            <Input
              type="number"
              value={creditLimit}
              onChange={(e) => { setCreditLimit(e.target.value); markChanged() }}
              required
              min="0"
              step="0.01"
              className="mt-1"
              placeholder="50,000"
            />
          </div>
          <div>
            <Label>Saldo Actual <HelpTooltip text="Deuda actual en la tarjeta. Se actualizara con las transacciones que registres." /></Label>
            <Input
              type="number"
              value={currentBalance}
              onChange={(e) => { setCurrentBalance(e.target.value); markChanged() }}
              min="0"
              step="0.01"
              className="mt-1"
              placeholder="0.00"
            />
          </div>
        </div>

        <div>
          <Label>Tasa de Interes Anual (%) * <HelpTooltip text="Tasa de interes anualizada (CAT). Rango tipico en Mexico: 25-50%. Consultala en tu estado de cuenta." /></Label>
          <Input
            type="number"
            value={annualInterestRate}
            onChange={(e) => { setAnnualInterestRate(e.target.value); markChanged() }}
            required
            min="0"
            max="100"
            step="0.01"
            className="mt-1"
            placeholder="36.5"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label>Dia de Corte * <HelpTooltip text="Dia del mes en que se cierra tu periodo de facturacion. Aparece en tu estado de cuenta." /></Label>
            <div className="mt-1">
              <NativeNumberSelect
                value={cutoffDay}
                onValueChange={(v) => { setCutoffDay(v); markChanged() }}
                min={1}
                max={31}
                placeholder="Dia"
              />
            </div>
          </div>
          <div>
            <Label>Dia de Pago * <HelpTooltip text="Fecha limite para pagar sin generar intereses. Generalmente 15-20 dias despues del corte." /></Label>
            <div className="mt-1">
              <NativeNumberSelect
                value={paymentDay}
                onValueChange={(v) => { setPaymentDay(v); markChanged() }}
                min={1}
                max={31}
                placeholder="Dia"
              />
            </div>
          </div>
        </div>

        <details className="rounded-md border border-gray-200 dark:border-gray-700 p-3">
          <summary className="text-sm font-medium text-gray-700 dark:text-gray-300 cursor-pointer">
            Optimizer de pagos (opcional)
          </summary>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
            Datos para calcular cuánto pagar antes del corte y simular intereses si pagas el mínimo.
          </p>

          <div className="grid grid-cols-2 gap-4 mt-3">
            <div>
              <Label>
                Pago mínimo (%) <HelpTooltip text="Porcentaje del saldo que el banco exige como mínimo. Default 5%. Aparece en tu estado de cuenta." />
              </Label>
              <Input
                type="number"
                value={minimumPaymentPct}
                onChange={(e) => { setMinimumPaymentPct(e.target.value); markChanged() }}
                min="0"
                max="100"
                step="0.1"
                className="mt-1"
                placeholder="5"
              />
            </div>
            <div>
              <Label>
                Saldo al último corte <HelpTooltip text="Monto exacto del estado de cuenta más reciente. Si lo registras, sabrás exactamente cuánto pagar antes del DD de pago para no generar intereses." />
              </Label>
              <Input
                type="number"
                value={lastStatementBalance}
                onChange={(e) => { setLastStatementBalance(e.target.value); markChanged() }}
                min="0"
                step="0.01"
                className="mt-1"
                placeholder="0.00"
              />
            </div>
          </div>

          <div className="mt-3">
            <Label>
              Fecha del último corte <HelpTooltip text="Fecha de cierre del último periodo de facturación." />
            </Label>
            <Input
              type="date"
              value={lastStatementDate}
              onChange={(e) => { setLastStatementDate(e.target.value); markChanged() }}
              className="mt-1"
            />
          </div>
        </details>

        <div>
          <Label>Color <HelpTooltip text="Color para identificar visualmente tu tarjeta en el dashboard. Puramente estetico." /></Label>
          <div className="flex gap-2 flex-wrap">
            {CARD_COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                onClick={() => { setColor(c.value); markChanged() }}
                className={`w-8 h-8 rounded-full border-2 transition-all ${
                  color === c.value ? "border-gray-900 dark:border-white scale-110" : "border-transparent"
                }`}
                style={{ backgroundColor: c.value }}
                title={c.label}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="flex justify-end space-x-3">
        {onCancel && (
          <Button type="button" variant="outline" onClick={() => requestNavigation(onCancel)}>
            Cancelar
          </Button>
        )}
        <Button type="submit" disabled={loading}>
          {loading ? "Guardando..." : isEditing ? "Actualizar Tarjeta" : "Crear Tarjeta"}
        </Button>
      </div>

      <UnsavedChangesDialog
        open={showDialog}
        onConfirm={confirmNavigation}
        onCancel={cancelNavigation}
      />

      {!isKeyboardVisible && (
        <button
          type="submit"
          disabled={loading}
          className="fixed bottom-20 right-6 sm:bottom-10 sm:right-10 z-50 flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full bg-blue-600 text-white shadow-[0_8px_30px_rgb(0,0,0,0.12)] transition-all hover:bg-blue-700 hover:scale-110 active:scale-95 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
          title={isEditing ? "Actualizar tarjeta" : "Guardar tarjeta"}
        >
          <CheckIcon className="h-8 w-8 sm:h-9 sm:w-9 stroke-[2.5]" />
        </button>
      )}
    </form>
  )
}
