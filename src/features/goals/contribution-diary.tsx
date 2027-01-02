import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Plus, Repeat, X } from 'lucide-react'
import { goalApi } from '#/api/api'
import type { ContributionPlanRequest, Goal } from '#/api/types'
import { Field } from '#/components/form'
import { ErrorState } from '#/components/layout/states'
import { FitValue } from '#/components/money'
import { MonthPicker } from '#/components/month-picker'
import { Button } from '#/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '#/components/ui/card'
import { Input } from '#/components/ui/input'
import { NativeSelect } from '#/components/ui/native-select'
import { Skeleton } from '#/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '#/components/ui/tabs'
import { Textarea } from '#/components/ui/textarea'
import {
  MAX_ITEMS,
  allocated,
  estimatePoints,
  goalGain,
  invested,
  loadDiaryGoal,
  planned,
  readAmount,
  readDraft,
  readRate,
  repeatDraft,
  saveDiaryGoal,
  toDrafts,
  toField,
} from '#/features/goals/diary'
import type { Draft, DraftItem, Drafts } from '#/features/goals/diary'
import { duration } from '#/features/goals/simulate'
import { loadDiary, useDiarySave } from '#/features/goals/use-diary-save'
import type { SaveStatus } from '#/features/goals/use-diary-save'
import { MARKET } from '#/features/investments/calculators'
import { Evolution } from '#/features/investments/calculators-panel'
import { useAsync } from '#/hooks/use-async'
import {
  cn,
  formatCurrency,
  formatMonth,
  formatPercent,
  parseISODate,
  toYearMonth,
} from '#/lib/utils'

const EMPTY: Draft = { total: '', note: '', items: [] }
const AMOUNT_ERROR = 'Valor inválido.'

const monthName = (month: string) =>
  new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(
    parseISODate(month),
  )
const itemColor = (index: number) => `var(--chart-${(index % 6) + 1})`

/** A divisão do mês em uma barra; o que falta dividir fica vazio. */
function SplitBar({ plan }: { plan: ContributionPlanRequest }) {
  const base = Math.max(plan.totalAmount, allocated(plan))
  return (
    <div
      className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted"
      aria-hidden
    >
      {base > 0 &&
        plan.items.map((item, i) => (
          <div
            key={i}
            style={{
              width: `${(item.amount / base) * 100}%`,
              backgroundColor: itemColor(i),
            }}
          />
        ))}
    </div>
  )
}

function ItemRow({
  item,
  index,
  total,
  onChange,
  onRemove,
}: {
  item: DraftItem
  index: number
  total: number
  onChange: (change: Partial<DraftItem>) => void
  onRemove: () => void
}) {
  const amount = readAmount(item.amount)
  const name = item.name.trim() || `investimento ${index + 1}`
  const field = (key: string) => `diary-${key}-${item.id}`
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_5.5rem_2.25rem] items-start gap-3 border-t pt-4 sm:grid-cols-[minmax(0,1fr)_8rem_6rem_2.25rem]">
      <Field
        label="Investimento"
        htmlFor={field('name')}
        className="max-sm:col-span-full"
      >
        <div className="relative">
          <span
            className="absolute top-1/2 left-3 size-2.5 -translate-y-1/2 rounded-[3px]"
            style={{ backgroundColor: itemColor(index) }}
          />
          <Input
            id={field('name')}
            className="pl-8"
            maxLength={80}
            value={item.name}
            placeholder="Ex.: CDB, FII, cripto"
            onChange={(e) => onChange({ name: e.target.value })}
          />
        </div>
      </Field>
      <Field
        label="Valor (R$)"
        htmlFor={field('amount')}
        error={amount === undefined ? AMOUNT_ERROR : undefined}
      >
        <Input
          id={field('amount')}
          inputMode="decimal"
          value={item.amount}
          placeholder="0,00"
          aria-invalid={amount === undefined}
          onChange={(e) => onChange({ amount: e.target.value })}
        />
      </Field>
      <Field
        label="% ao ano"
        htmlFor={field('rate')}
        error={readRate(item.rate) === undefined ? 'De 0 a 100.' : undefined}
      >
        <Input
          id={field('rate')}
          inputMode="decimal"
          value={item.rate}
          aria-invalid={readRate(item.rate) === undefined}
          onChange={(e) => onChange({ rate: e.target.value })}
        />
      </Field>
      <Button
        variant="ghost"
        size="icon"
        className="mt-5.5"
        aria-label={`Remover ${name}`}
        onClick={onRemove}
      >
        <X />
      </Button>
      <div className="col-span-full flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
        <label className="flex min-h-9 cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            className="size-4.5 accent-primary"
            aria-label={`Já investi em ${name}`}
            checked={item.invested !== undefined}
            onChange={(e) =>
              onChange({ invested: e.target.checked ? item.amount : undefined })
            }
          />
          Já investi
        </label>
        {item.invested === undefined ? (
          total > 0 &&
          amount !== undefined && (
            <span className="text-muted-foreground">
              {formatPercent((amount / total) * 100)} do mês
            </span>
          )
        ) : (
          <div className="flex items-center gap-2">
            <label
              htmlFor={field('invested')}
              className="text-muted-foreground"
            >
              Investi (R$)
            </label>
            <Input
              id={field('invested')}
              className="w-32"
              inputMode="decimal"
              value={item.invested}
              placeholder="0,00"
              aria-invalid={readAmount(item.invested) === undefined}
              onChange={(e) => onChange({ invested: e.target.value })}
            />
          </div>
        )}
      </div>
    </li>
  )
}

function SplitStatus({ plan }: { plan: ContributionPlanRequest }) {
  // Em centavos, para a soma de decimais não sobrar 0,0000001.
  const left =
    (Math.round(plan.totalAmount * 100) - Math.round(allocated(plan) * 100)) /
    100
  if (!plan.totalAmount && !plan.items.length) return null
  return (
    <p className="text-sm" aria-live="polite">
      {left === 0 ? (
        <span className="font-medium text-income">Tudo dividido.</span>
      ) : left > 0 ? (
        <>
          Falta dividir <strong>{formatCurrency(left)}</strong>.
        </>
      ) : (
        <span className="font-medium text-expense">
          A divisão passou {formatCurrency(-left)} do total.
        </span>
      )}
    </p>
  )
}

const saveLabel: Record<SaveStatus, string> = {
  idle: '',
  saving: 'Salvando...',
  saved: 'Salvo',
  invalid: 'Corrija o campo em vermelho para salvar.',
  error: '',
}

function MonthPlan({
  month,
  draft,
  plan,
  previous,
  onChange,
}: {
  month: string
  draft: Draft
  plan?: ContributionPlanRequest
  /** O plano mais recente antes deste mês, para repetir. */
  previous?: { month: string; draft: Draft }
  onChange: (change: Partial<Draft>) => void
}) {
  const total = plan ? planned(plan) : 0
  const blank = !draft.total && !draft.items.length

  function add() {
    const left = plan
      ? Math.round((plan.totalAmount - allocated(plan)) * 100) / 100
      : 0
    const id = crypto.randomUUID()
    onChange({
      items: [
        ...draft.items,
        { id, name: '', amount: left > 0 ? toField(left) : '', rate: '' },
      ],
    })
    // O campo só existe depois de a lista ser desenhada.
    requestAnimationFrame(() =>
      document.getElementById(`diary-name-${id}`)?.focus(),
    )
  }

  return (
    <Card>
      <CardContent className="grid gap-4">
        <Field
          label={`Em ${monthName(month)} vou investir (R$)`}
          htmlFor="diary-total"
          error={
            readAmount(draft.total) === undefined ? AMOUNT_ERROR : undefined
          }
        >
          <Input
            id="diary-total"
            inputMode="decimal"
            className="h-14 text-2xl font-semibold tabular-nums md:text-2xl"
            value={draft.total}
            placeholder="0,00"
            aria-invalid={readAmount(draft.total) === undefined}
            onChange={(e) => onChange({ total: e.target.value })}
          />
        </Field>
        {blank && previous && (
          <Button
            variant="outline"
            className="h-auto min-h-9 whitespace-normal"
            onClick={() => onChange(repeatDraft(previous.draft))}
          >
            <Repeat /> Repetir o plano de {formatMonth(previous.month)}
          </Button>
        )}
        {plan && !blank && (
          <>
            <SplitBar plan={plan} />
            <SplitStatus plan={plan} />
          </>
        )}
        {draft.items.length > 0 && (
          <ul className="grid gap-4">
            {draft.items.map((item, i) => (
              <ItemRow
                key={item.id}
                item={item}
                index={i}
                total={total}
                onChange={(change) =>
                  onChange({
                    items: draft.items.map((x) =>
                      x.id === item.id ? { ...x, ...change } : x,
                    ),
                  })
                }
                onRemove={() =>
                  onChange({
                    items: draft.items.filter((x) => x.id !== item.id),
                  })
                }
              />
            ))}
          </ul>
        )}
        {draft.items.length < MAX_ITEMS && (
          <Button
            variant="outline"
            className="justify-self-start"
            onClick={add}
          >
            <Plus /> Adicionar investimento
          </Button>
        )}
        <Field label="Anotação do mês" htmlFor="diary-note">
          <Textarea
            id="diary-note"
            rows={3}
            maxLength={500}
            value={draft.note}
            placeholder="Por que escolhi assim, o que quero lembrar"
            onChange={(e) => onChange({ note: e.target.value })}
          />
        </Field>
      </CardContent>
    </Card>
  )
}

/** A meta escolhida e até onde os aportes do plano a levariam. Nada aqui muda a meta. */
function GoalOutlook({
  goals,
  plan,
  years,
  repeat,
}: {
  goals: Array<Goal>
  plan?: ContributionPlanRequest
  years: number
  repeat: boolean
}) {
  const [goalId, setGoalId] = useState(loadDiaryGoal)
  const goal =
    goals.find((g) => g.id === goalId) ??
    goals.find((g) => g.linkedToInvestments) ??
    goals.at(0)
  if (!goal)
    return (
      <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
        <Link to="/metas" className="font-medium text-primary underline">
          Crie uma meta
        </Link>{' '}
        para ver aqui o quanto estes aportes aproximam você dela.
      </p>
    )

  const { currentAmount: current, targetAmount: target } = goal
  const at = (months: number) =>
    current +
    (plan ? goalGain(plan, months, repeat, !!goal.linkedToInvestments) : 0)
  const months = years * 12
  const expected = at(months)
  const percent = (value: number) => Math.min(100, (value / target) * 100)
  const now = percent(current)
  const after = percent(expected)
  // O mês em que a meta se cumpre, se for dentro do prazo escolhido.
  const arrival =
    current < target && expected >= target
      ? Array.from({ length: months }, (_, i) => i + 1).find(
          (m) => at(m) >= target,
        )
      : undefined
  const rows = [
    { label: 'Hoje', value: current, share: now, color: 'bg-chart-2' },
    {
      label: `Em ${years === 1 ? '1 ano' : `${years} anos`}`,
      value: expected,
      share: after,
      color: 'bg-primary',
    },
  ]

  return (
    <div className="grid grid-cols-1 gap-3 rounded-lg bg-muted p-3 text-sm">
      <Field label="Meta para atingir" htmlFor="diary-goal">
        <NativeSelect
          id="diary-goal"
          value={goal.id}
          onChange={(e) => {
            setGoalId(e.target.value)
            saveDiaryGoal(e.target.value)
          }}
        >
          {goals.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <div
        className="flex h-3 overflow-hidden rounded-full bg-border"
        aria-hidden
      >
        <div className={rows[0].color} style={{ width: `${now}%` }} />
        <div
          className={cn(
            rows[1].color,
            'transition-[width] duration-300 ease-ui motion-reduce:transition-none',
          )}
          style={{ width: `${Math.max(0, after - now)}%` }}
        />
      </div>
      <dl className="grid gap-1 tabular-nums" aria-live="polite">
        {rows.map((r) => (
          <div
            key={r.label}
            className="flex flex-wrap items-center justify-between gap-x-3"
          >
            <dt className="flex items-center gap-2 text-muted-foreground">
              <span className={cn('size-2.5 rounded-[3px]', r.color)} />
              {r.label}
            </dt>
            <dd className="ml-auto font-medium">
              {formatCurrency(r.value)} ({formatPercent(r.share, 1)})
            </dd>
          </div>
        ))}
        <div className="flex flex-wrap justify-between gap-x-3">
          <dt className="pl-4.5 text-muted-foreground">Meta</dt>
          <dd className="ml-auto font-medium">{formatCurrency(target)}</dd>
        </div>
      </dl>
      {arrival !== undefined && (
        <p className="font-medium text-income">
          Nesse ritmo, você chega à meta em {duration(arrival)}.
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        É só uma expectativa: o valor da sua meta não muda. Supõe que todo o
        plano vá para ela e não conta o rendimento do que você já tem.
      </p>
    </div>
  )
}

function Estimate({
  month,
  plan,
  goals,
}: {
  month: string
  plan?: ContributionPlanRequest
  /** Ausente se as metas não carregaram ou o mês já passou. */
  goals?: Array<Goal>
}) {
  const [repeat, setRepeat] = useState(false)
  const [years, setYears] = useState(5)
  const items = plan?.items.filter((i) => i.amount > 0) ?? []
  const points = estimatePoints(items, years, repeat)
  const end = points[points.length - 1]
  const term = years === 1 ? '1 ano' : `${years} anos`
  const withoutRate = items.filter((i) => i.annualRate === undefined).length

  return (
    <Card className="self-start">
      <CardHeader>
        <CardTitle>Quanto renderia</CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-4">
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {plan
              ? 'Adicione os investimentos do mês, com valor e taxa, para ver a estimativa.'
              : 'Corrija os campos do plano para ver a estimativa.'}
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <Tabs
                value={repeat ? 'todo' : 'um'}
                onValueChange={(v) => setRepeat(v === 'todo')}
              >
                <TabsList aria-label="Aportes da estimativa">
                  <TabsTrigger value="um">Só este mês</TabsTrigger>
                  <TabsTrigger value="todo">Repetindo todo mês</TabsTrigger>
                </TabsList>
              </Tabs>
              <Tabs
                value={String(years)}
                onValueChange={(v) => setYears(Number(v))}
              >
                <TabsList aria-label="Prazo da estimativa">
                  <TabsTrigger value="1">1 ano</TabsTrigger>
                  <TabsTrigger value="5">5 anos</TabsTrigger>
                  <TabsTrigger value="10">10 anos</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
            <div aria-live="polite">
              <p className="text-sm text-muted-foreground">
                {repeat
                  ? `Repetindo este plano por ${term}, você teria`
                  : `O aporte de ${monthName(month)} viraria, em ${term}`}
              </p>
              <FitValue size={2.25} textClassName="tracking-tight">
                {formatCurrency(end.balance)}
              </FitValue>
              <p className="text-sm font-medium text-income">
                {formatCurrency(end.balance - end.invested)} de rendimento
              </p>
            </div>
            <Evolution title="Com o passar do tempo" points={points} />
            {withoutRate > 0 && (
              <p className="text-sm text-muted-foreground">
                {withoutRate === 1
                  ? '1 investimento está sem taxa e entra na conta sem render.'
                  : `${withoutRate} investimentos estão sem taxa e entram na conta sem render.`}
              </p>
            )}
          </>
        )}
        {goals && (
          <GoalOutlook
            goals={goals}
            plan={plan}
            years={years}
            repeat={repeat}
          />
        )}
        <p className="text-xs text-muted-foreground">
          É uma estimativa, antes do imposto, com a taxa que você colocou em
          cada investimento. FIIs, ações e cripto não têm rendimento garantido e
          podem cair. Para comparar: em {MARKET.date}, a Selic estava em{' '}
          {formatPercent(MARKET.selic, 2)} e o CDI em{' '}
          {formatPercent(MARKET.cdi, 2)} ao ano.
        </p>
      </CardContent>
    </Card>
  )
}

function YearCard({
  month,
  drafts,
  onSelect,
}: {
  month: string
  drafts: Drafts
  onSelect: (month: string) => void
}) {
  const year = month.slice(0, 4)
  const months = Array.from({ length: 12 }, (_, i) => {
    const value = `${year}-${String(i + 1).padStart(2, '0')}`
    const draft = drafts[value]
    const plan = draft && readDraft(draft)
    return { value, planned: planned(plan), invested: invested(plan) }
  })
  const top = Math.max(1, ...months.flatMap((m) => [m.planned, m.invested]))
  const sum = (key: 'planned' | 'invested') =>
    formatCurrency(months.reduce((total, m) => total + m[key], 0))
  return (
    <Card>
      <CardHeader>
        <CardTitle>Meu ano de {year}</CardTitle>
        <p className="text-sm text-muted-foreground">
          Planejado {sum('planned')}, investido {sum('invested')}
        </p>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid grid-cols-6 gap-1 sm:grid-cols-12">
          {months.map((m) => (
            <button
              key={m.value}
              type="button"
              aria-pressed={m.value === month}
              aria-label={`${formatMonth(m.value)}: planejado ${formatCurrency(m.planned)}, investido ${formatCurrency(m.invested)}`}
              onClick={() => onSelect(m.value)}
              className={cn(
                'grid justify-items-center gap-1.5 rounded-lg py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring',
                m.value === month
                  ? 'bg-muted font-medium'
                  : 'hover:bg-muted/60',
              )}
            >
              <span className="relative block h-16 w-5 sm:h-24">
                {m.planned > 0 && (
                  <span
                    className="absolute inset-x-0 bottom-0 rounded border border-dashed border-muted-foreground"
                    style={{ height: `${(m.planned / top) * 100}%` }}
                  />
                )}
                {m.invested > 0 && (
                  <span
                    className="absolute inset-x-0 bottom-0 rounded bg-primary"
                    style={{ height: `${(m.invested / top) * 100}%` }}
                  />
                )}
              </span>
              {monthName(m.value).slice(0, 3)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px] border border-dashed border-muted-foreground" />
            Planejado
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px] bg-primary" />
            Investido de verdade
          </span>
        </div>
      </CardContent>
    </Card>
  )
}

/** Diário de aportes: o plano de cada mês, quanto renderia e o que foi feito. */
export function ContributionDiary() {
  const currentMonth = toYearMonth(new Date())
  const [month, setMonth] = useState(currentMonth)
  const [drafts, setDrafts] = useState<Drafts>()
  const { data, error, reload } = useAsync(loadDiary)
  // A meta é um extra: se não carregar, o diário funciona sem ela.
  const { data: goals } = useAsync(() =>
    goalApi.list('ACTIVE').catch(() => undefined),
  )
  const saving = useDiarySave()

  useEffect(() => {
    if (data) setDrafts(toDrafts(data))
  }, [data])

  if (error) return <ErrorState error={error} onRetry={reload} />
  if (!drafts)
    return (
      <div className="grid gap-4 xl:grid-cols-[5fr_4fr]">
        <Skeleton className="h-96 rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    )

  const draft = drafts[month] ?? EMPTY
  const plan = readDraft(draft)
  const previousMonth = Object.keys(drafts)
    .filter((m) => m < month && !!drafts[m]?.items.length)
    .sort()
    .at(-1)
  const previous = previousMonth ? drafts[previousMonth] : undefined

  function change(part: Partial<Draft>) {
    const next = { ...draft, ...part }
    setDrafts((all) => ({ ...all, [month]: next }))
    saving.save(month, next)
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="max-sm:w-full">
          <MonthPicker value={month} onChange={setMonth} allowFuture />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          {plan && planned(plan) > 0 && (
            <span className="tabular-nums">
              Investido: {formatCurrency(invested(plan))} de{' '}
              {formatCurrency(planned(plan))}
            </span>
          )}
          <span
            role="status"
            className={cn(
              (saving.status === 'invalid' || saving.status === 'error') &&
                'text-destructive',
            )}
          >
            {saving.status === 'error'
              ? `Não foi salvo. ${saving.error}`
              : saveLabel[saving.status]}
          </span>
          {saving.status === 'error' && (
            <Button size="sm" variant="outline" onClick={saving.flush}>
              Tentar de novo
            </Button>
          )}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]">
        <MonthPlan
          month={month}
          draft={draft}
          plan={plan}
          previous={
            previousMonth && previous
              ? { month: previousMonth, draft: previous }
              : undefined
          }
          onChange={change}
        />
        <Estimate
          month={month}
          plan={plan}
          goals={month >= currentMonth ? goals : undefined}
        />
      </div>
      <YearCard month={month} drafts={drafts} onSelect={setMonth} />
    </>
  )
}
