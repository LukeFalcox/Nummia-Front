import { useState } from 'react'
import type { Goal } from '#/api/types'
import { Field } from '#/components/form'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import {
  balanceForIncome,
  monthlyToReach,
  monthsBetween,
  monthsToReach,
} from '#/features/goals/simulate'
import {
  formatCurrency,
  formatMonth,
  formatPercent,
  parseAmount,
  parseISODate,
  todayISO,
  toYearMonth,
} from '#/lib/utils'

/** Usado enquanto a carteira ainda não tem proventos importados. */
const EXAMPLE_RATE = 0.5
const MAX_RATE = 5

interface Saved {
  monthly?: string
  birth?: string
}

const storageKey = (goalId: string) => `nummia.simulator.${goalId}`

function loadSaved(goalId: string): Saved {
  try {
    return JSON.parse(localStorage.getItem(storageKey(goalId)) ?? '{}') as Saved
  } catch {
    return {}
  }
}

/** Quanto a carteira paga por mês hoje, em % do que está investido. */
function portfolioRate(goal: Goal) {
  if (!goal.passiveIncome || goal.currentAmount <= 0) return undefined
  const rate = (goal.passiveIncome / goal.currentAmount) * 100
  return rate <= MAX_RATE ? Math.round(rate * 100) / 100 : undefined
}

function Result({
  label,
  months,
  birth,
}: {
  label: string
  months?: number
  birth?: Date
}) {
  const today = new Date()
  const date = new Date(
    today.getFullYear(),
    today.getMonth() + (months ?? 0),
    // Dia 28 existe em todo mês: sem ele, 31 de janeiro mais um mês viraria março.
    Math.min(today.getDate(), 28),
  )
  const age = birth && Math.floor(monthsBetween(birth, date) / 12)
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold">
        {months === undefined
          ? 'Não chega em 60 anos'
          : months === 0
            ? 'Já chegou'
            : age !== undefined
              ? `Aos ${age} anos`
              : formatMonth(toYearMonth(date))}
      </p>
      {months !== undefined && months > 0 && (
        <p className="text-xs text-muted-foreground">
          {age !== undefined && `${formatMonth(toYearMonth(date))} · `}
          {duration(months)}
        </p>
      )}
    </div>
  )
}

function duration(months: number) {
  const years = Math.floor(months / 12)
  const rest = months % 12
  return [
    years > 0 && `${years} ${years === 1 ? 'ano' : 'anos'}`,
    rest > 0 && `${rest} ${rest === 1 ? 'mês' : 'meses'}`,
  ]
    .filter(Boolean)
    .join(' e ')
}

/** Com que idade a meta ligada aos investimentos se cumpre, reinvestindo os proventos. */
function Simulator({ goal }: { goal: Goal }) {
  const [saved, setSaved] = useState(() => loadSaved(goal.id))
  const currentRate = portfolioRate(goal)
  const [rateText, setRateText] = useState(() =>
    String(currentRate ?? EXAMPLE_RATE).replace('.', ','),
  )

  function save(change: Saved) {
    const next = { ...saved, ...change }
    setSaved(next)
    try {
      localStorage.setItem(storageKey(goal.id), JSON.stringify(next))
    } catch {
      // sem localStorage: vale só até fechar a janela
    }
  }

  const monthly = parseAmount(saved.monthly)
  const typedRate = parseAmount(rateText)
  const rate = typedRate >= 0 && typedRate <= MAX_RATE ? typedRate : undefined
  const birth =
    saved.birth && saved.birth < todayISO() && saved.birth > '1900'
      ? parseISODate(saved.birth)
      : undefined
  const income = goal.passiveIncomeTarget
  const incomeBalance =
    income && rate !== undefined ? balanceForIncome(income, rate) : undefined
  const monthsLeft = goal.deadline
    ? monthsBetween(new Date(), parseISODate(goal.deadline))
    : 0

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Investir por mês (R$)" htmlFor="sim-monthly">
          <Input
            id="sim-monthly"
            inputMode="decimal"
            autoFocus
            value={saved.monthly ?? ''}
            onChange={(e) => save({ monthly: e.target.value })}
            placeholder="Ex.: 1.000,00"
          />
        </Field>
        <Field
          label="Data de nascimento (opcional)"
          htmlFor="sim-birth"
          hint="Para mostrar a idade. Fica só neste aparelho."
        >
          <Input
            id="sim-birth"
            type="date"
            max={todayISO()}
            value={saved.birth ?? ''}
            onChange={(e) => save({ birth: e.target.value })}
          />
        </Field>
        <Field
          label="Proventos por mês (%)"
          htmlFor="sim-rate"
          className="sm:col-span-2"
          error={
            rate === undefined
              ? `Informe um valor entre 0 e ${MAX_RATE}.`
              : undefined
          }
          hint={
            currentRate !== undefined
              ? `Sua carteira pagou em média ${formatPercent(currentRate, 2)} ao mês nos últimos 12 meses.`
              : 'Valor de exemplo. Importe a Movimentação da B3 para usar o da sua carteira.'
          }
        >
          <Input
            id="sim-rate"
            inputMode="decimal"
            value={rateText}
            onChange={(e) => setRateText(e.target.value)}
          />
        </Field>
      </div>

      {rate === undefined ? null : !(monthly >= 0) ? (
        <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
          Informe quanto você investe por mês para ver quando chega lá.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2" aria-live="polite">
          <Result
            label={`${formatCurrency(goal.targetAmount)} investidos`}
            months={monthsToReach(
              goal.currentAmount,
              monthly,
              rate,
              goal.targetAmount,
            )}
            birth={birth}
          />
          {income && incomeBalance !== undefined && (
            <Result
              label={`${formatCurrency(income)} de renda por mês`}
              months={monthsToReach(
                goal.currentAmount,
                monthly,
                rate,
                incomeBalance,
              )}
              birth={birth}
            />
          )}
        </div>
      )}

      {rate !== undefined && monthsLeft > 0 && (
        <div className="space-y-1 rounded-lg bg-muted p-3 text-sm">
          <p className="font-medium">
            Para chegar até {formatMonth(goal.deadline!)}, invista por mês
          </p>
          <ul className="space-y-1 text-muted-foreground">
            <li>
              {formatCurrency(
                monthlyToReach(
                  goal.currentAmount,
                  rate,
                  goal.targetAmount,
                  monthsLeft,
                ),
              )}{' '}
              para ter {formatCurrency(goal.targetAmount)}
            </li>
            {income && incomeBalance !== undefined && rate > 0 && (
              <li>
                {formatCurrency(
                  monthlyToReach(
                    goal.currentAmount,
                    rate,
                    incomeBalance,
                    monthsLeft,
                  ),
                )}{' '}
                para receber {formatCurrency(income)} por mês, o que pede{' '}
                {formatCurrency(incomeBalance)} investidos
              </li>
            )}
          </ul>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        É uma simulação: supõe o mesmo percentual de proventos todo mês, tudo
        reinvestido. Não conta valorização ou queda dos ativos nem a inflação.
      </p>
    </div>
  )
}

export function GoalSimulatorDialog({
  goal,
  onClose,
}: {
  goal?: Goal
  onClose: () => void
}) {
  return (
    <Dialog open={!!goal} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Quando eu chego lá?</DialogTitle>
          <DialogDescription>
            {goal?.name} · hoje: {formatCurrency(goal?.currentAmount ?? 0)}
          </DialogDescription>
        </DialogHeader>
        {goal && <Simulator key={goal.id} goal={goal} />}
      </DialogContent>
    </Dialog>
  )
}
