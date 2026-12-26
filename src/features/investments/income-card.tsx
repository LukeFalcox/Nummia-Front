import { useState } from 'react'
import { FileUp } from 'lucide-react'
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { AssetIncome, IncomeForecast, InvestmentIncome } from '#/api/types'
import { FitValue, longAmountClass } from '#/components/money'
import { Button } from '#/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card'
import {
  formatCompactCurrency,
  cn,
  formatCurrency,
  formatDate,
  formatMonth,
} from '#/lib/utils'

const COLLAPSED = 6
const FORECAST_NAMES = 3

const formatQuantity = (value: number) =>
  value.toLocaleString('pt-BR', { maximumFractionDigits: 8 })

const fullDate = (iso: string) =>
  formatDate(iso, { day: '2-digit', month: '2-digit', year: 'numeric' })

function AssetRow({ asset: a }: { asset: AssetIncome }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 py-3">
      <div className="min-w-0 flex-1 basis-32">
        <p className="truncate text-sm font-medium" title={a.name}>
          {a.ticker ?? a.name}
        </p>
        <p className="text-xs text-muted-foreground">
          {!a.ticker
            ? 'Renda fixa'
            : a.quantity === 0
              ? 'Fora da carteira'
              : [
                  `${formatQuantity(a.quantity)} un.`,
                  a.averagePrice !== undefined
                    ? `preço médio ${formatCurrency(a.averagePrice)}`
                    : 'preço médio não calculado',
                ].join(' · ')}
        </p>
      </div>
      <div className="ml-auto shrink-0 text-right">
        <p
          className={cn(
            'text-sm font-semibold tabular-nums',
            longAmountClass(a.last12Months),
          )}
        >
          {formatCurrency(a.last12Months)}
        </p>
        <p className="text-xs text-muted-foreground tabular-nums">
          {formatCurrency(a.total)} no total
        </p>
      </div>
    </li>
  )
}

/** Principais ativos do mês: "ABCD11, WXYZ3 e mais 4". */
function assetNames(assets: IncomeForecast['assets']) {
  const names = assets.slice(0, FORECAST_NAMES).map((a) => a.ticker)
  const others = assets.length - names.length
  return names.join(', ') + (others > 0 ? ` e mais ${others}` : '')
}

function ForecastSection({ months }: { months: Array<IncomeForecast> }) {
  if (months.length === 0)
    return (
      <div>
        <p className="text-sm font-medium">Próximos meses</p>
        <p className="text-xs text-muted-foreground">
          Ainda não dá para estimar. Importe a Movimentação mais recente, com
          pelo menos os últimos 12 meses.
        </p>
      </div>
    )
  const total = months.reduce((sum, m) => sum + m.amount, 0)
  return (
    <section
      aria-label="Previsão de proventos"
      className="rounded-lg border border-dashed p-4"
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium">
          Próximos {months.length} meses{' '}
          <span className="font-normal text-muted-foreground">
            (estimativa)
          </span>
        </p>
        <p className="font-semibold tabular-nums">{formatCurrency(total)}</p>
      </div>
      <ul className="mt-2 divide-y">
        {months.map((m) => (
          <li key={m.month} className="flex items-center gap-3 py-2 text-sm">
            <div className="min-w-0 flex-1">
              <p className="first-letter:uppercase">{formatMonth(m.month)}</p>
              <p className="truncate text-xs text-muted-foreground">
                {m.assets.length > 0
                  ? assetNames(m.assets)
                  : 'Nenhum pagamento esperado'}
              </p>
            </div>
            <span className="tabular-nums">{formatCurrency(m.amount)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">
        Conta feita com o que cada ativo já pagou por cota e a quantidade que
        você tem hoje: fundos que pagam todo mês repetem o valor recente, e
        ações repetem o mesmo mês do ano passado. O valor real pode ser outro.
      </p>
    </section>
  )
}

/** Proventos por mês e por ativo, com o preço médio (planilha de Movimentação da B3). */
export function IncomeCard({
  income,
  onImport,
}: {
  income: InvestmentIncome
  onImport: () => void
}) {
  const [showAll, setShowAll] = useState(false)
  if (!income.to || !income.from) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Proventos e preço médio</CardTitle>
          <CardDescription>
            Importe a planilha de Movimentação da B3 para ver dividendos, JCP e
            rendimentos de cada mês, e o preço médio dos seus ativos.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={onImport}>
            <FileUp /> Importar Movimentação
          </Button>
        </CardContent>
      </Card>
    )
  }
  const assets = showAll ? income.assets : income.assets.slice(0, COLLAPSED)
  const incomplete = income.assets.some((a) => a.incomplete)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Proventos e preço médio</CardTitle>
        <CardDescription>
          Dividendos, JCP e rendimentos da B3, de {fullDate(income.from)} a{' '}
          {fullDate(income.to)}.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-muted-foreground">Média por mês</p>
            <FitValue textClassName="text-income">
              {formatCurrency(income.monthlyAverage ?? 0)}
            </FitValue>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Últimos 12 meses</p>
            <FitValue>{formatCurrency(income.last12Months)}</FitValue>
          </div>
        </div>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart
            data={income.months}
            margin={{ top: 8, right: 0, left: 0, bottom: 0 }}
          >
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              stroke="var(--muted-foreground)"
              fontSize={12}
              tickFormatter={(m: string) => formatMonth(m, 'short')}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={64}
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
                color: 'var(--popover-foreground)',
                fontSize: 13,
              }}
              labelFormatter={(m) => formatMonth(String(m))}
              formatter={(value) => [
                formatCurrency(Number(value)),
                'Proventos',
              ]}
            />
            <Bar
              dataKey="amount"
              fill="var(--income)"
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
            />
          </BarChart>
        </ResponsiveContainer>
        {income.forecast && <ForecastSection months={income.forecast} />}
        <div>
          <p className="text-xs text-muted-foreground">
            Por ativo: proventos dos últimos 12 meses
          </p>
          <ul className="divide-y">
            {assets.map((a) => (
              <AssetRow key={a.ticker ?? a.name} asset={a} />
            ))}
          </ul>
          {income.assets.length > COLLAPSED && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowAll((v) => !v)}
            >
              {showAll
                ? 'Mostrar menos'
                : `Mostrar todos (${income.assets.length})`}
            </Button>
          )}
        </div>
        {incomplete && (
          <p className="text-xs text-muted-foreground">
            Sem preço médio: a planilha não mostra todas as compras do ativo, ou
            a quantidade não bate com a de Posição. Importe a Movimentação desde
            a sua primeira compra e uma Posição do mesmo dia.
          </p>
        )}
      </CardContent>
    </Card>
  )
}
