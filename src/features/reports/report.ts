import { analysisApi } from '#/api/api'
import type {
  Anomaly,
  CategoryComparison,
  MonthlyTotal,
  PeriodComparison,
  PersonParam,
  YearMonth,
} from '#/api/types'
import { formatCurrency, formatMonth, toYearMonth } from '#/lib/utils'

export interface MonthReport {
  month: YearMonth
  /** Só o que é desta pessoa ou da casa; ausente = todos. */
  person?: PersonParam
  /** O mês ainda não acabou: comparar com o anterior inteiro favorece as quedas. */
  inProgress: boolean
  comparison: PeriodComparison
  /** Há gastos no mês anterior para comparar. */
  hasPrevious: boolean
  /** Do maior aumento para o menor. */
  rises: Array<CategoryComparison>
  /** Da maior queda para a menor; vazio com o mês em andamento. */
  falls: Array<CategoryComparison>
  /** Categorias com gasto em um dos dois meses, do maior gasto para o menor. */
  categories: Array<CategoryComparison>
  anomalies: Array<Anomaly>
  /** Últimos 12 meses, terminando no mês do relatório. */
  evolution: Array<MonthlyTotal>
  /** Gasto médio nos meses completos com despesas. */
  averageExpense?: number
  isEmpty: boolean
}

export async function loadReport(
  month: YearMonth,
  person?: PersonParam,
): Promise<MonthReport> {
  const [comparison, anomalies, evolution] = await Promise.all([
    analysisApi.comparison(month, person),
    analysisApi.anomalies(month, person),
    analysisApi.evolution(month, 12, person),
  ])
  const currentMonth = toYearMonth(new Date())
  const inProgress = month === currentMonth
  const hasPrevious = comparison.previousExpense > 0
  const changed = hasPrevious
    ? comparison.categories.filter((c) => c.trend !== 'STABLE')
    : []
  const complete = evolution.filter(
    (m) => m.month < currentMonth && m.expense > 0,
  )
  return {
    month,
    person,
    inProgress,
    comparison,
    hasPrevious,
    rises: changed
      .filter((c) => c.difference > 0)
      .sort((a, b) => b.difference - a.difference),
    falls: inProgress
      ? []
      : changed
          .filter((c) => c.difference < 0)
          .sort((a, b) => a.difference - b.difference),
    categories: [...comparison.categories].sort(
      (a, b) => b.current - a.current,
    ),
    anomalies: [...anomalies].sort((a, b) => b.amount - a.amount),
    evolution,
    averageExpense: complete.length
      ? complete.reduce((sum, m) => sum + m.expense, 0) / complete.length
      : undefined,
    isEmpty: comparison.currentIncome === 0 && comparison.currentExpense === 0,
  }
}

/** Números do topo do relatório (tela e PDF). */
export function reportTotals(report: MonthReport) {
  const c = report.comparison
  const previousName = formatMonth(c.previousMonth).split(' ')[0]
  const versus = (current: number, previous: number) => {
    if (previous === 0) return undefined
    if (report.inProgress)
      return `${formatCurrency(previous)} em todo o mês de ${previousName}`
    const difference = current - previous
    if (Math.abs(difference) < 0.005) return `Igual a ${previousName}`
    return `${formatCurrency(Math.abs(difference))} a ${difference > 0 ? 'mais' : 'menos'} que em ${previousName}`
  }
  const result = c.currentIncome - c.currentExpense
  return [
    {
      label: 'Receitas',
      value: formatCurrency(c.currentIncome),
      hint: versus(c.currentIncome, c.previousIncome),
    },
    {
      label: 'Despesas',
      value: formatCurrency(c.currentExpense),
      hint: versus(c.currentExpense, c.previousExpense),
    },
    {
      label: result < 0 ? 'Faltou no mês' : 'Sobrou no mês',
      // Quem só lança gastos não tem receita: sem ela, o resultado engana.
      value: c.currentIncome > 0 ? formatCurrency(Math.abs(result)) : '—',
      hint:
        c.currentIncome > 0
          ? 'Receitas menos despesas'
          : 'Lance suas receitas para ver',
    },
    {
      label: 'Gasto médio por mês',
      value:
        report.averageExpense === undefined
          ? '—'
          : formatCurrency(report.averageExpense),
      hint: 'Meses completos com gastos, nos últimos 12',
    },
  ]
}

/** "Subiu 50%", "Novo no mês"... */
export function changeLabel(c: CategoryComparison) {
  if (c.previous === 0) return 'novo no mês'
  if (c.current === 0) return 'sem gastos'
  const percent = Math.round(Math.abs(c.changePercentage ?? 0))
  return `${c.difference > 0 ? '+' : '-'}${percent}%`
}
