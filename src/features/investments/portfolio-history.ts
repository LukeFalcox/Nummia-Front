import type { InvestmentHistory } from '#/api/types'

export type HistoryRange = 'year' | 'all'

/** Até aqui cabe uma barra por mês; acima disso, uma por ano. */
const MAX_MONTHLY_BARS = 24

/**
 * Os pontos do gráfico: os últimos 12 meses, ou tudo desde a primeira compra. Num histórico
 * longo, cada ano vira uma barra com o valor do último mês dele.
 */
export function historyPoints(
  months: InvestmentHistory['months'],
  range: HistoryRange,
) {
  const shown = range === 'year' ? months.slice(-12) : months
  const byYear = shown.length > MAX_MONTHLY_BARS
  return {
    byYear,
    points: byYear
      ? shown.filter(
          (m, i) => shown.at(i + 1)?.month.slice(0, 4) !== m.month.slice(0, 4),
        )
      : shown,
  }
}
