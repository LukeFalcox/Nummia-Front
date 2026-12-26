import { Suspense, lazy, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import {
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  PiggyBank,
  Plus,
  Sparkles,
  Target,
  Wallet,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { BudgetProgress } from '#/components/budget-progress'
import { CategoryIcon } from '#/components/category-icon'
import { PageHeader } from '#/components/layout/page-header'
import { severityStyle } from '#/components/layout/notifications-bell'
import { EmptyState, ErrorState } from '#/components/layout/states'
import { FitValue, Money } from '#/components/money'
import { MonthPicker } from '#/components/month-picker'
import { TransactionFormDialog } from '#/components/transactions/transaction-form-dialog'
import { Button } from '#/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#/components/ui/card'
import { Progress } from '#/components/ui/progress'
import { Skeleton } from '#/components/ui/skeleton'
import { authStore, useAuth } from '#/features/auth/auth-store'
import {
  dashboardKey,
  loadDashboard,
} from '#/features/dashboard/load-dashboard'
import {
  personLabel,
  savedPerson,
  usePersonFilter,
} from '#/features/household/people'
import { PersonFilter } from '#/features/household/person-filter'
import { InstallCard } from '#/features/install/install-card'
import { TrialCard } from '#/features/billing/trial-card'
import { GettingStarted } from '#/features/onboarding/getting-started'
import { OwnMoneyCard } from '#/features/own-money/own-money-card'
import { PushInvite } from '#/features/push/push-card'
import { UsageSurveyDialog } from '#/features/survey/usage-survey-dialog'
import { useAsync } from '#/hooks/use-async'
import { prefetch } from '#/lib/query-cache'
import {
  cn,
  formatCurrency,
  formatDate,
  formatPercent,
  toYearMonth,
} from '#/lib/utils'

export const Route = createFileRoute('/_app/dashboard')({
  // Quem chega do Raio-X abre no mês do extrato, com o aviso do que entrou.
  validateSearch: (search): { mes?: string; importados?: number } => ({
    ...(/^\d{4}-(0[1-9]|1[0-2])$/.test(String(search.mes)) && {
      mes: String(search.mes),
    }),
    ...(typeof search.importados === 'number' && {
      importados: search.importados,
    }),
  }),
  loaderDeps: ({ search }) => ({ mes: search.mes }),
  // Busca os dados enquanto o código da tela ainda baixa. Não espera a resposta:
  // quem mostra o carregamento e os erros é a tela.
  loader: ({ deps, preload }) => {
    // Só passar pelo link (ou abrir o menu, que foca nele) não vale uma consulta.
    if (preload) return
    const month = deps.mes ?? toYearMonth(new Date())
    const person = savedPerson(authStore.getUser()?.id)
    prefetch(dashboardKey(month, person), () => loadDashboard(month, person))
  },
  component: DashboardPage,
})

// A biblioteca de gráficos é o maior arquivo do app: os números não esperam por ela.
const CashFlowChart = lazy(() =>
  import('#/components/charts/cash-flow-chart').then((m) => ({
    default: m.CashFlowChart,
  })),
)
const SpendingDonut = lazy(() =>
  import('#/components/charts/spending-donut').then((m) => ({
    default: m.SpendingDonut,
  })),
)

function StatCard({
  title,
  value,
  icon: Icon,
  tone,
  hint,
}: {
  title: string
  value: string
  icon: LucideIcon
  tone: 'primary' | 'income' | 'expense' | 'neutral'
  hint?: string
}) {
  const tones = {
    primary: 'bg-primary/12 text-primary',
    income: 'bg-income/12 text-income',
    expense: 'bg-expense/12 text-expense',
    neutral: 'bg-chart-2/12 text-chart-2',
  }
  return (
    <Card className="gap-3 py-5">
      <CardHeader className="px-5">
        <CardDescription>{title}</CardDescription>
        <CardAction>
          <span
            className={cn(
              'flex size-9 items-center justify-center rounded-lg',
              tones[tone],
            )}
          >
            <Icon className="size-4.5" />
          </span>
        </CardAction>
      </CardHeader>
      <CardContent className="px-5">
        <FitValue textClassName="tracking-tight">{value}</FitValue>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  )
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-32 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Skeleton className="h-96 rounded-xl xl:col-span-2" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    </div>
  )
}

function DashboardPage() {
  const { user } = useAuth()
  const { mes, importados } = Route.useSearch()
  const [month, setMonth] = useState(() => mes ?? toYearMonth(new Date()))
  const { people, person } = usePersonFilter()
  const wholeHouse = person ? 'De toda a casa, sem o filtro' : undefined
  const { data, error, isLoading, reload } = useAsync(
    () => loadDashboard(month, person),
    [month, person],
    dashboardKey(month, person),
  )
  const firstName = user?.name.split(' ')[0] ?? ''
  const summary = data?.dashboard.summary

  return (
    <>
      <PageHeader
        title={`Olá, ${firstName}!`}
        description="Aqui está o resumo da sua vida financeira."
        actions={
          <>
            <MonthPicker value={month} onChange={setMonth} />
            <TransactionFormDialog
              onSaved={reload}
              trigger={
                <Button>
                  <Plus /> Nova movimentação
                </Button>
              }
            />
          </>
        }
      />

      <PersonFilter />

      {importados !== undefined && (
        <p
          role="status"
          className={cn(
            'rounded-md px-3 py-2 text-sm',
            importados > 0
              ? 'bg-income/10 text-income'
              : 'bg-destructive/10 text-destructive',
          )}
        >
          {importados > 0
            ? `Extrato salvo: ${importados} ${importados === 1 ? 'lançamento entrou' : 'lançamentos entraram'} na sua conta.`
            : 'Sua conta foi criada, mas o extrato não foi salvo. Envie o arquivo de novo em Movimentações, no botão Importar extrato.'}
        </p>
      )}

      {isLoading && !data ? (
        <DashboardSkeleton />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data && summary ? (
        <>
          {user && (
            <>
              <GettingStarted
                userId={user.id}
                refreshKey={data}
                onChanged={reload}
              />
              <UsageSurveyDialog userId={user.id} />
            </>
          )}
          <OwnMoneyCard refreshKey={data} onChanged={reload} />
          {user && <TrialCard userId={user.id} />}
          <InstallCard />
          {user && <PushInvite userId={user.id} />}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Saldo total"
              value={formatCurrency(summary.totalBalance)}
              icon={Wallet}
              tone="primary"
              hint="Somando as contas ativas"
            />
            <StatCard
              title="Receitas do mês"
              value={formatCurrency(summary.income)}
              icon={ArrowUpRight}
              tone="income"
            />
            <StatCard
              title="Despesas do mês"
              value={formatCurrency(summary.expense)}
              icon={ArrowDownRight}
              tone="expense"
              hint={
                `Resultado: ${formatCurrency(summary.result)}` +
                (summary.ownMoneyOut
                  ? `. Fora desse valor: ${formatCurrency(summary.ownMoneyOut)} que você guardou ou enviou para si`
                  : '')
              }
            />
            <StatCard
              title="Taxa de poupança"
              value={formatPercent(summary.savingsRate)}
              icon={PiggyBank}
              tone="neutral"
              hint="Quanto sobrou das receitas"
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader>
                <CardTitle>Receitas × despesas</CardTitle>
                <CardDescription>Evolução dos últimos 6 meses</CardDescription>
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
              <CardContent className="pl-2 max-sm:pl-2">
                <Suspense fallback={<div className="h-[280px]" />}>
                  <CashFlowChart data={data.dashboard.monthlyEvolution} />
                </Suspense>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Gastos por categoria</CardTitle>
                <CardDescription>
                  Distribuição das despesas do mês
                </CardDescription>
              </CardHeader>
              <CardContent>
                {summary.expensesByCategory.length > 0 ? (
                  <Suspense fallback={<div className="h-44" />}>
                    <SpendingDonut
                      data={summary.expensesByCategory}
                      total={summary.expense}
                    />
                  </Suspense>
                ) : (
                  <EmptyState title="Sem despesas neste mês" />
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader>
                <CardTitle>Últimas movimentações</CardTitle>
                <CardAction>
                  <Button variant="ghost" size="sm" asChild>
                    <Link to="/movimentacoes">Ver todas</Link>
                  </Button>
                </CardAction>
              </CardHeader>
              <CardContent>
                {data.dashboard.recentTransactions.length === 0 ? (
                  <EmptyState
                    title="Nenhuma movimentação ainda"
                    description="Registre um gasto ou uma receita para começar."
                  />
                ) : (
                  <ul className="divide-y">
                    {data.dashboard.recentTransactions.map((t) => (
                      <li
                        key={t.id}
                        className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                      >
                        <CategoryIcon
                          icon={t.category?.icon}
                          color={t.category?.color}
                          fallback={
                            t.type === 'TRANSFER' ? ArrowLeftRight : undefined
                          }
                        />
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
                          <div className="min-w-0 flex-1 basis-20">
                            <p className="truncate text-sm font-medium">
                              {t.description}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {t.type === 'TRANSFER'
                                ? `${t.account.name} → ${t.destinationAccount?.name ?? ''}`
                                : t.ownMoney
                                  ? 'Dinheiro seu, fora dos totais'
                                  : t.category?.name}{' '}
                              · {formatDate(t.date)}
                              {people.length > 0 &&
                                ` · ${personLabel(people, t.personId)}`}
                            </p>
                          </div>
                          <Money
                            value={t.amount}
                            type={t.type}
                            ownMoney={t.ownMoney}
                            className="ml-auto text-sm"
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="size-4 text-primary" /> Recomendações
                </CardTitle>
                <CardDescription>
                  {wholeHouse ?? 'Pontos de atenção identificados no mês'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.recommendations.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    Tudo tranquilo por aqui. Continue assim!
                  </p>
                )}
                {data.recommendations.slice(0, 4).map((rec, i) => {
                  const style = severityStyle[rec.severity]
                  const Icon = style.icon
                  return (
                    <div
                      key={`${rec.type}-${i}`}
                      className="flex gap-3 rounded-lg border p-3"
                    >
                      <span
                        className={cn(
                          'flex size-8 shrink-0 items-center justify-center rounded-md',
                          style.className,
                        )}
                      >
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-medium">{rec.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {rec.message}
                        </p>
                      </div>
                    </div>
                  )
                })}
                <Button variant="outline" className="w-full" asChild>
                  <Link to="/assistente">Conversar com o assistente</Link>
                </Button>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Orçamentos do mês</CardTitle>
                {wholeHouse && <CardDescription>{wholeHouse}</CardDescription>}
                <CardAction>
                  <Button variant="ghost" size="sm" asChild>
                    <Link to="/categorias">Planejar</Link>
                  </Button>
                </CardAction>
              </CardHeader>
              <CardContent className="space-y-4">
                {data.dashboard.budgets.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Nenhum orçamento definido para este mês.
                  </p>
                ) : (
                  [...data.dashboard.budgets]
                    .sort((a, b) => b.usedPercentage - a.usedPercentage)
                    .slice(0, 5)
                    .map((b) => (
                      <div key={b.id} className="space-y-1.5">
                        <div className="flex flex-wrap justify-between gap-x-2 text-sm">
                          <span className="max-w-full truncate font-medium">
                            {b.categoryName}
                          </span>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {formatCurrency(b.spent)} de{' '}
                            {formatCurrency(b.limitAmount)}
                          </span>
                        </div>
                        <BudgetProgress
                          value={b.usedPercentage}
                          status={b.status}
                        />
                      </div>
                    ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Metas ativas</CardTitle>
                {wholeHouse && <CardDescription>{wholeHouse}</CardDescription>}
                <CardAction>
                  <Button variant="ghost" size="sm" asChild>
                    <Link to="/metas">Ver metas</Link>
                  </Button>
                </CardAction>
              </CardHeader>
              <CardContent className="space-y-4">
                {data.dashboard.goals.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Nenhuma meta ativa.
                  </p>
                ) : (
                  data.dashboard.goals.slice(0, 4).map((g) => (
                    <div key={g.id} className="flex items-center gap-3">
                      <CategoryIcon
                        icon={g.icon}
                        color={g.color}
                        fallback={Target}
                      />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex justify-between gap-2 text-sm">
                          <span className="truncate font-medium">{g.name}</span>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {formatPercent(g.progressPercentage)}
                          </span>
                        </div>
                        <Progress
                          value={g.progressPercentage}
                          indicatorStyle={
                            g.color ? { backgroundColor: g.color } : undefined
                          }
                        />
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}
    </>
  )
}
