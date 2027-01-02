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
import { CalculatorsPanel } from '#/features/investments/calculators-panel'
import {
  MAX_RATE,
  balanceForIncome,
  duration,
  loadPlan,
  monthlyToReach,
  monthsBetween,
  monthsToReach,
  portfolioRate,
  savePlan,
} from '#/features/goals/simulate'
import type { SavedPlan } from '#/features/goals/simulate'
import {
  formatCurrency,
  formatMonth,
  formatPercent,
  parseAmount,
  parseISODate,
  toYearMonth,
} from '#/lib/utils'

/** Usado enquanto a carteira ainda não tem proventos importados. */
const EXAMPLE_RATE = 0.5

function Result({ label, months }: { label: string; months?: number }) {
  const today = new Date()
  const date = new Date(
    today.getFullYear(),
    today.getMonth() + (months ?? 0),
    // Dia 28 existe em todo mês: sem ele, 31 de janeiro mais um mês viraria março.
    Math.min(today.getDate(), 28),
  )
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold">
        {months === undefined
          ? 'Não chega em 60 anos'
          : months === 0
            ? 'Já chegou'
            : formatMonth(toYearMonth(date))}
      </p>
      {months !== undefined && months > 0 && (
        <p className="text-xs text-muted-foreground">{duration(months)}</p>
      )}
    </div>
  )
}

/** Quando a meta ligada aos investimentos se cumpre, reinvestindo os proventos. */
function Simulator({ goal }: { goal: Goal }) {
  const [saved, setSaved] = useState(() => loadPlan(goal.id))
  const currentRate = portfolioRate(goal.passiveIncome, goal.currentAmount)
  const [rateText, setRateText] = useState(() =>
    String(currentRate ?? EXAMPLE_RATE).replace('.', ','),
  )

  function save(change: SavedPlan) {
    const next = { ...saved, ...change }
    setSaved(next)
    savePlan(goal.id, next)
  }

  const monthly = parseAmount(saved.monthly)
  const typedRate = parseAmount(rateText)
  const rate = typedRate >= 0 && typedRate <= MAX_RATE ? typedRate : undefined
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
          label="Proventos por mês (%)"
          htmlFor="sim-rate"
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

/** Simular: a conta da meta (se ela segue os investimentos) e as calculadoras. */
export function GoalSimulatorDialog({
  open,
  goal,
  onClose,
}: {
  open: boolean
  /** Ausente quando a simulação não parte de uma meta. */
  goal?: Goal
  onClose: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      {/* No celular ocupa a tela toda: os campos e o gráfico precisam da largura. */}
      <DialogContent className="grid-cols-1 content-start max-sm:h-dvh max-sm:max-h-none max-sm:max-w-none max-sm:rounded-none max-sm:border-0 max-sm:p-4 sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Simular</DialogTitle>
          <DialogDescription>
            {goal
              ? `${goal.name} · hoje: ${formatCurrency(goal.currentAmount)} de ${formatCurrency(goal.targetAmount)}`
              : 'Quanto guardar, por quanto tempo e quanto pode render.'}
          </DialogDescription>
        </DialogHeader>
        <CalculatorsPanel
          key={goal?.id}
          goal={goal}
          goalView={
            goal?.linkedToInvestments ? <Simulator goal={goal} /> : undefined
          }
        />
      </DialogContent>
    </Dialog>
  )
}
