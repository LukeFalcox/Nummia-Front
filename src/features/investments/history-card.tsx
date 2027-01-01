import { useState } from 'react'
import type { InvestmentHistory } from '#/api/types'
import { FitValue } from '#/components/money'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '#/components/ui/tabs'
import { InvestedChart } from '#/features/investments/invested-chart'
import { historyPoints } from '#/features/investments/portfolio-history'
import type { HistoryRange } from '#/features/investments/portfolio-history'
import { formatCurrency, formatMonth } from '#/lib/utils'

const EXCLUDED_NAMES = 4

function excludedNames(tickers: Array<string>) {
  const names = tickers.slice(0, EXCLUDED_NAMES).join(', ')
  const others = tickers.length - EXCLUDED_NAMES
  return others > 0 ? `${names} e mais ${others}` : names
}

/** O que aconteceu de verdade: investido e proventos somados, como no gráfico das calculadoras. */
export function HistoryCard({ history }: { history: InvestmentHistory }) {
  const [range, setRange] = useState<HistoryRange>('year')
  const { months, excluded } = history
  const last = months.at(-1)
  if (!last) return null
  const hasData = months.some((m) => m.invested > 0 || m.income > 0)
  const { points, byYear } = historyPoints(months, range)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Investido e proventos</CardTitle>
        <CardDescription>
          Quanto você tinha investido em ações, FIIs e ETFs e quanto já tinha
          recebido de proventos, somando desde {formatMonth(months[0].month)}.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {hasData && (
          <>
            <div className="grid grid-cols-2 gap-4">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Você investiu</p>
                <FitValue>{formatCurrency(last.invested)}</FitValue>
              </div>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">
                  Proventos recebidos
                </p>
                <FitValue textClassName="text-income">
                  {formatCurrency(last.income)}
                </FitValue>
              </div>
            </div>
            {months.length > 12 && (
              <Tabs
                value={range}
                onValueChange={(v) => setRange(v as HistoryRange)}
              >
                <TabsList aria-label="Período do gráfico">
                  <TabsTrigger value="year">12 meses</TabsTrigger>
                  <TabsTrigger value="all">Tudo</TabsTrigger>
                </TabsList>
              </Tabs>
            )}
            <InvestedChart
              data={points.map((m) => ({
                key: m.month,
                invested: m.invested,
                // Um estorno maior que o recebido deixaria a barra negativa.
                earned: Math.max(0, m.income),
              }))}
              earnedName="Proventos recebidos"
              axisLabel={(m) =>
                byYear ? m.slice(0, 4) : formatMonth(m, 'short')
              }
              tooltipLabel={(m) => `Até ${formatMonth(m)}`}
            />
            <p className="text-xs text-muted-foreground">
              Investido é o que você pagou pelo que ainda tem: uma venda diminui
              o valor. A valorização dos ativos não entra nesta conta.
            </p>
          </>
        )}
        {excluded.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Fora do gráfico: {excludedNames(excluded)}. A planilha não mostra
            todas as compras, ou a quantidade não bate com a da sua carteira.
            Importe a Movimentação da B3 desde a primeira compra até hoje.
          </p>
        )}
      </CardContent>
    </Card>
  )
}
