import { useState } from 'react'
import type { ReactNode } from 'react'
import {
  Coins,
  Landmark,
  Scale,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Field } from '#/components/form'
import { FitValue } from '#/components/money'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card'
import { Input } from '#/components/ui/input'
import { NativeSelect } from '#/components/ui/native-select'
import { Switch } from '#/components/ui/switch'
import type { Goal } from '#/api/types'
import { duration } from '#/features/goals/simulate'
import {
  MARKET,
  MAX_MONTHS,
  balanceForMonthlyIncome,
  inflationPlus,
  monthlyToBalance,
  monthsToBalance,
  percentOfCdi,
  presentValue,
  simulate,
  simulateDividends,
} from '#/features/investments/calculators'
import type {
  DividendRates,
  Plan,
  Simulation,
  Tax,
  YearPoint,
} from '#/features/investments/calculators'
import {
  amountToInput,
  cn,
  formatCompactCurrency,
  formatCurrency,
  formatPercent,
  parseAmount,
  parseISODate,
} from '#/lib/utils'

// Selic, CDI e inflação ficam em MARKET (calculators.ts).
const DEFAULTS = {
  initial: '1.000',
  monthly: '300',
  term: '10',
  termUnit: 'years',
  inflation: amountToInput(MARKET.inflation),
  selic: amountToInput(MARKET.selic),
  cdi: amountToInput(MARKET.cdi),
  // Juros compostos
  rate: '9',
  // Tesouro Direto (taxas de 21/12/2026)
  bond: 'selic',
  spread: '0,11',
  fixed: '13,59',
  real: '7,47',
  // CDB x LCI/LCA
  index: 'cdi',
  cdb: '100',
  lci: '90',
  lciIssue: '2027',
  // Proventos
  asset: 'fii',
  yield: '10',
  growth: '0',
  price: '',
  target: '1.000',
}
type Values = typeof DEFAULTS
type Key = keyof Values

const CALCULATORS = [
  {
    id: 'compound',
    label: 'Juros compostos',
    icon: TrendingUp,
    description: 'Quanto o dinheiro vira com aportes, uma taxa e o tempo.',
  },
  {
    id: 'treasury',
    label: 'Tesouro Direto',
    icon: Landmark,
    description: 'Selic, Prefixado ou IPCA+, já sem o imposto e a taxa da B3.',
  },
  {
    id: 'cdb',
    label: 'CDB x LCI/LCA',
    icon: Scale,
    description: 'Qual dos dois deixa mais dinheiro depois do imposto.',
  },
  {
    id: 'dividends',
    label: 'Proventos e metas',
    icon: Coins,
    description:
      'Sua meta de renda por mês com FIIs e ações, e até onde chega.',
  },
] as const satisfies ReadonlyArray<{
  id: string
  label: string
  icon: LucideIcon
  description: string
}>
const GOAL_VIEW = {
  id: 'goal',
  label: 'Minha meta',
  icon: Target,
  description: 'Quando você chega lá com o que já tem investido.',
} as const
type CalculatorId = (typeof CALCULATORS)[number]['id']

/** Com uma meta escolhida, os campos já começam com os números dela. */
function startValues(goal?: Goal): Values {
  if (!goal) return DEFAULTS
  const monthly = goal.autoAmount ?? goal.monthlyAmountNeeded
  // Conta os meses do calendário, como o "Guarde … por mês" do cartão da meta.
  const now = new Date()
  const end = goal.deadline ? parseISODate(goal.deadline) : now
  const months =
    (end.getFullYear() - now.getFullYear()) * 12 +
    end.getMonth() -
    now.getMonth()
  return {
    ...DEFAULTS,
    initial: goal.currentAmount > 0 ? amountToInput(goal.currentAmount) : '',
    ...(monthly !== undefined && { monthly: amountToInput(monthly) }),
    ...(months >= 1 &&
      months <= MAX_MONTHS && { term: String(months), termUnit: 'months' }),
    ...(goal.passiveIncomeTarget && {
      target: amountToInput(goal.passiveIncomeTarget),
    }),
  }
}

const MAX_AMOUNT = 1_000_000_000

interface FormContext {
  values: Values
  set: (change: Partial<Values>) => void
  plan?: Plan
  inflation?: number
}

/** Número digitado, ou ausente se estiver fora do limite. Vazio vale zero em valores (R$). */
function readNumber(text: string, min: number, max: number, blank?: number) {
  const value = text.trim() ? parseAmount(text) : (blank ?? NaN)
  return value >= min && value <= max ? value : undefined
}
const readAmount = (text: string) => readNumber(text, 0, MAX_AMOUNT, 0)
const readRate = (text: string, max = 100, min = 0) =>
  readNumber(text, min, max)

// ---------- Campos ----------

function NumberField({
  form,
  name,
  label,
  hint,
  max = 100,
  min = 0,
  amount = false,
  placeholder,
}: {
  form: FormContext
  name: Key
  label: string
  hint?: string
  max?: number
  min?: number
  /** Valor em reais: aceita vazio. */
  amount?: boolean
  placeholder?: string
}) {
  const text = form.values[name]
  const valid =
    (amount ? readAmount(text) : readNumber(text, min, max)) !== undefined
  const id = `calc-${name}`
  return (
    <Field
      label={label}
      htmlFor={id}
      hint={hint}
      error={
        valid
          ? undefined
          : amount
            ? 'Informe um valor até R$ 1 bilhão.'
            : `Informe um número entre ${min} e ${max}.`
      }
    >
      <Input
        id={id}
        inputMode={min < 0 ? 'text' : 'decimal'}
        value={text}
        placeholder={placeholder}
        aria-invalid={!valid}
        onChange={(e) => form.set({ [name]: e.target.value })}
      />
    </Field>
  )
}

function PlanFields({ form }: { form: FormContext }) {
  const { values, set } = form
  const maxTerm = values.termUnit === 'years' ? MAX_MONTHS / 12 : MAX_MONTHS
  return (
    <>
      <NumberField
        form={form}
        name="initial"
        label="Valor inicial (R$)"
        amount
      />
      <NumberField
        form={form}
        name="monthly"
        label="Aporte por mês (R$)"
        amount
      />
      <Field
        label="Prazo"
        htmlFor="calc-term"
        error={
          readTerm(values) === undefined
            ? `Informe um número inteiro de 1 a ${maxTerm}.`
            : undefined
        }
      >
        <div className="grid grid-cols-2 gap-2">
          <Input
            id="calc-term"
            inputMode="numeric"
            value={values.term}
            onChange={(e) => set({ term: e.target.value })}
          />
          <NativeSelect
            aria-label="Unidade do prazo"
            value={values.termUnit}
            onChange={(e) => set({ termUnit: e.target.value })}
          >
            <option value="years">anos</option>
            <option value="months">meses</option>
          </NativeSelect>
        </div>
      </Field>
    </>
  )
}

function InflationField({ form }: { form: FormContext }) {
  return (
    <NumberField
      form={form}
      name="inflation"
      label="Inflação, IPCA (% ao ano)"
      hint="Foi 4,82% nos 12 meses até novembro de 2026."
    />
  )
}

function readTerm(values: Values) {
  const months =
    Number(values.term.trim() || NaN) * (values.termUnit === 'years' ? 12 : 1)
  return Number.isInteger(months) && months >= 1 && months <= MAX_MONTHS
    ? months
    : undefined
}

function readPlan(values: Values): Plan | undefined {
  const initial = readAmount(values.initial)
  const monthly = readAmount(values.monthly)
  const months = readTerm(values)
  return initial === undefined || monthly === undefined || months === undefined
    ? undefined
    : { initial, monthly, months }
}

// ---------- Resultados ----------

function Stat({
  label,
  value,
  hint,
  tone,
  size = 1.125,
}: {
  label: string
  value: string
  hint?: string
  tone?: string
  size?: number
}) {
  return (
    <div className="min-w-0 rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <FitValue size={size} textClassName={tone}>
        {value}
      </FitValue>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

const pointLabel = (month: number) =>
  month === 0 ? 'Hoje' : month % 12 === 0 ? `${month / 12}a` : `${month}m`

/** Na tabela, valor muito longo não cabe no celular: vai abreviado. */
const tableAmount = (value: number) =>
  value >= 10_000_000 ? formatCompactCurrency(value) : formatCurrency(value)

export function Evolution({
  title,
  points,
  note,
}: {
  title: string
  points: Array<YearPoint>
  note?: string
}) {
  const data = points.map((p) => ({
    month: p.month,
    // Com desvalorização o saldo fica abaixo do investido: a barra mostra só o saldo.
    invested: Math.min(p.invested, p.balance),
    earned: Math.max(0, p.balance - p.invested),
  }))
  return (
    <div className="space-y-3">
      <div>
        <p className="text-sm font-medium">{title}</p>
        {note && <p className="text-xs text-muted-foreground">{note}</p>}
      </div>
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="month"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            stroke="var(--muted-foreground)"
            fontSize={12}
            tickFormatter={pointLabel}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={72}
            stroke="var(--muted-foreground)"
            fontSize={12}
            tickFormatter={(v: number) => formatCompactCurrency(v)}
          />
          <Tooltip
            cursor={{ fill: 'var(--muted)', opacity: 0.6 }}
            contentStyle={{
              background: 'var(--popover)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              fontSize: 13,
            }}
            itemStyle={{ color: 'var(--popover-foreground)' }}
            labelStyle={{ color: 'var(--popover-foreground)' }}
            labelFormatter={(m) =>
              Number(m) === 0 ? 'Hoje' : `Depois de ${duration(Number(m))}`
            }
            formatter={(value, name) => [formatCurrency(Number(value)), name]}
          />
          <Legend
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: 12 }}
            formatter={(name) => (
              <span className="text-muted-foreground">{name}</span>
            )}
          />
          <Bar
            dataKey="invested"
            name="Você investiu"
            stackId="total"
            fill="var(--chart-2)"
            stroke="var(--card)"
            maxBarSize={28}
          />
          <Bar
            dataKey="earned"
            name="Rendimento"
            stackId="total"
            fill="var(--chart-1)"
            stroke="var(--card)"
            radius={[4, 4, 0, 0]}
            maxBarSize={28}
          />
        </BarChart>
      </ResponsiveContainer>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">
          Ver em tabela
        </summary>
        <table className="mt-2 w-full text-right text-xs tabular-nums">
          <thead className="text-muted-foreground">
            <tr>
              <th className="py-1 text-left font-medium">Tempo</th>
              <th className="py-1 font-medium">Investido</th>
              <th className="py-1 font-medium">Saldo</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {points.map((p) => (
              <tr key={p.month}>
                <td className="py-1 text-left">
                  {p.month === 0 ? 'Hoje' : duration(p.month)}
                </td>
                <td className="py-1">{tableAmount(p.invested)}</td>
                <td className="py-1">{tableAmount(p.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  )
}

function InTodaysMoney({ value, form }: { value: number; form: FormContext }) {
  if (!form.plan || form.inflation === undefined) return null
  return (
    <p className="rounded-lg bg-muted p-3 text-sm">
      Em dinheiro de hoje, isso compra o mesmo que{' '}
      <strong>
        {formatCurrency(presentValue(value, form.inflation, form.plan.months))}
      </strong>
      , com inflação de {formatPercent(form.inflation, 2)} ao ano.
    </p>
  )
}

function NetResult({
  result,
  form,
  withTreasuryFee = false,
  withTax = true,
}: {
  result: Simulation
  form: FormContext
  withTreasuryFee?: boolean
  withTax?: boolean
}) {
  const months = form.plan!.months
  return (
    <>
      <Stat
        label={`Depois de ${duration(months)} você teria`}
        value={formatCurrency(result.net)}
        hint={withTax ? 'Já descontados os impostos e taxas' : undefined}
        tone="text-income"
        size={2}
      />
      <div className="grid grid-cols-2 gap-3">
        <Stat label="Você investiu" value={formatCurrency(result.invested)} />
        <Stat
          label={withTax ? 'Rendimento bruto' : 'Rendimento'}
          value={formatCurrency(result.gross - result.invested)}
        />
        {withTax && (
          <Stat
            label="Imposto de renda"
            value={formatCurrency(result.incomeTax)}
          />
        )}
        {withTreasuryFee && (
          <Stat label="Taxa da B3" value={formatCurrency(result.custodyFee)} />
        )}
      </div>
      <InTodaysMoney value={result.net} form={form} />
    </>
  )
}

/** Campos de um lado, resultado do outro. */
function Layout({
  title,
  description,
  fields,
  footnote,
  children,
}: {
  title: string
  description: string
  fields: ReactNode
  footnote: ReactNode
  /** Ausente enquanto algum campo está inválido. */
  children?: ReactNode
}) {
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
          {fields}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Resultado</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4">
          {children ?? (
            <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
              Preencha os campos para ver o resultado.
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            É uma simulação, não uma recomendação de investimento nem uma
            promessa de rendimento. Supõe as mesmas taxas o tempo todo e o
            aporte no fim de cada mês. {footnote}
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

const GROSS_NOTE = 'Saldo antes de descontar impostos e taxas.'

// ---------- Calculadoras ----------

function CompoundCalculator({ form }: { form: FormContext }) {
  const rate = readRate(form.values.rate)
  const result =
    form.plan && rate !== undefined ? simulate(form.plan, rate) : undefined
  return (
    <Layout
      title="Juros compostos"
      description="Para qualquer investimento com uma taxa anual."
      fields={
        <>
          <PlanFields form={form} />
          <NumberField form={form} name="rate" label="Taxa (% ao ano)" />
          <InflationField form={form} />
        </>
      }
      footnote="Não desconta imposto: para isso, use as outras calculadoras."
    >
      {result && (
        <>
          <NetResult result={result} form={form} withTax={false} />
          <Evolution title="Ano a ano" points={result.points} />
        </>
      )}
    </Layout>
  )
}

function TreasuryCalculator({ form }: { form: FormContext }) {
  const { values, set, plan, inflation } = form
  const { bond } = values
  const selic = readRate(values.selic)
  const spread = readRate(values.spread, 10)
  const fixed = readRate(values.fixed)
  const real = readRate(values.real)
  const rate =
    bond === 'selic'
      ? selic !== undefined && spread !== undefined
        ? selic + spread
        : undefined
      : bond === 'fixed'
        ? fixed
        : real !== undefined && inflation !== undefined
          ? inflationPlus(inflation, real)
          : undefined
  const result =
    plan && rate !== undefined
      ? simulate(plan, rate, {
          tax: 'regressive',
          custody: bond === 'selic' ? 'selic' : 'treasury',
        })
      : undefined
  return (
    <Layout
      title="Tesouro Direto"
      description="Para os títulos que pagam tudo no vencimento."
      fields={
        <>
          <Field label="Título" htmlFor="calc-bond">
            <NativeSelect
              id="calc-bond"
              value={bond}
              onChange={(e) => set({ bond: e.target.value })}
            >
              <option value="selic">Tesouro Selic</option>
              <option value="fixed">Tesouro Prefixado</option>
              <option value="ipca">Tesouro IPCA+</option>
            </NativeSelect>
          </Field>
          <PlanFields form={form} />
          {bond === 'selic' && (
            <>
              <NumberField
                form={form}
                name="selic"
                label="Selic (% ao ano)"
                hint={`Selic de ${MARKET.date}.`}
              />
              <NumberField
                form={form}
                name="spread"
                label="Taxa além da Selic (% ao ano)"
                max={10}
              />
            </>
          )}
          {bond === 'fixed' && (
            <NumberField
              form={form}
              name="fixed"
              label="Taxa do título (% ao ano)"
              hint="Prefixado 2029 em 21/12/2026. Muda todo dia: veja a atual no site do Tesouro."
            />
          )}
          {bond === 'ipca' && (
            <NumberField
              form={form}
              name="real"
              label="Taxa além do IPCA (% ao ano)"
              hint="IPCA+ 2032 em 21/12/2026. Muda todo dia: veja a atual no site do Tesouro."
            />
          )}
          <InflationField form={form} />
        </>
      }
      footnote="Conta o imposto da tabela regressiva (22,5% a 15%) e a taxa da B3 de 0,20% ao ano, que no Tesouro Selic só vale para o que passa de R$ 10 mil. Quem vende Prefixado ou IPCA+ antes do vencimento pode receber mais ou menos que isso."
    >
      {result && (
        <>
          <NetResult result={result} form={form} withTreasuryFee />
          <Evolution
            title="Ano a ano"
            points={result.points}
            note={GROSS_NOTE}
          />
        </>
      )}
    </Layout>
  )
}

const INDEXES = {
  cdi: { label: '% do CDI', unit: '% do CDI', cdb: '100', lci: '90' },
  fixed: { label: 'Prefixado', unit: '% ao ano', cdb: '13,5', lci: '12' },
  ipca: { label: 'IPCA +', unit: 'IPCA + % ao ano', cdb: '7', lci: '6' },
}
type IndexId = keyof typeof INDEXES

function CdbCalculator({ form }: { form: FormContext }) {
  const { values, set, plan, inflation } = form
  const index = values.index as IndexId
  const maxRate = index === 'cdi' ? 300 : 100
  const cdi = readRate(values.cdi)

  function annualRate(text: string) {
    const rate = readRate(text, maxRate)
    if (rate === undefined) return undefined
    if (index === 'fixed') return rate
    if (index === 'cdi')
      return cdi === undefined ? undefined : percentOfCdi(cdi, rate)
    return inflation === undefined ? undefined : inflationPlus(inflation, rate)
  }

  const cdbRate = annualRate(values.cdb)
  const lciRate = annualRate(values.lci)
  const lciTax: Tax = values.lciIssue === '2026' ? 'lciInitialExempt' : 'lci'
  const options =
    plan && cdbRate !== undefined && lciRate !== undefined
      ? [
          {
            name: 'CDB',
            result: simulate(plan, cdbRate, { tax: 'regressive' }),
          },
          { name: 'LCI/LCA', result: simulate(plan, lciRate, { tax: lciTax }) },
        ]
      : undefined
  const best =
    options &&
    (options[0].result.net >= options[1].result.net ? options[0] : options[1])
  const difference = options
    ? Math.abs(options[0].result.net - options[1].result.net)
    : 0
  const tie = difference < 0.01

  return (
    <Layout
      title="CDB x LCI/LCA"
      description="Coloque as taxas que o banco ou a corretora oferece."
      fields={
        <>
          <PlanFields form={form} />
          <Field label="Rentabilidade" htmlFor="calc-index">
            <NativeSelect
              id="calc-index"
              value={index}
              onChange={(e) => {
                const next = e.target.value as IndexId
                set({
                  index: next,
                  cdb: INDEXES[next].cdb,
                  lci: INDEXES[next].lci,
                })
              }}
            >
              {Object.entries(INDEXES).map(([id, { label }]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <NumberField
            form={form}
            name="cdb"
            label={`CDB (${INDEXES[index].unit})`}
            max={maxRate}
          />
          <NumberField
            form={form}
            name="lci"
            label={`LCI/LCA (${INDEXES[index].unit})`}
            max={maxRate}
          />
          {index === 'cdi' && (
            <NumberField
              form={form}
              name="cdi"
              label="CDI (% ao ano)"
              hint={`CDI de ${MARKET.date}.`}
            />
          )}
          <Field
            label="Quando a LCI/LCA foi emitida"
            htmlFor="calc-lciIssue"
            hint="As emitidas a partir de 2027 pagam 5% de imposto. As anteriores seguem isentas, mas os aportes por mês compram títulos novos."
          >
            <NativeSelect
              id="calc-lciIssue"
              value={values.lciIssue}
              onChange={(e) => set({ lciIssue: e.target.value })}
            >
              <option value="2027">A partir de 2027</option>
              <option value="2026">Até 31/12/2026</option>
            </NativeSelect>
          </Field>
          <InflationField form={form} />
        </>
      }
      footnote="No CDB, conta o imposto da tabela regressiva (22,5% a 15%). LCI e LCA têm um prazo mínimo em que não dá para resgatar: confira antes de investir."
    >
      {options && best && (
        <>
          <div className="flex items-start gap-2 rounded-lg bg-income/10 p-3 text-sm">
            <Trophy className="mt-0.5 size-4 shrink-0 text-income" />
            <p className="min-w-0">
              {tie ? (
                'Os dois rendem o mesmo.'
              ) : (
                <>
                  <strong>{best.name}</strong> rende{' '}
                  <strong>{formatCurrency(difference)}</strong> a mais em{' '}
                  {duration(plan!.months)}, já sem o imposto.
                </>
              )}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {options.map(({ name, result }) => (
              <Stat
                key={name}
                label={`${name}: você teria`}
                value={formatCurrency(result.net)}
                hint={
                  result.incomeTax > 0
                    ? `Imposto: ${formatCurrency(result.incomeTax)}`
                    : 'Sem imposto'
                }
                tone={name === best.name ? 'text-income' : undefined}
                size={1.5}
              />
            ))}
          </div>
          <Stat
            label="Você investiu"
            value={formatCurrency(best.result.invested)}
          />
          <InTodaysMoney value={best.result.net} form={form} />
          <Evolution
            title={`${best.name} ano a ano`}
            points={best.result.points}
            note={GROSS_NOTE}
          />
        </>
      )}
    </Layout>
  )
}

/** Sem arredondar para cima: 99,9% ainda não é a meta concluída. */
const goalPercent = (income: number, target: number) =>
  Math.floor((income / target) * 100 + 1e-9)

/** Quanto da meta de renda a simulação alcança no fim do prazo. */
function GoalProgress({
  target,
  income,
  term,
}: {
  target: number
  income: number
  term: number
}) {
  const percent = goalPercent(income, target)
  const done = percent >= 100
  const filled = Math.min(100, (income / target) * 100)
  const percentText =
    percent > 999
      ? '+999%'
      : percent === 0 && income > 0
        ? '<1%'
        : `${percent}%`
  return (
    <div className="grid justify-items-center gap-4 rounded-lg border p-4 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
      <div
        role="img"
        aria-label={`${percentText} da meta em ${duration(term)}`}
        className="relative size-40"
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart accessibilityLayer={false}>
            <Pie
              data={[{ value: filled }, { value: 100 - filled }]}
              dataKey="value"
              innerRadius="72%"
              outerRadius="100%"
              startAngle={90}
              endAngle={-270}
              stroke="none"
              isAnimationActive={false}
            >
              <Cell fill="var(--chart-1)" />
              <Cell fill="var(--muted)" />
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-semibold tabular-nums">
            {percentText}
          </span>
          <span className="text-xs text-muted-foreground">da meta</span>
        </div>
      </div>
      <div className="w-full min-w-0 space-y-2 max-sm:text-center">
        <p className="font-semibold">
          {done
            ? `Meta concluída em ${duration(term)}`
            : `Em ${duration(term)} você chega a ${percentText} da meta`}
        </p>
        <div>
          <p className="text-xs text-muted-foreground">
            Você receberia por mês
          </p>
          <FitValue size={1.75} textClassName="text-income">
            {formatCurrency(income)}
          </FitValue>
        </div>
        <p className="text-sm text-muted-foreground">
          Meta: {formatCurrency(target)} por mês.{' '}
          {done
            ? income - target >= 0.01 &&
              `Passa ${formatCurrency(income - target)}.`
            : `Faltam ${formatCurrency(target - income)}.`}
        </p>
      </div>
    </div>
  )
}

/** O que é preciso para cumprir a meta: patrimônio, aporte e tempo. */
function GoalPath({
  plan,
  rates,
  target,
  income,
  units,
  price,
}: {
  plan: Plan
  rates: DividendRates
  target: number
  income: number
  units: string
  price?: number
}) {
  const needed = balanceForMonthlyIncome(target, rates.yield)
  if (needed === undefined)
    return (
      <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
        Informe os proventos por ano para fazer a conta da meta.
      </p>
    )
  const months = monthsToBalance(plan, rates, needed)
  const monthly = monthlyToBalance(plan, rates, needed)
  const done = goalPercent(income, target) >= 100
  return (
    <div className="space-y-1 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
      <p className="font-medium">
        {done ? 'Sobre a sua meta' : 'Para concluir a meta'}
      </p>
      <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
        <li>
          Receber {formatCurrency(target)} por mês pede{' '}
          <strong>{formatCurrency(needed)}</strong> investidos
          {!!price &&
            `, ou ${Math.ceil(needed / price).toLocaleString('pt-BR')} ${units} no preço de hoje`}
          .
        </li>
        {!done && (
          <li>
            Para chegar em {duration(plan.months)}, invista{' '}
            <strong>{formatCurrency(monthly)}</strong> por mês.
          </li>
        )}
        <li>
          {months === undefined
            ? `Com ${formatCurrency(plan.monthly)} por mês, não chega em 50 anos.`
            : months === 0
              ? 'Com o valor inicial você já chega lá.'
              : `Com ${formatCurrency(plan.monthly)} por mês, você chega em ${duration(months)}.`}
        </li>
      </ul>
    </div>
  )
}

function DividendCalculator({
  form,
  reinvest,
  onReinvestChange,
}: {
  form: FormContext
  reinvest: boolean
  onReinvestChange: (value: boolean) => void
}) {
  const { values, set, plan } = form
  const isFii = values.asset === 'fii'
  const units = isFii ? 'cotas' : 'ações'
  const annualYield = readRate(values.yield)
  const growth = readRate(values.growth, 100, -50)
  const price = readAmount(values.price)
  const target = readAmount(values.target)
  const rates =
    annualYield !== undefined && growth !== undefined
      ? { yield: annualYield, growth, reinvest }
      : undefined
  const result = plan && rates ? simulateDividends(plan, rates) : undefined

  return (
    <Layout
      title="Proventos de FIIs e ações"
      description="Quanto a carteira pode pagar por mês e quando você chega à renda que quer."
      fields={
        <>
          <Field label="Tipo" htmlFor="calc-asset">
            <NativeSelect
              id="calc-asset"
              value={values.asset}
              onChange={(e) =>
                set({
                  asset: e.target.value,
                  yield: e.target.value === 'fii' ? '10' : '6',
                })
              }
            >
              <option value="fii">FIIs (fundos imobiliários)</option>
              <option value="stock">Ações</option>
            </NativeSelect>
          </Field>
          <NumberField
            form={form}
            name="target"
            label="Meta de renda por mês (R$)"
            hint="Quanto você quer receber de proventos no fim do prazo."
            amount
          />
          <PlanFields form={form} />
          <NumberField
            form={form}
            name="yield"
            label="Proventos (% ao ano)"
            hint="Valor de exemplo. É o dividend yield (DY) de 12 meses do ativo."
          />
          <NumberField
            form={form}
            name="growth"
            label="Valorização (% ao ano)"
            min={-50}
            hint={`Quanto o preço das ${units} sobe por ano. Zero é o mais cauteloso.`}
          />
          <div className="flex items-center justify-between gap-3 self-start rounded-lg border p-3">
            <label htmlFor="calc-reinvest" className="text-sm font-medium">
              Reinvestir os proventos
            </label>
            <Switch
              id="calc-reinvest"
              checked={reinvest}
              onCheckedChange={onReinvestChange}
            />
          </div>
          <NumberField
            form={form}
            name="price"
            label={`Preço de cada ${isFii ? 'cota' : 'ação'} (R$, opcional)`}
            hint={`Para saber quantas ${units} são necessárias.`}
            placeholder="Ex.: 100,00"
            amount
          />
          <InflationField form={form} />
        </>
      }
      footnote={
        isFii
          ? 'Os rendimentos de FIIs negociados em bolsa seguem isentos para a pessoa física na maioria dos casos. O valor pago muda todo mês e pode cair.'
          : 'Não desconta imposto: juros sobre capital próprio (JCP) têm imposto na fonte, e dividendos acima de R$ 50 mil por mês de uma mesma empresa pagam 10%. O valor pago muda e pode cair.'
      }
    >
      {result && plan && (
        <>
          {target ? (
            <GoalProgress
              target={target}
              income={result.monthlyIncome}
              term={plan.months}
            />
          ) : (
            <Stat
              label={`Depois de ${duration(plan.months)} você receberia por mês`}
              value={formatCurrency(result.monthlyIncome)}
              tone="text-income"
              size={2}
            />
          )}
          <InTodaysMoney value={result.monthlyIncome} form={form} />
          {!!target && rates && (
            <GoalPath
              plan={plan}
              rates={rates}
              target={target}
              income={result.monthlyIncome}
              units={units}
              price={price}
            />
          )}
          <div className="grid grid-cols-2 gap-3">
            <Stat
              label="Você investiu"
              value={formatCurrency(result.invested)}
            />
            <Stat
              label="Valor da carteira"
              value={formatCurrency(result.balance)}
            />
            <Stat
              label="Proventos no período"
              value={formatCurrency(result.received)}
              hint={reinvest ? 'Já reinvestidos na carteira' : 'Recebidos'}
            />
            {!!price && (
              <Stat
                label={isFii ? 'Cotas hoje' : 'Ações hoje'}
                value={Math.floor(plan.initial / price).toLocaleString('pt-BR')}
                hint="Com o valor inicial"
              />
            )}
          </div>
          <Evolution
            title="Valor da carteira ano a ano"
            points={result.points}
            note={
              reinvest ? undefined : 'Não inclui os proventos já recebidos.'
            }
          />
        </>
      )}
    </Layout>
  )
}

/**
 * As calculadoras, dentro do Simular das metas. Rodam no navegador e não salvam nada.
 * `goalView` é a conta da própria meta e, quando existe, vem primeiro.
 */
export function CalculatorsPanel({
  goal,
  goalView,
}: {
  goal?: Goal
  goalView?: ReactNode
}) {
  const [selected, setSelected] = useState<CalculatorId | 'goal'>(
    goalView ? 'goal' : 'compound',
  )
  // Os campos em comum continuam preenchidos ao trocar de calculadora.
  const [values, setValues] = useState<Values>(() => startValues(goal))
  const [reinvest, setReinvest] = useState(true)
  const form: FormContext = {
    values,
    set: (change) => setValues((v) => ({ ...v, ...change })),
    plan: readPlan(values),
    inflation: readRate(values.inflation),
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      <div
        role="group"
        aria-label="Escolha a calculadora"
        className={cn(
          'grid grid-cols-2 gap-3',
          goalView
            ? 'max-lg:*:first:col-span-2 lg:grid-cols-5'
            : 'lg:grid-cols-4',
        )}
      >
        {[...(goalView ? [GOAL_VIEW] : []), ...CALCULATORS].map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={selected === c.id}
            onClick={() => setSelected(c.id)}
            className={cn(
              'flex min-w-0 flex-col items-start gap-1 rounded-xl border bg-card p-3 text-left transition-colors outline-none hover:border-primary/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:p-4',
              selected === c.id && 'border-primary bg-primary/5',
            )}
          >
            <c.icon className="size-5 text-primary" />
            <span className="text-sm font-semibold">{c.label}</span>
            <span className="text-xs text-muted-foreground max-sm:hidden">
              {c.description}
            </span>
          </button>
        ))}
      </div>
      {selected === 'goal' && goalView}
      {selected === 'compound' && <CompoundCalculator form={form} />}
      {selected === 'treasury' && <TreasuryCalculator form={form} />}
      {selected === 'cdb' && <CdbCalculator form={form} />}
      {selected === 'dividends' && (
        <DividendCalculator
          form={form}
          reinvest={reinvest}
          onReinvestChange={setReinvest}
        />
      )}
    </div>
  )
}
