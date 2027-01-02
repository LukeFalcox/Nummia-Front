import { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { ImportStatementDialog } from '#/features/import/import-statement-dialog'
import { takeSharedStatement } from '#/features/import/shared-statement'
import { downloadFile } from '#/lib/download'
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Pencil,
  Plus,
  Repeat,
  Search,
  Download,
  Trash2,
  Upload,
} from 'lucide-react'
import {
  accountApi,
  analysisApi,
  apiErrorMessage,
  categoryApi,
  transactionApi,
} from '#/api/api'
import type { Transaction, TransactionType } from '#/api/types'
import { CategoryIcon } from '#/components/category-icon'
import { StatPanel } from '#/components/stat-panel'
import { PageHeader } from '#/components/layout/page-header'
import { EmptyState, ErrorState } from '#/components/layout/states'
import { Money } from '#/components/money'
import { MonthPicker } from '#/components/month-picker'
import { TransactionFormDialog } from '#/components/transactions/transaction-form-dialog'
import { Button } from '#/components/ui/button'
import { Card, CardContent } from '#/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu'
import { Input } from '#/components/ui/input'
import { NativeSelect } from '#/components/ui/native-select'
import { Skeleton } from '#/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '#/components/ui/tabs'
import { DeleteInstallmentDialog } from '#/features/accounts/delete-transaction-dialog'
import { personLabel, usePersonFilter } from '#/features/household/people'
import { PersonFilter } from '#/features/household/person-filter'
import { OwnMoneyCard } from '#/features/own-money/own-money-card'
import { useAsync } from '#/hooks/use-async'
import { useDebouncedValue } from '#/hooks/use-debounced-value'
import {
  formatCurrency,
  formatDate,
  formatMonth,
  monthRange,
  toYearMonth,
} from '#/lib/utils'

export const Route = createFileRoute('/_app/movimentacoes')({
  /** ?mes=2026-12 abre já naquele mês. */
  validateSearch: (search: Record<string, unknown>): { mes?: string } => ({
    mes:
      typeof search.mes === 'string' &&
      /^\d{4}-(0[1-9]|1[0-2])$/.test(search.mes)
        ? search.mes
        : undefined,
  }),
  component: TransactionsPage,
})

const PAGE_SIZE = 20

function TransactionsPage() {
  const { mes } = Route.useSearch()
  const [month, setMonth] = useState(() => mes ?? toYearMonth(new Date()))
  const [type, setType] = useState<TransactionType | 'ALL'>('ALL')
  const [categoryId, setCategoryId] = useState('')
  const [accountId, setAccountId] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [showHidden, setShowHidden] = useState(false)
  const [editing, setEditing] = useState<Transaction | undefined>()
  const [actionError, setActionError] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [sharedFile, setSharedFile] = useState<File | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const debouncedSearch = useDebouncedValue(search)
  const { people, person } = usePersonFilter()
  useEffect(() => setPage(0), [person])

  // Extrato enviado pelo botão Compartilhar do Android.
  useEffect(() => {
    void takeSharedStatement().then((file) => {
      if (!file) return
      setSharedFile(file)
      setImportOpen(true)
    })
  }, [])

  const lookups = useAsync(
    async () => {
      const [categories, accounts] = await Promise.all([
        categoryApi.list(),
        accountApi.list(true),
      ])
      return { categories, accounts }
    },
    [],
    'movimentacoes|filtros',
  )

  // Investimentos ficam na aba deles: aqui só aparecem se a pessoa pedir.
  const askedForInvestments =
    lookups.data?.accounts.find((a) => a.id === accountId)?.type ===
      'INVESTMENT' ||
    lookups.data?.categories
      .find((c) => c.id === categoryId)
      ?.name.toLowerCase() === 'investimentos'
  const daily = !showHidden && !askedForInvestments
  const filters = {
    ...monthRange(month),
    type: type === 'ALL' ? undefined : type,
    categoryId: categoryId || undefined,
    accountId: accountId || undefined,
    search: debouncedSearch.trim() || undefined,
    person,
  }

  const list = useAsync(
    () =>
      transactionApi.list({
        ...filters,
        daily: daily || undefined,
        page,
        size: PAGE_SIZE,
      }),
    [month, type, categoryId, accountId, debouncedSearch, person, daily, page],
    // Buscas digitadas não ficam guardadas.
    debouncedSearch.trim()
      ? undefined
      : `movimentacoes|${[month, type, categoryId, accountId, person, daily, page].join('|')}`,
  )
  // Mês vazio (comum no começo do mês): onde está o lançamento anterior mais próximo.
  const isEmpty = list.data?.totalElements === 0
  const previous = useAsync(
    () =>
      isEmpty
        ? transactionApi
            .list({
              ...filters,
              from: undefined,
              daily: daily || undefined,
              size: 1,
            })
            .then((r) => r.content.at(0)?.date.slice(0, 7) ?? null)
        : Promise.resolve(null),
    [
      isEmpty,
      month,
      type,
      categoryId,
      accountId,
      debouncedSearch,
      person,
      daily,
    ],
  )
  // Quantos lançamentos do banco ficaram fora da lista, para o saldo não parecer errado.
  const everything = useAsync(
    () =>
      askedForInvestments
        ? Promise.resolve(0)
        : Promise.all([
            transactionApi.list({ ...filters, size: 1 }),
            transactionApi.list({ ...filters, daily: true, size: 1 }),
          ]).then(([all, shown]) => all.totalElements - shown.totalElements),
    [
      month,
      type,
      categoryId,
      accountId,
      debouncedSearch,
      person,
      askedForInvestments,
    ],
  )
  const hidden = everything.data ?? 0
  const totals = useAsync(
    () => analysisApi.summary(month, person),
    [month, person],
    `movimentacoes|totais|${month}|${person ?? ''}`,
  )

  function resetPage<T>(setter: (v: T) => void) {
    return (value: T) => {
      setter(value)
      setPage(0)
    }
  }

  /** " · lançado por Falco", quando quem lançou não é a pessoa do lançamento. */
  function authorText(t: Transaction) {
    const author = people.find((p) => p.id === t.createdBy)
    return author && author.id !== t.personId
      ? ` · lançado por ${author.name}`
      : ''
  }

  function reloadAll() {
    void list.reload()
    void everything.reload()
    void totals.reload()
  }

  const [exporting, setExporting] = useState(false)

  /** Baixa em planilha o que está na tela: mês e filtros atuais. */
  async function handleExport() {
    setActionError(null)
    setExporting(true)
    try {
      const sheet = await transactionApi.exportXlsx({
        ...filters,
        daily: daily || undefined,
      })
      downloadFile(sheet, `nummia-movimentacoes-${month}.xlsx`)
    } catch (err) {
      setActionError(apiErrorMessage(err))
    } finally {
      setExporting(false)
    }
  }

  const [removingInstallment, setRemovingInstallment] =
    useState<Transaction | null>(null)

  async function handleRemove(t: Transaction) {
    if (t.installmentGroup) {
      setRemovingInstallment(t)
      return
    }
    if (!window.confirm(`Excluir "${t.description}"?`)) return
    setActionError(null)
    try {
      await transactionApi.remove(t.id)
      reloadAll()
    } catch (err) {
      setActionError(apiErrorMessage(err))
    }
  }

  const data = list.data
  const categoriesForFilter =
    lookups.data?.categories.filter((c) => type === 'ALL' || c.type === type) ??
    []

  return (
    <>
      <PageHeader
        title="Movimentações"
        description="Registre e acompanhe receitas, despesas e transferências."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => void handleExport()}
              disabled={exporting}
            >
              <Download /> {exporting ? 'Exportando…' : 'Exportar planilha'}
            </Button>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <Upload /> Importar extrato
            </Button>
            <TransactionFormDialog
              onSaved={reloadAll}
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

      <Card className="py-4">
        <CardContent className="flex flex-col gap-3 px-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <MonthPicker value={month} onChange={resetPage(setMonth)} />
            <Tabs
              value={type}
              onValueChange={(v) => {
                setType(v as TransactionType | 'ALL')
                setCategoryId('')
                setPage(0)
              }}
            >
              <TabsList className="w-full lg:w-auto">
                <TabsTrigger value="ALL">Todas</TabsTrigger>
                <TabsTrigger value="INCOME">Receitas</TabsTrigger>
                <TabsTrigger value="EXPENSE">Despesas</TabsTrigger>
                <TabsTrigger value="TRANSFER">Transf.</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <NativeSelect
              value={accountId}
              onChange={(e) => resetPage(setAccountId)(e.target.value)}
              aria-label="Filtrar por conta"
            >
              <option value="">Todas as contas</option>
              {lookups.data?.accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              value={categoryId}
              onChange={(e) => resetPage(setCategoryId)(e.target.value)}
              aria-label="Filtrar por categoria"
              disabled={type === 'TRANSFER'}
            >
              <option value="">Todas as categorias</option>
              {categoriesForFilter.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </NativeSelect>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Buscar descrição…"
                className="pl-9"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(0)
                }}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <StatPanel
        stats={[
          {
            label: 'Receitas do mês',
            value: totals.data ? formatCurrency(totals.data.income) : '—',
            className: 'text-income',
          },
          {
            label: 'Despesas do mês',
            value: totals.data ? formatCurrency(totals.data.expense) : '—',
            className: 'text-expense',
          },
          {
            label: 'Resultado',
            value: totals.data ? formatCurrency(totals.data.result) : '—',
          },
        ]}
      />

      <OwnMoneyCard refreshKey={list.data} onChanged={reloadAll} />

      <ImportStatementDialog
        open={importOpen}
        sharedFile={sharedFile}
        onOpenChange={(open) => {
          setImportOpen(open)
          if (!open) setSharedFile(null)
        }}
        onImported={(count, investmentsUpdated = 0) => {
          setNotice(
            `${count} lançamento${count === 1 ? '' : 's'} importado${count === 1 ? '' : 's'}.` +
              (investmentsUpdated > 0
                ? ` ${investmentsUpdated} aplicaç${investmentsUpdated === 1 ? 'ão já lançada atualizou' : 'ões já lançadas atualizaram'} a aba Investimentos.`
                : '') +
              ' Use o seletor de mês para ver outros períodos.',
          )
          reloadAll()
        }}
      />

      {notice && (
        <p
          role="status"
          className="rounded-md bg-income/10 px-3 py-2 text-sm text-income"
        >
          {notice}
        </p>
      )}

      {actionError && (
        <p
          role="alert"
          className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {actionError}
        </p>
      )}

      {list.error ? (
        <ErrorState error={list.error} onRetry={list.reload} />
      ) : list.isLoading && !data ? (
        <Skeleton className="h-96 rounded-xl" />
      ) : !data || data.content.length === 0 ? (
        <EmptyState
          title={
            previous.data
              ? `Nada em ${formatMonth(month)} ainda`
              : 'Nenhuma movimentação encontrada'
          }
          description={
            previous.data
              ? `Os lançamentos mais recentes são de ${formatMonth(previous.data)}.`
              : 'Ajuste os filtros ou registre uma nova movimentação.'
          }
          action={
            previous.data && (
              <Button
                variant="outline"
                onClick={() => resetPage(setMonth)(previous.data!)}
              >
                Ver {formatMonth(previous.data)}
              </Button>
            )
          }
        />
      ) : (
        <Card className="gap-0 py-2">
          <ul className="divide-y">
            {data.content.map((t) => (
              <li
                key={t.id}
                className="flex items-center gap-3 px-4 py-3 sm:px-6"
              >
                <CategoryIcon
                  icon={t.category?.icon}
                  color={t.category?.color}
                  fallback={t.type === 'TRANSFER' ? ArrowLeftRight : undefined}
                />
                {/* Se o valor não cabe ao lado da descrição, desce para a linha de baixo. */}
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
                  <button
                    type="button"
                    className="min-w-0 flex-1 basis-20 text-left"
                    onClick={() => setEditing(t)}
                  >
                    <p className="flex items-center gap-1.5 text-sm font-medium">
                      <span className="truncate">{t.description}</span>
                      {t.recurring && (
                        <span
                          title={
                            t.nextOccurrence
                              ? `Recorrente: próximo lançamento em ${formatDate(t.nextOccurrence)}`
                              : 'Recorrente'
                          }
                          className="inline-flex shrink-0"
                        >
                          <Repeat
                            className="size-3.5 shrink-0 text-muted-foreground"
                            aria-label="Recorrente"
                          />
                        </span>
                      )}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {people.length > 0 &&
                        `${personLabel(people, t.personId)} · `}
                      {t.type === 'TRANSFER'
                        ? `${t.account.name} → ${t.destinationAccount?.name ?? ''}`
                        : `${t.ownMoney ? 'Fora dos totais' : (t.category?.name ?? '')} · ${t.account.name}`}
                      {authorText(t)}
                    </p>
                  </button>
                  <span className="hidden w-20 text-right text-xs text-muted-foreground sm:block">
                    {formatDate(t.date, { day: '2-digit', month: '2-digit' })}
                  </span>
                  <Money
                    value={t.amount}
                    type={t.type}
                    ownMoney={t.ownMoney}
                    className="ml-auto text-right text-sm sm:min-w-32"
                  />
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Ações de ${t.description}`}
                      className="text-muted-foreground"
                    >
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setEditing(t)}>
                      <Pencil /> Editar
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() => void handleRemove(t)}
                    >
                      <Trash2 /> Excluir
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between border-t px-4 pt-3 pb-1 text-sm text-muted-foreground sm:px-6">
            <span>
              {data.totalElements}{' '}
              {data.totalElements === 1 ? 'movimentação' : 'movimentações'}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="icon"
                className="size-8"
                aria-label="Página anterior"
                disabled={page === 0}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft />
              </Button>
              <span className="tabular-nums">
                {data.page + 1} / {Math.max(1, data.totalPages)}
              </span>
              <Button
                variant="outline"
                size="icon"
                className="size-8"
                aria-label="Próxima página"
                disabled={data.last}
                onClick={() => setPage((p) => p + 1)}
              >
                <ChevronRight />
              </Button>
            </div>
          </div>
        </Card>
      )}

      {hidden > 0 && (
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          <span>
            {hidden === 1
              ? '1 lançamento não é receita nem despesa'
              : `${hidden} lançamentos não são receita nem despesa`}{' '}
            (aplicação, resgate, rendimento ou transferência para você).
          </span>
          <Button
            variant="link"
            size="sm"
            className="h-auto p-0 text-xs"
            onClick={() => resetPage(setShowHidden)(!showHidden)}
          >
            {showHidden ? 'Ocultar' : 'Mostrar'}
          </Button>
        </p>
      )}

      <TransactionFormDialog
        transaction={editing}
        open={!!editing}
        onOpenChange={(open) => !open && setEditing(undefined)}
        onSaved={reloadAll}
      />
      <DeleteInstallmentDialog
        transaction={removingInstallment}
        onOpenChange={(open) => !open && setRemovingInstallment(null)}
        onDeleted={reloadAll}
      />
    </>
  )
}
