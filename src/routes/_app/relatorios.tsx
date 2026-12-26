import { useEffect, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  CalendarClock,
  FileDown,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
} from 'lucide-react'
import type { CategoryComparison } from '#/api/types'
import { CashFlowChart } from '#/components/charts/cash-flow-chart'
import { FormError } from '#/components/form'
import { PageHeader } from '#/components/layout/page-header'
import { EmptyState, ErrorState } from '#/components/layout/states'
import { FitValue, longAmountClass } from '#/components/money'
import { MonthPicker } from '#/components/month-picker'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card'
import { Skeleton } from '#/components/ui/skeleton'
import { useAuth } from '#/features/auth/auth-store'
import {
  SHARED,
  personLabel,
  usePersonFilter,
} from '#/features/household/people'
import { PersonFilter } from '#/features/household/person-filter'
import {
  changeLabel,
  loadReport,
  reportTotals,
} from '#/features/reports/report'
import type { MonthReport } from '#/features/reports/report'
import {
  loadPdf,
  reloadApp,
  savePendingPdf,
  takePendingPdf,
} from '#/features/reports/load-report-pdf'
import { useAsync } from '#/hooks/use-async'
import { downloadFile } from '#/lib/download'
import { reportError } from '#/lib/monitoring'
import {
  cn,
  formatCurrency,
  formatDate,
  formatMonth,
  toYearMonth,
} from '#/lib/utils'

export const Route = createFileRoute('/_app/relatorios')({
  // O resumo mensal por e-mail abre um mês específico: /relatorios?mes=2026-12
  validateSearch: (search: Record<string, unknown>): { mes?: string } =>
    typeof search.mes === 'string' &&
    /^20\d{2}-(0[1-9]|1[0-2])$/.test(search.mes)
      ? { mes: search.mes }
      : {},
  component: ReportsPage,
})

function ReportsPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { mes } = Route.useSearch()
  const currentMonth = toYearMonth(new Date())
  const month = mes && mes < currentMonth ? mes : currentMonth
  const { people, person } = usePersonFilter()
  const { data, error, isLoading, reload } = useAsync(
    () => loadReport(month, person),
    [month, person],
    `relatorios|${month}|${person ?? ''}`,
  )
  // Ao trocar de mês ou de pessoa, os dados antigos ficam até os novos chegarem.
  const isStale = data?.month !== month || data.person !== person
  const [pdfState, setPdfState] = useState<'idle' | 'working' | 'failed'>(
    'idle',
  )

  async function downloadPdf(report: MonthReport, isRetry = false) {
    setPdfState('working')
    try {
      const module = await loadPdf(
        () => import('#/features/reports/report-pdf'),
      )
      if (!module) {
        if (!isRetry && savePendingPdf(report.month)) {
          // Recarrega com os arquivos novos e o efeito abaixo retoma o download.
          reloadApp()
          return
        }
        setPdfState('failed')
        return
      }
      downloadFile(
        module.reportPdf(
          report,
          user?.name,
          report.person && people.length > 0
            ? `Só o que é ${report.person === SHARED ? 'da casa' : `de ${personLabel(people, report.person)}`}`
            : undefined,
        ),
        `nummia-relatorio-${report.month}.pdf`,
      )
      setPdfState('idle')
    } catch (cause) {
      reportError(cause)
      setPdfState('failed')
    }
  }

  // Continua o download interrompido por uma versão nova do site.
  useEffect(() => {
    if (!data || data.isEmpty) return
    if (takePendingPdf(data.month)) void downloadPdf(data, true)
  }, [data])

  return (
    <>
      <PageHeader
        title="Relatórios"
        description="O que mudou no seu dinheiro de um mês para o outro."
        actions={
          <>
            <MonthPicker
              value={month}
              onChange={(value) =>
                void navigate({
                  to: '/relatorios',
                  search: value === currentMonth ? {} : { mes: value },
                  replace: true,
                })
              }
            />
            <Button
              onClick={() => data && void downloadPdf(data)}
              disabled={
                !data ||
                isStale ||
                !!error ||
                data.isEmpty ||
                pdfState === 'working'
              }
            >
              <FileDown />
              {pdfState === 'working' ? 'Gerando…' : 'Baixar PDF'}
            </Button>
          </>
        }
      />
      <PersonFilter />
      <FormError
        message={
          pdfState === 'failed'
            ? 'Não foi possível baixar o PDF. Verifique sua internet, recarregue a página e tente de novo.'
            : null
        }
      />

      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data || (isLoading && isStale) ? (
        <ReportSkeleton />
      ) : (
        <Report report={data} />
      )}
    </>
  )
}

function ReportSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-xl" />
      <Skeleton className="h-96 rounded-xl" />
    </div>
  )
}

function Report({ report }: { report: MonthReport }) {
  if (report.isEmpty) {
    return (
      <>
        <EmptyState
          title={`Nada lançado em ${formatMonth(report.month)}`}
          description="Lance seus gastos ou importe o extrato do banco em Movimentações. O relatório aparece aqui na hora."
        />
        {report.averageExpense !== undefined && (
          <EvolutionCard report={report} />
        )}
      </>
    )
  }
  const previousMonth = formatMonth(report.comparison.previousMonth)
  return (
    <>
      {report.inProgress && (
        <p className="flex items-start gap-2 rounded-lg bg-muted p-3 text-sm text-muted-foreground">
          <CalendarClock className="mt-0.5 size-4 shrink-0" />O mês ainda não
          acabou. A comparação usa {previousMonth} inteiro, então as quedas só
          aparecem quando o mês fechar.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {reportTotals(report).map((total) => (
          <Card key={total.label} className="gap-2 py-5">
            <CardHeader className="px-5">
              <CardDescription>{total.label}</CardDescription>
            </CardHeader>
            <CardContent className="px-5">
              <FitValue textClassName="tracking-tight">{total.value}</FitValue>
              {total.hint && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {total.hint}
                </p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="size-4 text-expense" /> Categorias que
                subiram
              </CardTitle>
              <CardDescription>
                Em relação a {previousMonth}, do maior aumento para o menor
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!report.hasPrevious ? (
                <p className="text-sm text-muted-foreground">
                  Não há gastos em {previousMonth} para comparar.
                </p>
              ) : report.rises.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhuma categoria subiu.
                </p>
              ) : (
                <ChangeList categories={report.rises} />
              )}
            </CardContent>
          </Card>
          {report.falls.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingDown className="size-4 text-income" /> Categorias que
                  caíram
                </CardTitle>
                <CardDescription>Em relação a {previousMonth}</CardDescription>
              </CardHeader>
              <CardContent>
                <ChangeList categories={report.falls} />
              </CardContent>
            </Card>
          )}
        </div>
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TriangleAlert className="size-4 text-chart-3" /> Gastos fora do
                padrão
              </CardTitle>
              <CardDescription>
                Bem acima da média da categoria nos 3 meses anteriores
              </CardDescription>
            </CardHeader>
            <CardContent>
              {report.anomalies.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhum gasto fora do padrão neste mês.
                </p>
              ) : (
                <ul className="divide-y">
                  {report.anomalies.map((a) => (
                    <li
                      key={a.transactionId}
                      className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {a.description}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {a.categoryName} · {formatDate(a.date)}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p
                          className={cn(
                            'text-sm font-medium tabular-nums',
                            longAmountClass(a.amount),
                          )}
                        >
                          {formatCurrency(a.amount)}
                        </p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          média {formatCurrency(a.categoryAverage)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
          {report.comparison.currentExpense > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Para onde foi o dinheiro</CardTitle>
                <CardDescription>
                  Despesas de {formatMonth(report.month)} por categoria
                </CardDescription>
              </CardHeader>
              <CardContent>
                <CategoryBars report={report} />
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <EvolutionCard report={report} />
    </>
  )
}

function CategoryDot({ color }: { color?: string }) {
  return (
    <span
      className="size-2.5 shrink-0 rounded-full"
      style={{ backgroundColor: color ?? 'var(--primary)' }}
    />
  )
}

function ChangeList({ categories }: { categories: Array<CategoryComparison> }) {
  return (
    <ul className="divide-y">
      {categories.map((c) => (
        <li
          key={c.categoryId}
          className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 first:pt-0 last:pb-0"
        >
          <CategoryDot color={c.color} />
          <div className="min-w-0 flex-1 basis-36">
            <p className="truncate text-sm font-medium">{c.name}</p>
            <p className="text-xs text-muted-foreground tabular-nums">
              de {formatCurrency(c.previous)} para {formatCurrency(c.current)}
            </p>
          </div>
          <div className="ml-auto flex flex-col items-end gap-1">
            <span
              className={cn(
                'text-sm font-medium whitespace-nowrap tabular-nums',
                longAmountClass(c.difference),
              )}
            >
              {c.difference > 0 ? '+ ' : '− '}
              {formatCurrency(Math.abs(c.difference))}
            </span>
            <Badge variant={c.difference > 0 ? 'expense' : 'income'}>
              {changeLabel(c)}
            </Badge>
          </div>
        </li>
      ))}
    </ul>
  )
}

function CategoryBars({ report }: { report: MonthReport }) {
  const spent = report.categories.filter((c) => c.current > 0)
  const largest = spent[0]?.current ?? 1
  return (
    <ul className="space-y-3">
      {spent.map((c) => (
        <li key={c.categoryId} className="space-y-1.5">
          <div className="flex flex-wrap justify-between gap-x-3 text-sm">
            <span className="max-w-full truncate">{c.name}</span>
            <span className="whitespace-nowrap tabular-nums">
              {formatCurrency(c.current)}{' '}
              <span className="text-muted-foreground">
                (
                {Math.round(
                  (c.current / report.comparison.currentExpense) * 100,
                )}
                %)
              </span>
            </span>
          </div>
          <div
            className="h-2 rounded-r bg-primary"
            style={{ width: `${Math.max(1, (c.current / largest) * 100)}%` }}
          />
        </li>
      ))}
    </ul>
  )
}

function EvolutionCard({ report }: { report: MonthReport }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Evolução de 12 meses</CardTitle>
        <CardDescription>Receitas e despesas de cada mês</CardDescription>
        <CardAction className="flex gap-4 text-xs text-muted-foreground max-sm:flex-col max-sm:gap-1">
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-income" />
            Receitas
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-expense" />
            Despesas
          </span>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="-ml-4 max-sm:-ml-2">
          <CashFlowChart data={report.evolution} />
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-primary">
            Ver os valores em tabela
          </summary>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full tabular-nums">
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="py-2 pr-3 font-medium">Mês</th>
                  <th className="px-3 py-2 text-right font-medium">Receitas</th>
                  <th className="px-3 py-2 text-right font-medium">Despesas</th>
                  <th className="py-2 pl-3 text-right font-medium">
                    Resultado
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...report.evolution].reverse().map((m) => (
                  <tr key={m.month} className="border-b last:border-0">
                    <td className="py-2 pr-3 whitespace-nowrap first-letter:uppercase">
                      {formatMonth(m.month)}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      {formatCurrency(m.income)}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      {formatCurrency(m.expense)}
                    </td>
                    <td className="py-2 pl-3 text-right whitespace-nowrap">
                      {formatCurrency(m.result)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </CardContent>
    </Card>
  )
}
