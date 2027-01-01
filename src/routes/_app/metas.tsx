import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import {
  Ban,
  Calculator,
  CalendarClock,
  History,
  MoreHorizontal,
  NotebookPen,
  Pencil,
  Plus,
  Repeat,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react'
import {
  apiErrorMessage,
  apiFieldErrors,
  goalApi,
  isPlanLimitError,
} from '#/api/api'
import type { Contribution, Goal, GoalRequest, GoalStatus } from '#/api/types'
import { CategoryIcon } from '#/components/category-icon'
import { ColorPicker, Field, FormError } from '#/components/form'
import { PageHeader } from '#/components/layout/page-header'
import { EmptyState, ErrorState } from '#/components/layout/states'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '#/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu'
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { Progress } from '#/components/ui/progress'
import { Skeleton } from '#/components/ui/skeleton'
import { Switch } from '#/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '#/components/ui/tabs'
import { Textarea } from '#/components/ui/textarea'
import { ContributionDiary } from '#/features/goals/contribution-diary'
import { GoalSimulatorDialog } from '#/features/goals/goal-simulator'
import { useAsync } from '#/hooks/use-async'
import {
  amountToInput,
  cn,
  colorPalette,
  formatCurrency,
  formatDate,
  formatPercent,
  parseAmount,
  todayISO,
} from '#/lib/utils'

export const Route = createFileRoute('/_app/metas')({
  // /metas?simular=true abre o Simular; ?aba=calculadoras é o endereço antigo.
  validateSearch: (
    search: Record<string, unknown>,
  ): { simular?: true; aba?: 'diario' } => ({
    ...((search.simular === true || search.aba === 'calculadoras') && {
      simular: true,
    }),
    ...(search.aba === 'diario' && { aba: 'diario' }),
  }),
  component: GoalsPage,
})

function toRequest(g: Goal, overrides: Partial<GoalRequest> = {}): GoalRequest {
  return {
    name: g.name,
    description: g.description,
    targetAmount: g.targetAmount,
    deadline: g.deadline,
    status: g.status,
    icon: g.icon,
    color: g.color,
    autoAmount: g.autoAmount,
    autoDay: g.autoDay,
    linkedToInvestments: g.linkedToInvestments,
    passiveIncomeTarget: g.passiveIncomeTarget,
    ...overrides,
  }
}

function useFormErrors() {
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  return {
    error,
    fieldErrors,
    reset() {
      setError(null)
      setFieldErrors({})
    },
    capture(err: unknown) {
      const fields = apiFieldErrors(err)
      setFieldErrors(fields)
      setError(Object.keys(fields).length === 0 ? apiErrorMessage(err) : null)
    },
  }
}

/** Campos do aporte automático (desligado = sem valor, o que desliga no back-end). */
function autoFields(on: boolean, form: FormData) {
  if (!on) return { autoAmount: undefined, autoDay: undefined }
  const amount = parseAmount(form.get('autoAmount'))
  const day = Number(form.get('autoDay'))
  return {
    autoAmount: amount > 0 ? amount : undefined,
    autoDay: Number.isInteger(day) && day >= 1 && day <= 31 ? day : undefined,
  }
}

function GoalFormDialog({
  open,
  goal,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  goal?: Goal
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const [color, setColor] = useState(colorPalette[0])
  const [auto, setAuto] = useState(false)
  const [linked, setLinked] = useState(false)
  const errors = useFormErrors()

  useEffect(() => {
    if (!open) return
    setColor(goal?.color ?? colorPalette[0])
    setAuto(!!goal?.autoAmount)
    setLinked(!!goal?.linkedToInvestments)
    errors.reset()
  }, [open, goal])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const target = parseAmount(form.get('targetAmount'))
    const initial = parseAmount(form.get('initialAmount'))
    const income = parseAmount(form.get('passiveIncomeTarget'))
    const base: GoalRequest = {
      name: String(form.get('name')).trim(),
      description: String(form.get('description')).trim() || undefined,
      targetAmount: Number.isNaN(target) ? 0 : target,
      deadline: String(form.get('deadline')) || undefined,
      color,
      icon: goal?.icon ?? 'target',
      ...autoFields(auto && !linked, form),
      linkedToInvestments: linked,
      passiveIncomeTarget: linked && income > 0 ? income : undefined,
    }
    try {
      if (goal) await goalApi.update(goal.id, { ...base, status: goal.status })
      else
        await goalApi.create({
          ...base,
          initialAmount: Number.isNaN(initial) ? undefined : initial,
        })
      onOpenChange(false)
      onSaved()
    } catch (err) {
      // Limite do plano Grátis: a oferta do Premium abre no lugar do formulário.
      if (isPlanLimitError(err)) return onOpenChange(false)
      errors.capture(err)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {goal ? 'Editar meta' : 'Nova meta financeira'}
          </DialogTitle>
          <DialogDescription>
            Defina um objetivo e acompanhe sua evolução.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
          <Field
            label="Nome da meta"
            htmlFor="name"
            error={errors.fieldErrors.name}
          >
            <Input
              id="name"
              name="name"
              required
              maxLength={80}
              defaultValue={goal?.name}
              placeholder="Ex.: Reserva de emergência"
            />
          </Field>
          <Field
            label="Descrição (opcional)"
            htmlFor="description"
            error={errors.fieldErrors.description}
          >
            <Textarea
              id="description"
              name="description"
              rows={2}
              maxLength={255}
              defaultValue={goal?.description}
            />
          </Field>
          <div className="flex items-center gap-3 rounded-lg border p-3">
            <Switch id="linked" checked={linked} onCheckedChange={setLinked} />
            <Label
              htmlFor="linked"
              className="flex flex-col items-start gap-0.5 font-normal"
            >
              Acompanhar meus investimentos
              <span className="text-xs text-muted-foreground">
                O progresso segue o total da aba Investimentos, e você pode
                definir uma renda passiva por mês.
              </span>
            </Label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Valor alvo (R$)"
              htmlFor="targetAmount"
              error={errors.fieldErrors.targetAmount}
            >
              <Input
                id="targetAmount"
                name="targetAmount"
                inputMode="decimal"
                required
                defaultValue={amountToInput(goal?.targetAmount)}
              />
            </Field>
            {linked && (
              <Field
                label="Renda passiva por mês (R$)"
                htmlFor="passiveIncomeTarget"
                error={errors.fieldErrors.passiveIncomeTarget}
              >
                <Input
                  id="passiveIncomeTarget"
                  name="passiveIncomeTarget"
                  inputMode="decimal"
                  defaultValue={amountToInput(goal?.passiveIncomeTarget)}
                  placeholder="Ex.: 3.000,00"
                />
              </Field>
            )}
            {!goal && !linked && (
              <Field
                label="Já guardado (R$)"
                htmlFor="initialAmount"
                error={errors.fieldErrors.initialAmount}
              >
                <Input
                  id="initialAmount"
                  name="initialAmount"
                  inputMode="decimal"
                  placeholder="0,00"
                />
              </Field>
            )}
            <Field
              label="Prazo (opcional)"
              htmlFor="deadline"
              error={errors.fieldErrors.deadline}
            >
              <Input
                id="deadline"
                name="deadline"
                type="date"
                min={goal ? undefined : todayISO()}
                defaultValue={goal?.deadline}
              />
            </Field>
          </div>
          {!linked && (
            <div className="grid gap-3 rounded-lg border p-3">
              <div className="flex items-center gap-3">
                <Switch id="auto" checked={auto} onCheckedChange={setAuto} />
                <Label
                  htmlFor="auto"
                  className="flex flex-col items-start gap-0.5 font-normal"
                >
                  Aporte automático todo mês
                  <span className="text-xs text-muted-foreground">
                    O Nummia soma o valor na meta no dia escolhido, sem você
                    lembrar.
                  </span>
                </Label>
              </div>
              {auto && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    label="Guardar (R$)"
                    htmlFor="autoAmount"
                    error={errors.fieldErrors.autoAmount}
                  >
                    <Input
                      id="autoAmount"
                      name="autoAmount"
                      inputMode="decimal"
                      required
                      defaultValue={amountToInput(
                        goal?.autoAmount ?? goal?.monthlyAmountNeeded,
                      )}
                      placeholder="Ex.: 200,00"
                    />
                  </Field>
                  <Field
                    label="Todo dia"
                    htmlFor="autoDay"
                    error={errors.fieldErrors.autoDay}
                  >
                    <Input
                      id="autoDay"
                      name="autoDay"
                      type="number"
                      min={1}
                      max={31}
                      required
                      defaultValue={goal?.autoDay ?? 5}
                    />
                  </Field>
                </div>
              )}
            </div>
          )}
          <div className="grid gap-2">
            <Label>Cor</Label>
            <ColorPicker value={color} onChange={setColor} />
          </div>
          <FormError message={errors.error} />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit">{goal ? 'Salvar' : 'Criar meta'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ContributionDialog({
  goal,
  mode,
  onClose,
  onSaved,
}: {
  goal?: Goal
  mode: 'deposit' | 'withdraw'
  onClose: () => void
  onSaved: () => void
}) {
  const errors = useFormErrors()
  useEffect(() => {
    errors.reset()
  }, [goal])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!goal) return
    const form = new FormData(event.currentTarget)
    const amount = parseAmount(form.get('amount'))
    try {
      await goalApi.contribute(goal.id, {
        amount: mode === 'withdraw' ? -amount : amount,
        date: String(form.get('date')) || undefined,
        note: String(form.get('note')).trim() || undefined,
      })
      onClose()
      onSaved()
    } catch (err) {
      errors.capture(err)
    }
  }

  return (
    <Dialog open={!!goal} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {mode === 'deposit' ? 'Guardar dinheiro' : 'Resgatar dinheiro'}
          </DialogTitle>
          <DialogDescription>
            {goal?.name} · guardado: {formatCurrency(goal?.currentAmount ?? 0)}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
          <Field
            label="Valor (R$)"
            htmlFor="amount"
            error={errors.fieldErrors.amount}
          >
            <Input
              id="amount"
              name="amount"
              inputMode="decimal"
              required
              autoFocus
            />
          </Field>
          <Field label="Data" htmlFor="date" error={errors.fieldErrors.date}>
            <Input
              id="date"
              name="date"
              type="date"
              defaultValue={todayISO()}
            />
          </Field>
          <Field
            label="Observação (opcional)"
            htmlFor="note"
            error={errors.fieldErrors.note}
          >
            <Input id="note" name="note" maxLength={120} />
          </Field>
          <FormError message={errors.error} />
          <DialogFooter>
            <Button
              type="submit"
              variant={mode === 'withdraw' ? 'outline' : 'default'}
            >
              {mode === 'deposit' ? 'Guardar' : 'Resgatar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function HistoryDialog({
  goal,
  onClose,
}: {
  goal?: Goal
  onClose: () => void
}) {
  const [items, setItems] = useState<Array<Contribution> | null>(null)
  useEffect(() => {
    setItems(null)
    if (goal) goalApi.contributions(goal.id).then(setItems, () => setItems([]))
  }, [goal])
  return (
    <Dialog open={!!goal} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Histórico de aportes</DialogTitle>
          <DialogDescription>{goal?.name}</DialogDescription>
        </DialogHeader>
        {items === null ? (
          <Skeleton className="h-32" />
        ) : items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Nenhum aporte registrado.
          </p>
        ) : (
          <ul className="max-h-80 divide-y overflow-y-auto">
            {items.map((c) => (
              <li
                key={c.id}
                className="flex items-center justify-between gap-3 py-2.5 text-sm"
              >
                <div className="min-w-0">
                  <p>
                    {formatDate(c.date, {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </p>
                  {c.note && (
                    <p className="truncate text-xs text-muted-foreground">
                      {c.note}
                    </p>
                  )}
                </div>
                <span
                  className={cn(
                    'shrink-0 font-medium tabular-nums',
                    c.amount >= 0 ? 'text-income' : 'text-expense',
                  )}
                >
                  {c.amount >= 0 ? '+ ' : '− '}
                  {formatCurrency(Math.abs(c.amount))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Segundo alvo da meta ligada à carteira: a renda passiva por mês. */
function PassiveIncomeProgress({ goal, color }: { goal: Goal; color: string }) {
  const target = goal.passiveIncomeTarget
  if (!target) return null
  const income = goal.passiveIncome
  const progress = Math.min(100, ((income ?? 0) / target) * 100)
  // Quanto a carteira paga hoje e quanto precisaria pagar no tamanho da meta.
  const needed = (target / goal.targetAmount) * 100
  const current =
    income !== undefined && goal.currentAmount > 0
      ? (income / goal.currentAmount) * 100
      : undefined
  return (
    <div className="space-y-3 border-t pt-3">
      <p className="text-sm font-medium">Renda passiva por mês</p>
      {income === undefined ? (
        <p className="text-sm text-muted-foreground">
          Alvo de {formatCurrency(target)}. Importe a planilha de Movimentação
          da B3 em{' '}
          <Link to="/investimentos" className="text-primary underline">
            Investimentos
          </Link>{' '}
          para acompanhar.
        </p>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <Progress
              value={progress}
              className="h-2.5"
              aria-label="Renda passiva"
              indicatorStyle={{ backgroundColor: color }}
            />
            <span
              className="text-sm font-semibold tabular-nums"
              style={{ color }}
            >
              {formatPercent(progress)}
            </span>
          </div>
          <div className="flex flex-wrap justify-between gap-x-3 text-sm">
            <span className="font-medium tabular-nums">
              {formatCurrency(income)}
            </span>
            <span className="text-muted-foreground tabular-nums">
              {formatCurrency(target)}
            </span>
          </div>
        </>
      )}
      <p className="text-xs text-muted-foreground">
        {formatCurrency(target)} com {formatCurrency(goal.targetAmount)}{' '}
        investidos pedem {formatPercent(needed, 2)} ao mês em proventos.
        {current !== undefined &&
          ` Nos últimos 12 meses, sua carteira pagou em média ${formatPercent(current, 2)} do valor de hoje.`}
      </p>
    </div>
  )
}

const statusLabel: Record<GoalStatus, string> = {
  ACTIVE: 'Ativa',
  COMPLETED: 'Concluída',
  CANCELLED: 'Cancelada',
}

function GoalCard({
  goal,
  onEdit,
  onDeposit,
  onWithdraw,
  onSimulate,
  onHistory,
  onCancel,
  onRemove,
}: {
  goal: Goal
  onEdit: () => void
  onDeposit: () => void
  onWithdraw: () => void
  onSimulate: () => void
  onHistory: () => void
  onCancel: () => void
  onRemove: () => void
}) {
  const color = goal.color ?? 'var(--primary)'
  return (
    <Card>
      <CardHeader>
        <div className="flex min-w-0 items-start gap-3">
          <CategoryIcon
            icon={goal.icon}
            color={color}
            fallback={Target}
            className="size-10"
          />
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2">
              <span className="truncate leading-tight">{goal.name}</span>
              {goal.status !== 'ACTIVE' && (
                <Badge
                  variant={goal.status === 'COMPLETED' ? 'income' : 'outline'}
                >
                  {statusLabel[goal.status]}
                </Badge>
              )}
            </CardTitle>
            <CardDescription className="flex items-center gap-1">
              {goal.deadline ? (
                <>
                  <CalendarClock className="size-3.5" />
                  até{' '}
                  {formatDate(goal.deadline, {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </>
              ) : (
                'Sem prazo'
              )}
            </CardDescription>
            {goal.description && (
              <CardDescription>{goal.description}</CardDescription>
            )}
          </div>
        </div>
        <CardAction>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Ações de ${goal.name}`}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil /> Editar
              </DropdownMenuItem>
              {!goal.linkedToInvestments && (
                <DropdownMenuItem onSelect={onHistory}>
                  <History /> Histórico de aportes
                </DropdownMenuItem>
              )}
              {!goal.linkedToInvestments &&
                goal.currentAmount > 0 &&
                goal.status !== 'CANCELLED' && (
                  <DropdownMenuItem onSelect={onWithdraw}>
                    Resgatar dinheiro
                  </DropdownMenuItem>
                )}
              {goal.status === 'ACTIVE' && (
                <DropdownMenuItem onSelect={onCancel}>
                  <Ban /> Cancelar meta
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={onRemove}>
                <Trash2 /> Excluir
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </CardAction>
      </CardHeader>
      <CardContent className="flex-1 space-y-3">
        <div className="flex items-center gap-3">
          <Progress
            value={goal.progressPercentage}
            className="h-2.5"
            indicatorStyle={{ backgroundColor: color }}
          />
          <span
            className="text-sm font-semibold tabular-nums"
            style={{ color }}
          >
            {formatPercent(goal.progressPercentage)}
          </span>
        </div>
        <div className="flex flex-wrap justify-between gap-x-3 text-sm">
          <span className="font-medium tabular-nums">
            {formatCurrency(goal.currentAmount)}
          </span>
          <span className="text-muted-foreground tabular-nums">
            {formatCurrency(goal.targetAmount)}
          </span>
        </div>
        <PassiveIncomeProgress goal={goal} color={color} />
        <p className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">
          {goal.status === 'COMPLETED'
            ? 'Meta atingida! 🎉'
            : goal.status === 'CANCELLED'
              ? 'Meta cancelada.'
              : goal.monthlyAmountNeeded !== undefined
                ? goal.linkedToInvestments
                  ? goal.remainingAmount > 0
                    ? `Faltam ${formatCurrency(goal.remainingAmount)}: são ${formatCurrency(goal.monthlyAmountNeeded)} por mês até o prazo, sem contar o que os investimentos renderem.`
                    : 'Patrimônio atingido! Falta a renda passiva.'
                  : `Guarde ${formatCurrency(goal.monthlyAmountNeeded)} por mês para atingir a meta no prazo. Faltam ${formatCurrency(goal.remainingAmount)}.`
                : `Faltam ${formatCurrency(goal.remainingAmount)} para atingir a meta.`}
        </p>
        {goal.status === 'ACTIVE' && goal.autoAmount && goal.nextAutoDate && (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Repeat className="size-3.5 shrink-0" />
            Aporte automático de {formatCurrency(goal.autoAmount)} todo dia{' '}
            {goal.autoDay}. Próximo em {formatDate(goal.nextAutoDate)}.
          </p>
        )}
      </CardContent>
      {goal.status === 'ACTIVE' && (
        <CardFooter>
          <div className="flex w-full flex-wrap gap-2 *:flex-auto">
            {goal.linkedToInvestments ? (
              <Button variant="outline" asChild>
                <Link to="/investimentos">
                  <TrendingUp /> Ver investimentos
                </Link>
              </Button>
            ) : (
              <Button variant="outline" onClick={onDeposit}>
                <Plus /> Guardar dinheiro
              </Button>
            )}
            <Button
              variant="outline"
              aria-label={`Simular ${goal.name}`}
              onClick={onSimulate}
            >
              <Calculator /> Simular
            </Button>
          </div>
        </CardFooter>
      )}
    </Card>
  )
}

/** As metas de cada situação e as janelas que mexem nelas. */
function GoalList({
  creating,
  onCreatingChange,
}: {
  /** "Nova meta", que fica no topo da página. */
  creating: boolean
  onCreatingChange: (open: boolean) => void
}) {
  const [status, setStatus] = useState<GoalStatus>('ACTIVE')
  const [editing, setEditing] = useState<Goal | undefined>()
  const [contribution, setContribution] = useState<{
    goal?: Goal
    mode: 'deposit' | 'withdraw'
  }>({ mode: 'deposit' })
  const [history, setHistory] = useState<Goal | undefined>()
  const [simulated, setSimulated] = useState<Goal | undefined>()
  const [message, setMessage] = useState<string | null>(null)
  const { data, error, isLoading, reload } = useAsync(
    () => goalApi.list(status),
    [status],
    `metas|${status}`,
  )

  async function run(action: () => Promise<unknown>) {
    setMessage(null)
    try {
      await action()
      void reload()
    } catch (err) {
      setMessage(apiErrorMessage(err))
    }
  }

  return (
    <>
      <Tabs value={status} onValueChange={(v) => setStatus(v as GoalStatus)}>
        <TabsList aria-label="Situação das metas">
          <TabsTrigger value="ACTIVE">Ativas</TabsTrigger>
          <TabsTrigger value="COMPLETED">Concluídas</TabsTrigger>
          <TabsTrigger value="CANCELLED">Canceladas</TabsTrigger>
        </TabsList>
      </Tabs>
      <FormError message={message} />
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : isLoading && !data ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-64 rounded-xl" />
          ))}
        </div>
      ) : data?.length === 0 ? (
        <EmptyState
          title={
            status === 'ACTIVE'
              ? 'Você não tem metas ativas'
              : 'Nenhuma meta aqui'
          }
          description={
            status === 'ACTIVE'
              ? 'Crie uma meta para começar a planejar.'
              : undefined
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data?.map((goal) => (
            <GoalCard
              key={goal.id}
              goal={goal}
              onEdit={() => setEditing(goal)}
              onDeposit={() => setContribution({ goal, mode: 'deposit' })}
              onWithdraw={() => setContribution({ goal, mode: 'withdraw' })}
              onSimulate={() => setSimulated(goal)}
              onHistory={() => setHistory(goal)}
              onCancel={() => {
                if (window.confirm(`Cancelar a meta "${goal.name}"?`))
                  void run(() =>
                    goalApi.update(
                      goal.id,
                      toRequest(goal, { status: 'CANCELLED' }),
                    ),
                  )
              }}
              onRemove={() => {
                if (
                  window.confirm(
                    `Excluir a meta "${goal.name}" e todo o histórico?`,
                  )
                )
                  void run(() => goalApi.remove(goal.id))
              }}
            />
          ))}
        </div>
      )}
      <GoalFormDialog
        open={creating || !!editing}
        goal={editing}
        onOpenChange={(open) => {
          if (open) return
          setEditing(undefined)
          onCreatingChange(false)
        }}
        onSaved={reload}
      />
      <ContributionDialog
        goal={contribution.goal}
        mode={contribution.mode}
        onClose={() => setContribution((c) => ({ ...c, goal: undefined }))}
        onSaved={reload}
      />
      <GoalSimulatorDialog
        open={!!simulated}
        goal={simulated}
        onClose={() => setSimulated(undefined)}
      />
      <HistoryDialog goal={history} onClose={() => setHistory(undefined)} />
    </>
  )
}

function GoalsPage() {
  const { simular, aba } = Route.useSearch()
  const navigate = Route.useNavigate()
  const [creating, setCreating] = useState(false)
  return (
    <>
      <PageHeader
        title="Metas financeiras"
        description={
          aba
            ? 'Planeje quanto investir em cada mês e anote o que fez.'
            : 'Planeje seus objetivos e acompanhe o progresso.'
        }
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => void navigate({ search: { aba, simular: true } })}
            >
              <Calculator /> Simular
            </Button>
            {!aba && (
              <Button onClick={() => setCreating(true)}>
                <Plus /> Nova meta
              </Button>
            )}
          </>
        }
      />
      <Tabs
        value={aba ?? 'metas'}
        onValueChange={(v) =>
          void navigate({
            search: v === 'diario' ? { aba: 'diario' } : {},
            replace: true,
          })
        }
      >
        <TabsList aria-label="Partes de Metas">
          <TabsTrigger value="metas">
            <Target className="size-4" /> Minhas metas
          </TabsTrigger>
          <TabsTrigger value="diario">
            <NotebookPen className="size-4" /> Diário de aportes
          </TabsTrigger>
        </TabsList>
      </Tabs>
      {aba ? (
        <ContributionDiary />
      ) : (
        <GoalList creating={creating} onCreatingChange={setCreating} />
      )}
      <GoalSimulatorDialog
        open={!!simular}
        onClose={() => void navigate({ search: { aba }, replace: true })}
      />
    </>
  )
}
