import type {
  AssetIncome,
  Goal,
  IncomeForecast,
  Investment,
  InvestmentIncome,
  InvestmentSummary,
} from '#/api/types'
import {
  balanceForIncome,
  monthlyToReach,
  monthsBetween,
  monthsToReach,
  portfolioRate,
} from '#/features/goals/simulate'
import {
  MARKET,
  MAX_MONTHS,
  inflationPlus,
  percentOfCdi,
  presentValue,
  regressiveTax,
  simulate,
  simulateDividends,
} from '#/features/investments/calculators'
import type { Tax, YearPoint } from '#/features/investments/calculators'
import { parseISODate, toISODate } from '#/lib/utils'

/** Números do relatório da carteira. O desenho do PDF fica em portfolio-pdf.ts. */

/** Sem meta com prazo, a projeção vai até aqui. */
const DEFAULT_MONTHS = 10 * 12

/** LCI e LCA emitidas a partir daqui pagam 5% (Lei 15.588/2026); as de antes seguem isentas. */
const LCI_TAX_START = '2027-01-01'

export interface PortfolioData {
  investments: Array<Investment>
  summary: InvestmentSummary
  /** Ausente se o servidor ainda não tem proventos. */
  income?: InvestmentIncome
}

export interface FixedIncomeItem {
  investment: Investment
  /** Taxa bruta em % ao ano, estimada com as taxas de mercado de hoje. */
  annualRate?: number
  /** Quanto rende em 12 meses, em %, já sem imposto e taxas. */
  netRate?: number
  /** Valor no vencimento, já sem imposto e taxas. */
  atMaturity?: number
}

/** Um dos alvos da meta: o patrimônio ou a renda por mês. */
export interface GoalTarget {
  kind: 'balance' | 'income'
  target: number
  /** Ausente quando não há proventos importados para medir a renda. */
  current?: number
  /** Patrimônio que cumpre o alvo. Ausente sem proventos para fazer a conta. */
  neededBalance?: number
  /** Aporte por mês para cumprir no prazo. */
  monthlyNeeded?: number
  /** Meses até chegar com o aporte informado. */
  months?: number
  /** Valor projetado para o fim do prazo. */
  atDeadline?: number
}

export interface GoalReport {
  goal: Goal
  /** Meses até o prazo. Ausente sem prazo ou com o prazo vencido. */
  monthsLeft?: number
  targets: Array<GoalTarget>
}

export interface PortfolioReport {
  today: string
  summary: InvestmentSummary
  investments: Array<Investment>
  income?: InvestmentIncome & {
    /** Só os meses que ainda não têm proventos lançados. */
    forecast: Array<IncomeForecast>
    assets: Array<AssetIncome>
  }
  goals: Array<GoalReport>
  /** Aporte por mês informado. Ausente = sem novos aportes. */
  monthly?: number
  birth?: string
  /** Ausente quando não há taxa, proventos nem aporte: a linha seria reta. */
  projection?: {
    months: number
    /** Crescimento da carteira, em % ao mês. */
    rate: number
    /** Parte que vem dos proventos, em % ao mês. */
    dividendRate: number
    /** Saldo que entra sem render, por falta de taxa ou de proventos. */
    idleFixedIncome: number
    points: Array<YearPoint>
    /** Valor final em dinheiro de hoje. */
    presentValue: number
  }
  treasury: Array<FixedIncomeItem>
  /** CDB, RDB, LC, LF, LCI e LCA. */
  bank: Array<FixedIncomeItem>
}

const BANK_TAXED = ['CDB', 'RDB', 'LC', 'LF']
const BANK_EXEMPT = ['LCI', 'LCA']

const isTreasury = (i: Investment) =>
  i.subtype === 'TREASURY' || /^tesouro\b/i.test(i.name)

/** O tipo do título: o que veio da importação ou, no lançamento à mão, o começo do nome. */
function bankKind(i: Investment) {
  const kinds = [...BANK_TAXED, ...BANK_EXEMPT]
  if (i.subtype && kinds.includes(i.subtype)) return i.subtype
  const first = i.name.trim().split(/[\s-]/)[0].toUpperCase()
  return i.subtype ? undefined : kinds.find((k) => k === first)
}

const isSelic = (i: Investment) =>
  isTreasury(i) && (i.rateType === 'SELIC' || /\bselic\b/i.test(i.name))

/**
 * Taxa bruta em % ao ano. Ausente quando não foi informada ou não faz sentido: "2% do CDI"
 * costuma ser CDI + 2%, e adivinhar daria um valor errado.
 */
export function grossAnnualRate(i: Investment): number | undefined {
  if (i.type !== 'FIXED_INCOME') return undefined
  const rate = i.annualRate
  if (isSelic(i)) {
    // O Tesouro Selic paga a Selic mais um pouco; sem a taxa, conta só a Selic.
    if (rate === undefined) return MARKET.selic
    if (rate >= 0 && rate <= 5) return MARKET.selic + rate
  }
  if (rate === undefined || rate < 0) return undefined
  switch (i.rateType) {
    case 'CDI':
    case 'SELIC':
      return rate >= 20 && rate <= 300
        ? percentOfCdi(i.rateType === 'CDI' ? MARKET.cdi : MARKET.selic, rate)
        : undefined
    case 'IPCA':
      return rate <= 30 ? inflationPlus(MARKET.inflation, rate) : undefined
    case undefined:
    case '':
      return rate <= 50 ? rate : undefined
    default:
      return undefined
  }
}

function fixedIncomeItem(i: Investment, today: string): FixedIncomeItem {
  const annualRate = grossAnnualRate(i)
  if (annualRate === undefined) return { investment: i }
  const treasury = isTreasury(i)
  const exempt = !treasury && BANK_EXEMPT.includes(bankKind(i) ?? '')
  const tax: Tax = !exempt
    ? 'regressive'
    : today < LCI_TAX_START
      ? 'lciInitialExempt'
      : 'lci'
  const custody = !treasury ? 'none' : isSelic(i) ? 'selic' : 'treasury'
  const run = (months: number) =>
    simulate({ initial: i.balance, monthly: 0, months }, annualRate, {
      tax,
      custody,
    })
  const item: FixedIncomeItem = {
    investment: i,
    annualRate,
    netRate: i.balance > 0 ? (run(12).net / i.balance - 1) * 100 : undefined,
  }
  // Quem paga juros no caminho não junta tudo no vencimento.
  const paysAlongTheWay =
    treasury && /\bjuros\b|renda ?\+|educa ?\+/i.test(i.name)
  if (i.dueDate && i.dueDate > today && !paysAlongTheWay) {
    const months = Math.max(
      0,
      monthsBetween(parseISODate(today), parseISODate(i.dueDate)),
    )
    if (months <= MAX_MONTHS) {
      // O que já rendeu também paga imposto no resgate.
      const taxOnProfit =
        Math.max(0, i.profit ?? 0) *
        (tax === 'regressive'
          ? regressiveTax(months)
          : tax === 'lci'
            ? 0.05
            : 0)
      item.atMaturity = run(months).net - taxOnProfit
    }
  }
  return item
}

/** Quanto a renda fixa com taxa conhecida acrescenta à carteira toda, em % ao mês. */
function fixedIncomeRate(investments: Array<Investment>, total: number) {
  let monthly = 0
  let unknown = 0
  let known = false
  for (const i of investments) {
    if (i.type !== 'FIXED_INCOME') continue
    const rate = grossAnnualRate(i)
    if (rate === undefined) {
      unknown += i.balance
      continue
    }
    known = true
    monthly += i.balance * ((1 + rate / 100) ** (1 / 12) - 1)
  }
  return { rate: total > 0 ? (monthly / total) * 100 : 0, known, unknown }
}

function goalReport(
  goal: Goal,
  balance: number,
  rates: { total: number; dividends: number },
  passiveIncome: number | undefined,
  monthly: number | undefined,
  now: Date,
): GoalReport {
  const left = goal.deadline
    ? monthsBetween(now, parseISODate(goal.deadline))
    : 0
  const monthsLeft = left > 0 ? Math.min(left, MAX_MONTHS) : undefined
  const projected =
    monthsLeft !== undefined
      ? simulateDividends(
          { initial: balance, monthly: monthly ?? 0, months: monthsLeft },
          { yield: rates.total * 12, growth: 0, reinvest: true },
        ).balance
      : undefined

  const plan = (needed: number) => ({
    neededBalance: needed,
    monthlyNeeded:
      monthsLeft !== undefined
        ? monthlyToReach(balance, rates.total, needed, monthsLeft)
        : undefined,
    months: monthsToReach(balance, monthly ?? 0, rates.total, needed),
  })
  const targets: Array<GoalTarget> = [
    {
      kind: 'balance',
      target: goal.targetAmount,
      current: balance,
      atDeadline: projected,
      ...plan(goal.targetAmount),
    },
  ]
  if (goal.passiveIncomeTarget)
    targets.push({
      kind: 'income',
      target: goal.passiveIncomeTarget,
      current: passiveIncome,
      ...(rates.dividends > 0
        ? {
            ...plan(
              balanceForIncome(goal.passiveIncomeTarget, rates.dividends),
            ),
            atDeadline:
              projected !== undefined
                ? (projected * rates.dividends) / 100
                : undefined,
          }
        : {}),
    })
  return { goal, monthsLeft, targets }
}

export function buildPortfolioReport(
  { investments, summary, income }: PortfolioData,
  goals: Array<Goal>,
  { monthly, birth }: { monthly?: number; birth?: string } = {},
  now = new Date(),
): PortfolioReport {
  const today = toISODate(now)
  const total = summary.totalBalance
  const sorted = [...investments].sort((a, b) => b.balance - a.balance)

  const imported = income?.to ? income : undefined
  const passiveIncome = imported?.monthlyAverage
  const dividendRate = portfolioRate(passiveIncome, total) ?? 0
  const fixed = fixedIncomeRate(investments, total)
  // Juros já pagos por títulos (sem código na B3) estão na taxa deles: não contam duas vezes.
  const listedShare =
    fixed.known && imported && imported.last12Months > 0
      ? imported.assets
          .filter((a) => a.ticker)
          .reduce((sum, a) => sum + a.last12Months, 0) / imported.last12Months
      : 1
  const rate = dividendRate * listedShare + fixed.rate

  const linked = goals
    .filter((g) => g.linkedToInvestments && g.status !== 'CANCELLED')
    .map((g) =>
      goalReport(
        g,
        total,
        { total: rate, dividends: dividendRate },
        passiveIncome,
        monthly,
        now,
      ),
    )
  const months =
    Math.max(0, ...linked.map((g) => g.monthsLeft ?? 0)) || DEFAULT_MONTHS
  const result = simulateDividends(
    { initial: total, monthly: monthly ?? 0, months },
    { yield: rate * 12, growth: 0, reinvest: true },
  )

  const seen = new Set(imported?.months.map((m) => m.month))
  return {
    today,
    summary,
    investments: sorted,
    income: imported && {
      ...imported,
      forecast: (imported.forecast ?? []).filter((m) => !seen.has(m.month)),
    },
    goals: linked,
    monthly,
    birth,
    projection:
      total > 0 && (rate > 0 || monthly)
        ? {
            months,
            rate,
            dividendRate: dividendRate * listedShare,
            idleFixedIncome: fixed.unknown,
            points: result.points,
            presentValue: presentValue(
              result.balance,
              MARKET.inflation,
              months,
            ),
          }
        : undefined,
    treasury: sorted
      .filter((i) => i.type === 'FIXED_INCOME' && isTreasury(i))
      .map((i) => fixedIncomeItem(i, today)),
    bank: sorted
      .filter((i) => i.type === 'FIXED_INCOME' && !isTreasury(i) && bankKind(i))
      .map((i) => fixedIncomeItem(i, today)),
  }
}
