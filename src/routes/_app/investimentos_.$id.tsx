import type { ReactNode } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { investmentApi } from '#/api/api'
import type {
  AssetDetails,
  AssetPayment,
  CompanyData,
  FundAssetKind,
  FundData,
} from '#/api/types'
import { PageHeader } from '#/components/layout/page-header'
import { ErrorState } from '#/components/layout/states'
import { StatPanel } from '#/components/stat-panel'
import type { Stat } from '#/components/stat-panel'
import { Button } from '#/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card'
import { Progress } from '#/components/ui/progress'
import { Skeleton } from '#/components/ui/skeleton'
import {
  formatRatio,
  fullDate,
  fundInvestors,
  fundKind,
  fundVacancy,
  indicators,
} from '#/features/investments/asset-indicators'
import {
  investmentSubtypeLabel,
  investmentTypeLabel,
  rateLabel,
} from '#/features/investments/investment-labels'
import { useAsync } from '#/hooks/use-async'
import {
  formatCompactCurrency,
  formatCurrency,
  formatMonth,
  formatPercent,
} from '#/lib/utils'

export const Route = createFileRoute('/_app/investimentos_/$id')({
  component: AssetPage,
})

const ASSET_KINDS: Record<FundAssetKind, string> = {
  PROPERTIES: 'Imóveis',
  CREDIT: 'CRIs e outros títulos',
  FUNDS: 'Cotas de outros FIIs',
  CASH: 'Caixa e renda fixa',
  OTHER: 'Outros',
}

const PAYMENT_KINDS: Record<string, string> = {
  rendimento: 'Rendimento',
  dividendo: 'Dividendo',
  'juros sobre capital proprio': 'JCP',
  'pagamento de juros': 'Juros',
}

const formatNumber = (value: number, digits = 0) =>
  value.toLocaleString('pt-BR', { maximumFractionDigits: digits })

function position({ investment: i, price }: AssetDetails): Array<Stat> {
  const stats: Array<Stat> = [
    {
      label: 'Você tem',
      value: formatCurrency(i.balance),
      hint:
        price !== undefined && i.quantity
          ? `${formatNumber(i.quantity, 8)} un. a ${formatCurrency(price)}`
          : (rateLabel(i.annualRate, i.rateType) ?? i.institution),
    },
  ]
  if (i.investedAmount !== undefined)
    stats.push({
      label: 'Valor aplicado',
      value: formatCurrency(i.investedAmount),
      hint: i.quantity
        ? `Preço médio de ${formatCurrency(i.investedAmount / i.quantity)}`
        : undefined,
    })
  if (i.profit !== undefined)
    stats.push({
      label: 'Rendimento',
      value: `${i.profit >= 0 ? '+ ' : '− '}${formatCurrency(Math.abs(i.profit))}`,
      hint: i.investedAmount
        ? `${formatPercent((i.profit / i.investedAmount) * 100, 2)} sobre o aplicado, sem os proventos`
        : undefined,
      className: i.profit >= 0 ? 'text-income' : 'text-expense',
    })
  return stats
}

/** Lista de nome e valor; o que não tem valor não aparece. */
function Facts({ items }: { items: Array<[string, ReactNode]> }) {
  return (
    <dl className="divide-y text-sm">
      {items
        .filter(([, value]) => value !== undefined && value !== '')
        .map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-2.5">
            <dt className="shrink-0 text-muted-foreground">{label}</dt>
            <dd className="min-w-0 text-right break-words tabular-nums">
              {value}
            </dd>
          </div>
        ))}
    </dl>
  )
}

function Shares({
  items,
}: {
  items: Array<{ label: string; percent: number }>
}) {
  return (
    <ul className="space-y-3 text-sm">
      {items.map((item) => (
        <li key={item.label} className="space-y-1.5">
          <div className="flex justify-between gap-3">
            <span className="min-w-0 truncate" title={item.label}>
              {item.label}
            </span>
            <span className="text-muted-foreground tabular-nums">
              {formatPercent(item.percent, 1)}
            </span>
          </div>
          <Progress
            value={item.percent}
            className="h-1.5"
            aria-label={item.label}
          />
        </li>
      ))}
    </ul>
  )
}

function UnitValueCard({ history }: { history: FundData['unitValueHistory'] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Valor patrimonial da cota</CardTitle>
        <CardDescription>
          Quanto cada cota vale pelo patrimônio do fundo, mês a mês.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={200}>
          <LineChart
            data={history}
            margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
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
              // Só a variação interessa aqui: a escala não começa no zero.
              domain={['auto', 'auto']}
              tickLine={false}
              axisLine={false}
              width={64}
              stroke="var(--muted-foreground)"
              fontSize={12}
              tickFormatter={(v: number) => formatCompactCurrency(v)}
            />
            <Tooltip
              contentStyle={{
                background: 'var(--popover)',
                border: '1px solid var(--border)',
                borderRadius: 8,
                color: 'var(--popover-foreground)',
                fontSize: 13,
              }}
              labelFormatter={(m) => formatMonth(String(m))}
              formatter={(value) => [formatCurrency(Number(value)), 'Cota']}
            />
            <Line
              dataKey="value"
              stroke="var(--primary)"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  )
}

function FundSection({ fund, quoted }: { fund: FundData; quoted: boolean }) {
  const { properties } = fund
  return (
    <>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {fund.unitValueHistory.length > 1 && (
          <UnitValueCard history={fund.unitValueHistory} />
        )}
        {fund.composition.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Onde o fundo investe</CardTitle>
              <CardDescription>
                Parte de cada tipo de ativo na carteira do fundo.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Shares
                items={fund.composition.map((c) => ({
                  label: ASSET_KINDS[c.kind],
                  percent: c.percent,
                }))}
              />
            </CardContent>
          </Card>
        )}
        {properties && properties.largest.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Imóveis que mais rendem</CardTitle>
              <CardDescription>
                Parte de cada um na receita do fundo, de{' '}
                {formatNumber(properties.count)}{' '}
                {properties.count === 1 ? 'imóvel' : 'imóveis'} em{' '}
                {fullDate(properties.referenceDate)}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Shares
                items={properties.largest.map((p) => ({
                  label: p.name,
                  percent: p.revenuePercent,
                }))}
              />
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle>Sobre o fundo</CardTitle>
          </CardHeader>
          <CardContent>
            <Facts
              items={[
                ['Nome', fund.name],
                ['CNPJ', fund.cnpj],
                ['Tipo', fundKind(fund)],
                ['Segmento', fund.segment],
                ['Público-alvo', fundInvestors(fund)],
                ['Gestão', fund.management],
                [
                  'Prazo',
                  fund.termEnd ? `Até ${fullDate(fund.termEnd)}` : fund.term,
                ],
                [
                  'Taxa de administração',
                  fund.administrationFee12 !== undefined
                    ? `${formatPercent(fund.administrationFee12, 2)} em 12 meses`
                    : undefined,
                ],
                ['Vacância', fundVacancy(fund)],
                ['Administrador', fund.administrator],
                [
                  'Valor patrimonial da cota',
                  fund.unitValue !== undefined
                    ? formatCurrency(fund.unitValue)
                    : undefined,
                ],
                [
                  'Patrimônio líquido',
                  fund.netAssets !== undefined
                    ? formatCompactCurrency(fund.netAssets)
                    : undefined,
                ],
                [
                  'Cotistas',
                  fund.holders !== undefined
                    ? formatNumber(fund.holders)
                    : undefined,
                ],
                [
                  'Cotas emitidas',
                  fund.units !== undefined
                    ? formatNumber(fund.units)
                    : undefined,
                ],
                [
                  'Início',
                  fund.startDate ? fullDate(fund.startDate) : undefined,
                ],
              ]}
            />
          </CardContent>
        </Card>
      </div>
      <Source
        text={`Informe de ${formatMonth(fund.referenceDate.slice(0, 7))} entregue pelo fundo à CVM.`}
        quoted={quoted}
      />
    </>
  )
}

function CompanySection({
  company: c,
  quoted,
}: {
  company: CompanyData
  quoted: boolean
}) {
  const perShare = c.sharesPerUnit > 1 ? 'unit' : 'ação'
  const money = (value?: number) =>
    value === undefined ? undefined : formatCompactCurrency(value)
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Sobre a empresa</CardTitle>
          <CardDescription>
            Resultado somado dos últimos 12 meses, até{' '}
            {fullDate(c.referenceDate)}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Facts
            items={[
              ['Nome', c.name],
              ['Setor', c.sector],
              ['Receita', money(c.revenue12)],
              ['Lucro líquido', money(c.netIncome12)],
              [
                'Margem líquida',
                c.netMargin === undefined
                  ? undefined
                  : formatPercent(c.netMargin, 1),
              ],
              ['Patrimônio líquido', money(c.equity)],
              [
                'ROE (lucro sobre o patrimônio)',
                c.returnOnEquity === undefined
                  ? undefined
                  : formatPercent(c.returnOnEquity, 1),
              ],
              [
                `Lucro por ${perShare}`,
                c.earningsPerShare === undefined
                  ? undefined
                  : `R$ ${formatRatio(c.earningsPerShare)}`,
              ],
              [
                `Valor patrimonial por ${perShare}`,
                c.bookValuePerShare === undefined
                  ? undefined
                  : `R$ ${formatRatio(c.bookValuePerShare)}`,
              ],
            ]}
          />
        </CardContent>
      </Card>
      <Source
        text={`Balanço de ${fullDate(c.referenceDate)} entregue pela empresa à CVM.`}
        quoted={quoted}
      />
    </>
  )
}

function Source({ text, quoted }: { text: string; quoted: boolean }) {
  return (
    <p className="text-xs text-muted-foreground">
      {text} Fonte:{' '}
      <a
        href="https://dados.cvm.gov.br"
        target="_blank"
        rel="noreferrer"
        className="underline"
      >
        Dados Abertos da CVM
      </a>
      , com contas do Nummia.{' '}
      {quoted
        ? 'Cotação da brapi, com atraso de até 45 minutos.'
        : 'O preço é o da sua carteira na última atualização.'}{' '}
      Não é recomendação de compra ou venda.
    </p>
  )
}

function PaymentsCard({
  payments,
  received,
}: {
  payments: Array<AssetPayment>
  received?: number
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>O que este ativo já pagou a você</CardTitle>
        <CardDescription>
          {payments.length === 0
            ? 'Importe a Movimentação da B3 em Investimentos para ver dividendos, JCP e rendimentos deste ativo.'
            : `${formatCurrency(received ?? 0)} nos últimos 12 meses, pela Movimentação da B3.`}
        </CardDescription>
      </CardHeader>
      {payments.length > 0 && (
        <CardContent>
          <ul className="divide-y text-sm">
            {payments.map((p, index) => (
              <li key={index} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p>{PAYMENT_KINDS[p.kind] ?? p.kind}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {fullDate(p.date)}
                    {p.perUnit !== undefined &&
                      ` · R$ ${p.perUnit.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 6 })} por unidade`}
                  </p>
                </div>
                <span className="font-medium whitespace-nowrap text-income tabular-nums">
                  {formatCurrency(p.amount)}
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      )}
    </Card>
  )
}

function Details({ data }: { data: AssetDetails }) {
  const { investment: i, fund, company } = data
  const stats = indicators(data)
  return (
    <>
      <PageHeader
        title={data.ticker ?? i.name}
        description={[
          fund?.name ?? company?.name ?? (data.ticker ? i.name : undefined),
          fund
            ? 'Fundo imobiliário'
            : (investmentSubtypeLabel(i.subtype) ??
              investmentTypeLabel(i.type)),
          i.institution,
        ]
          .filter(Boolean)
          .join(' · ')}
      />
      <StatPanel stats={position(data)} />
      {stats.length > 0 && <StatPanel stats={stats} />}
      {fund && <FundSection fund={fund} quoted={!!data.quote} />}
      {company && <CompanySection company={company} quoted={!!data.quote} />}
      {!data.ticker && (i.dueDate || i.note || i.annualRate !== undefined) && (
        <Card>
          <CardHeader>
            <CardTitle>Sobre o investimento</CardTitle>
          </CardHeader>
          <CardContent>
            <Facts
              items={[
                ['Rentabilidade', rateLabel(i.annualRate, i.rateType)],
                ['Vencimento', i.dueDate ? fullDate(i.dueDate) : undefined],
                ['Observação', i.note],
              ]}
            />
          </CardContent>
        </Card>
      )}
      {data.ticker && !fund && !company && (
        <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
          {data.dataPending
            ? 'O Nummia ainda está baixando os dados públicos dos fundos e das empresas. P/VP, dividend yield e os outros números aparecem aqui quando terminar: volte daqui a alguns minutos.'
            : `Não temos dados públicos de ${data.ticker}. Hoje a tela cobre os fundos imobiliários e as empresas brasileiras da bolsa; ETFs, BDRs e Fiagros ficam de fora.`}
        </p>
      )}
      {data.ticker && (
        <PaymentsCard
          payments={data.payments}
          received={data.receivedLast12Months}
        />
      )}
    </>
  )
}

function AssetPage() {
  const { id } = Route.useParams()
  const { data, error, reload } = useAsync(
    () => investmentApi.details(id),
    [id],
    `investimento:${id}`,
  )
  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 self-start">
        <Link to="/investimentos">
          <ArrowLeft /> Investimentos
        </Link>
      </Button>
      {data ? (
        <Details data={data} />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div className="grid gap-4">
          <Skeleton className="h-14 max-w-md rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      )}
    </>
  )
}
