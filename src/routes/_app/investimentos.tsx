import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import {
  Building2,
  ChevronRight,
  FileUp,
  Landmark,
  Link2,
  MoreHorizontal,
  Newspaper,
  Pencil,
  PiggyBank,
  Plus,
  Printer,
  RefreshCw,
  ShieldCheck,
  Trash2,
  TrendingDown,
  TrendingUp,
  Unplug,
  Wallet,
} from 'lucide-react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import {
  apiErrorMessage,
  apiFieldErrors,
  investmentApi,
  isPlanLimitError,
  openFinanceApi,
} from '#/api/api'
import type {
  Investment,
  InvestmentIncome,
  InvestmentRequest,
  InvestmentSummary,
  InvestmentType,
  OpenFinanceAvailability,
  OpenFinanceConnection,
} from '#/api/types'
import { Field, FormError } from '#/components/form'
import { StatPanel } from '#/components/stat-panel'
import { PageHeader } from '#/components/layout/page-header'
import { EmptyState, ErrorState } from '#/components/layout/states'
import { longAmountClass } from '#/components/money'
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '#/components/ui/dropdown-menu'
import { Input } from '#/components/ui/input'
import { NativeSelect } from '#/components/ui/native-select'
import { Skeleton } from '#/components/ui/skeleton'
import { Switch } from '#/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '#/components/ui/tabs'
import {
  INVESTMENT_TYPES,
  connectionStatus,
  investmentSubtypeLabel,
  investmentTypeLabel,
  rateLabel,
} from '#/features/investments/investment-labels'
import {
  FII_TYPE_LABELS,
  allocation,
  fiiType,
  investmentKind,
  kindColor,
} from '#/features/investments/fiis'
import type { InvestmentKind } from '#/features/investments/fiis'
import {
  detailedAllocation,
  sectorLabel,
} from '#/features/investments/subclasses'
import { HistoryCard } from '#/features/investments/history-card'
import { IncomeCard } from '#/features/investments/income-card'
import { NewsTab } from '#/features/investments/news-tab'
import { MeuPluggyDialog } from '#/features/investments/meu-pluggy-dialog'
import { openPluggyConnect } from '#/features/investments/pluggy-connect'
import {
  PORTFOLIO_PDF,
  PortfolioReportDialog,
} from '#/features/investments/portfolio-report-dialog'
import { takePendingPdf } from '#/features/reports/load-report-pdf'
import { useAsync } from '#/hooks/use-async'
import {
  amountToInput,
  cn,
  formatCurrency,
  formatDate,
  formatPercent,
  formatQuantity,
  parseAmount,
} from '#/lib/utils'

export const Route = createFileRoute('/_app/investimentos')({
  // O lembrete por e-mail já abre a importação: /investimentos?importar=b3
  // A subaba também fica no endereço: /investimentos?aba=noticias
  validateSearch: (
    search: Record<string, unknown>,
  ): { importar?: 'b3'; aba?: 'calculadoras' | 'noticias' } =>
    search.importar === 'b3'
      ? { importar: 'b3' }
      : search.aba === 'calculadoras' || search.aba === 'noticias'
        ? { aba: search.aba }
        : {},
  // As calculadoras agora ficam no Simular das Metas; o endereço antigo leva até elas.
  beforeLoad: ({ search }) => {
    if (search.aba === 'calculadoras')
      throw redirect({
        to: '/metas',
        search: { simular: true },
        replace: true,
      })
  },
  component: InvestmentsPage,
})

interface PageData {
  investments: Array<Investment>
  summary: InvestmentSummary
  /** Ausente se o servidor ainda não tem proventos. */
  income?: InvestmentIncome
  connections: Array<OpenFinanceConnection>
  availability: OpenFinanceAvailability
}

async function loadPage(): Promise<PageData> {
  const [investments, summary, income, connections, availability] =
    await Promise.all([
      investmentApi.list(),
      investmentApi.summary(),
      investmentApi.income().catch(() => undefined),
      openFinanceApi.connections(),
      openFinanceApi.status(),
    ])
  return { investments, summary, income, connections, availability }
}

// ---------- Resumo ----------

function SummaryCards({ summary }: { summary: InvestmentSummary }) {
  const positive = summary.profit >= 0
  const items = [
    {
      label: 'Patrimônio investido',
      value: formatCurrency(summary.totalBalance),
      hint: `${summary.count} ${summary.count === 1 ? 'investimento' : 'investimentos'}`,
      icon: Wallet,
    },
    {
      label: 'Valor aplicado',
      value: formatCurrency(summary.totalInvested),
      hint: 'Dos investimentos com valor aplicado informado',
      icon: PiggyBank,
    },
    {
      label: 'Rendimento',
      value: `${positive ? '+ ' : '− '}${formatCurrency(Math.abs(summary.profit))}`,
      hint:
        summary.profitPercent !== undefined
          ? `${positive ? '+' : ''}${formatPercent(summary.profitPercent, 2)} sobre o aplicado`
          : 'Informe o valor aplicado para ver o rendimento',
      icon: positive ? TrendingUp : TrendingDown,
      className:
        summary.profitPercent !== undefined
          ? positive
            ? 'text-income'
            : 'text-expense'
          : undefined,
    },
  ]
  return <StatPanel stats={items} />
}

/** Tons da cor da classe, do mais forte (a maior subcategoria) para o mais suave. */
const shade = (color: string, index: number, count: number) =>
  `color-mix(in oklab, ${color} ${Math.round(100 - (index / Math.max(count, 4)) * 70)}%, var(--card))`

const DETAILS_KEY = 'nummia.allocation.details'

/** O detalhamento começa desligado; a escolha fica só no aparelho. */
function loadDetails() {
  try {
    return localStorage.getItem(DETAILS_KEY) === 'true'
  } catch {
    return false
  }
}

function saveDetails(on: boolean) {
  try {
    localStorage.setItem(DETAILS_KEY, String(on))
  } catch {
    // sem localStorage: vale só até sair da tela
  }
}

function AllocationCard({ investments }: { investments: Array<Investment> }) {
  const [details, setDetails] = useState(loadDetails)
  const all = detailedAllocation(investments)
  const canDetail = all.some((s) => s.parts.length > 0)
  const slices = details ? all : all.map((s) => ({ ...s, parts: [] }))
  const total = slices.reduce((sum, s) => sum + s.balance, 0)
  const data = slices.map((s) => {
    const fill = kindColor(s.kind)
    return {
      ...s,
      fill,
      parts: s.parts.map((p, n) => ({
        ...p,
        fill: shade(fill, n, s.parts.length),
      })),
    }
  })
  const detailed = details && canDetail
  // O anel de fora repete a classe que não tem subcategorias, para os dois fecharem juntos.
  const outer = data.flatMap((s) => (s.parts.length > 0 ? s.parts : [s]))
  const share = (balance: number) => formatPercent((balance / total) * 100, 1)
  const ring = {
    dataKey: 'balance',
    nameKey: 'label',
    // O padrão leva 2 s para fechar a rosca: o número não pode esperar.
    animationBegin: 0,
    animationDuration: 400,
    animationEasing: 'ease-out',
    // Contorno da cor do fundo: separa as fatias sem tirar um anel do lugar do outro.
    stroke: 'var(--card)',
    strokeWidth: 2,
  } as const
  return (
    <Card>
      <CardHeader>
        <CardTitle>Divisão da carteira</CardTitle>
        <CardDescription>
          {detailed
            ? 'Quanto cada classe e cada subcategoria representam do total.'
            : 'Quanto cada classe representa do total.'}
        </CardDescription>
        {canDetail && (
          <CardAction>
            <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
              Detalhar
              <Switch
                checked={details}
                onCheckedChange={(on) => {
                  setDetails(on)
                  saveDetails(on)
                }}
              />
            </label>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Seus investimentos aparecem aqui divididos por classe.
          </p>
        ) : (
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <div className="relative size-40 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    {...ring}
                    data={data}
                    innerRadius={detailed ? '50%' : '68%'}
                    outerRadius={detailed ? '72%' : '100%'}
                  >
                    {data.map((entry) => (
                      <Cell key={entry.kind} fill={entry.fill} />
                    ))}
                  </Pie>
                  {detailed && (
                    <Pie
                      {...ring}
                      data={outer}
                      innerRadius="75%"
                      outerRadius="100%"
                    >
                      {outer.map((entry, n) => (
                        <Cell key={n} fill={entry.fill} />
                      ))}
                    </Pie>
                  )}
                  <Tooltip
                    contentStyle={{
                      background: 'var(--popover)',
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      fontSize: 13,
                    }}
                    itemStyle={{ color: 'var(--popover-foreground)' }}
                    formatter={(value) => formatCurrency(Number(value))}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="w-full min-w-0 space-y-3 text-sm">
              {data.map((item) => (
                <li key={item.kind} className="space-y-1.5">
                  <AllocationRow
                    label={item.label}
                    value={share(item.balance)}
                    color={item.fill}
                  />
                  {item.parts.length > 0 && (
                    <ul className="space-y-1 pl-4.5">
                      {item.parts.map((part) => (
                        <li key={part.label}>
                          <AllocationRow
                            small
                            label={part.label}
                            value={share(part.balance)}
                            color={part.fill}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function AllocationRow({
  label,
  value,
  color,
  small,
}: {
  label: string
  value: string
  color: string
  small?: boolean
}) {
  return (
    <div
      className={cn(
        'flex items-baseline gap-2',
        small && 'text-[0.8125rem] text-muted-foreground',
      )}
    >
      <span
        className={cn('shrink-0 rounded-full', small ? 'size-2' : 'size-2.5')}
        style={{ backgroundColor: color }}
      />
      <span className="min-w-0 flex-1">{label}</span>
      <span className="text-muted-foreground tabular-nums">{value}</span>
    </div>
  )
}

// ---------- Open Finance ----------

function InstitutionLogo({
  connection,
}: {
  connection: OpenFinanceConnection
}) {
  if (connection.imageUrl)
    return (
      <img
        src={connection.imageUrl}
        alt=""
        className="size-9 shrink-0 rounded-full border bg-white object-contain p-1"
      />
    )
  return (
    <span
      className="flex size-9 shrink-0 items-center justify-center rounded-full text-white"
      style={{ backgroundColor: connection.primaryColor ?? 'var(--primary)' }}
    >
      <Landmark className="size-4" />
    </span>
  )
}

function ConnectionsCard({
  availability,
  connections,
  busy,
  onConnect,
  onReconnect,
  onSync,
  onRemove,
  onImport,
}: {
  availability: OpenFinanceAvailability
  connections: Array<OpenFinanceConnection>
  busy: string | null
  onConnect: () => void
  onReconnect: (c: OpenFinanceConnection) => void
  onSync: (c: OpenFinanceConnection) => void
  onRemove: (c: OpenFinanceConnection) => void
  onImport: () => void
}) {
  if (!availability.enabled)
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileUp className="size-4" /> Planilha da B3
          </CardTitle>
          <CardDescription>
            Traz XP, Rico, Nu e outras corretoras de uma vez, de graça.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted-foreground">
            Importe a Posição para ver sua carteira e a Movimentação para ver
            proventos e preço médio. O que não está na B3 você lança à mão.
          </p>
          <Button variant="outline" onClick={onImport}>
            <FileUp /> Escolher planilha
          </Button>
        </CardContent>
      </Card>
    )
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Link2 className="size-4" />{' '}
          {availability.personal ? 'MeuPluggy' : 'Open Finance'}
        </CardTitle>
        <CardDescription>
          Traga os investimentos do seu banco ou corretora automaticamente.
        </CardDescription>
        {connections.length > 0 && (
          <CardAction>
            <Button
              size="sm"
              variant="outline"
              onClick={onConnect}
              disabled={busy !== null}
            >
              <Plus /> Conectar
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {connections.length === 0 ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-muted-foreground">
              Conecte sua corretora ou banco e veja renda fixa, fundos, ações e
              previdência em um só lugar, atualizados todo dia.
            </p>
            <Button onClick={onConnect} disabled={busy !== null}>
              <Building2 />{' '}
              {availability.personal
                ? 'Conectar MeuPluggy'
                : 'Conectar banco ou corretora'}
            </Button>
          </div>
        ) : (
          <ul className="divide-y">
            {connections.map((c) => {
              const status = connectionStatus(c.status)
              const needsLogin = status.tone === 'warn'
              return (
                <li key={c.id} className="flex items-center gap-3 py-2.5">
                  <InstitutionLogo connection={c} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-medium">
                      {c.institution}
                      <Badge
                        variant={
                          status.tone === 'ok'
                            ? 'income'
                            : status.tone === 'warn'
                              ? 'expense'
                              : 'secondary'
                        }
                      >
                        {status.label}
                      </Badge>
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {c.investments}{' '}
                      {c.investments === 1 ? 'investimento' : 'investimentos'}
                      {c.lastSyncedAt &&
                        ` · atualizado em ${new Date(c.lastSyncedAt).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}`}
                    </p>
                    {c.errorMessage && needsLogin && (
                      <p className="truncate text-xs text-expense">
                        {c.errorMessage}
                      </p>
                    )}
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Ações de ${c.institution}`}
                        disabled={busy !== null}
                      >
                        {busy === c.id ? (
                          <RefreshCw className="animate-spin" />
                        ) : (
                          <MoreHorizontal />
                        )}
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => onSync(c)}>
                        <RefreshCw /> Atualizar agora
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => onReconnect(c)}>
                        <Link2 />{' '}
                        {availability.personal ? 'Trocar código' : 'Reconectar'}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        variant="destructive"
                        onSelect={() => onRemove(c)}
                      >
                        <Unplug /> Desconectar
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              )
            })}
          </ul>
        )}
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
          Conexão pelo Open Finance Brasil, com o seu consentimento, feita pela
          Pluggy. O Nummia só lê seus investimentos
          {availability.personal && ' e extratos'}: não vê sua senha e não
          movimenta dinheiro.
        </p>
      </CardContent>
    </Card>
  )
}

// ---------- Lista ----------

function InvestmentRow({
  investment: i,
  onEdit,
  onRemove,
}: {
  investment: Investment
  onEdit: () => void
  onRemove: () => void
}) {
  const fii = fiiType(i)
  const details = [
    fii
      ? FII_TYPE_LABELS[fii].one
      : (investmentSubtypeLabel(i.subtype) ?? investmentTypeLabel(i.type)),
    sectorLabel(i.sector),
    i.institution,
    rateLabel(i.annualRate, i.rateType),
    i.dueDate &&
      `vence ${formatDate(i.dueDate, { day: '2-digit', month: 'short', year: 'numeric' })}`,
  ].filter(Boolean)
  return (
    // O link do nome cobre a linha toda; o menu fica por cima dele.
    <li className="relative flex items-center gap-3 rounded-md py-3 hover:bg-muted/50">
      <span
        className="h-9 w-1 shrink-0 rounded-full"
        style={{ backgroundColor: kindColor(investmentKind(i)) }}
      />
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
        <div className="min-w-0 flex-1 basis-40">
          <p className="flex items-center gap-2 text-sm font-medium">
            <Link
              to="/investimentos/$id"
              params={{ id: i.id }}
              className="truncate outline-none after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-ring"
            >
              {i.name}
            </Link>
            {i.code && i.code !== i.name && (
              <span className="shrink-0 text-xs text-muted-foreground">
                {i.code}
              </span>
            )}
            {i.source === 'B3' && (
              <Badge variant="secondary" title="Importado da planilha da B3">
                B3
              </Badge>
            )}
            {i.source === 'OPEN_FINANCE' && (
              <Link2
                className="size-3.5 shrink-0 text-muted-foreground"
                aria-label="Trazido pelo Open Finance"
              />
            )}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {details.join(' · ')}
          </p>
          {!!i.quantity && i.type !== 'FIXED_INCOME' && (
            <p className="text-xs text-muted-foreground tabular-nums">
              {formatQuantity(i.quantity)} un. · preço{' '}
              {formatCurrency(i.balance / i.quantity)}
              {i.investedAmount !== undefined &&
                ` · médio ${formatCurrency(i.investedAmount / i.quantity)}`}
            </p>
          )}
        </div>
        <div className="ml-auto shrink-0 text-right">
          <p
            className={cn(
              'text-sm font-semibold tabular-nums',
              longAmountClass(i.balance),
            )}
          >
            {formatCurrency(i.balance)}
          </p>
          {i.profit !== undefined && (
            <p
              className={cn(
                'text-xs tabular-nums',
                i.profit >= 0 ? 'text-income' : 'text-expense',
              )}
            >
              {i.profit >= 0 ? '+ ' : '− '}
              {formatCurrency(Math.abs(i.profit))}
            </p>
          )}
        </div>
      </div>
      {i.source === 'MANUAL' ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="relative"
              aria-label={`Ações de ${i.name}`}
            >
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil /> Editar
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onRemove}>
              <Trash2 /> Excluir
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <span className="flex size-9 items-center justify-center">
          <ChevronRight className="size-4 text-muted-foreground" />
        </span>
      )}
    </li>
  )
}

// ---------- Formulário (lançamento manual) ----------

const RATE_TYPES = [
  { value: '', label: 'Prefixado (% a.a.)' },
  { value: 'CDI', label: '% do CDI' },
  { value: 'SELIC', label: '% da Selic' },
  { value: 'IPCA', label: 'IPCA + % a.a.' },
]

function InvestmentFormDialog({
  open,
  investment,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  investment?: Investment
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const [type, setType] = useState<InvestmentType>('FIXED_INCOME')
  const [quantity, setQuantity] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    setType(investment?.type ?? 'FIXED_INCOME')
    setQuantity(
      investment?.quantity === undefined
        ? ''
        : formatQuantity(investment.quantity),
    )
    setError(null)
    setFieldErrors({})
  }, [open, investment])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const balance = parseAmount(form.get('balance'))
    const invested = parseAmount(form.get('investedAmount'))
    const rate = parseAmount(form.get('annualRate'))
    const code = String(form.get('code') ?? '').trim()
    const units = quoted ? parseAmount(quantity) : undefined
    if (units !== undefined && !(units > 0))
      return setFieldErrors({ quantity: 'Digite um número maior que zero.' })
    if (units !== undefined && !code)
      return setFieldErrors({ code: 'Digite o código da moeda. Ex.: BTC' })
    // Sem mudar a quantidade, o último valor serve se a cotação falhar.
    const lastBalance =
      units !== undefined && units === investment?.quantity
        ? investment.balance
        : undefined
    const body: InvestmentRequest = {
      name: String(form.get('name')).trim(),
      type,
      institution: String(form.get('institution') ?? '').trim() || undefined,
      code: code || undefined,
      balance: !Number.isNaN(balance) ? balance : quoted ? lastBalance : -1,
      quantity: units,
      investedAmount: Number.isNaN(invested) ? undefined : invested,
      annualRate: Number.isNaN(rate) ? undefined : rate,
      rateType: String(form.get('rateType') ?? '') || undefined,
      dueDate: String(form.get('dueDate') ?? '') || undefined,
      subtype: investment?.subtype,
      note: investment?.note,
    }
    try {
      if (investment) await investmentApi.update(investment.id, body)
      else await investmentApi.create(body)
      onOpenChange(false)
      onSaved()
    } catch (err) {
      if (isPlanLimitError(err)) return onOpenChange(false)
      const fields = apiFieldErrors(err)
      setFieldErrors(fields)
      setError(Object.keys(fields).length === 0 ? apiErrorMessage(err) : null)
    }
  }

  const fixedIncome = type === 'FIXED_INCOME'
  const crypto = type === 'CRYPTO'
  /** Com a quantidade, o valor em reais vem da cotação. */
  const quoted = crypto && quantity.trim() !== ''
  const listed = type === 'EQUITY' || type === 'ETF' || type === 'CRYPTO'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {investment ? 'Editar investimento' : 'Lançar investimento'}
          </DialogTitle>
          <DialogDescription>
            Atualize o saldo quando quiser para acompanhar o rendimento.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tipo" htmlFor="type" error={fieldErrors.type}>
              <NativeSelect
                id="type"
                value={type}
                onChange={(e) => setType(e.target.value as InvestmentType)}
              >
                {INVESTMENT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Nome" htmlFor="name" error={fieldErrors.name}>
              <Input
                id="name"
                name="name"
                required
                maxLength={200}
                defaultValue={investment?.name}
                placeholder={
                  fixedIncome ? 'Ex.: CDB Banco X' : 'Ex.: Fundo Y, PETR4'
                }
              />
            </Field>
            <Field
              label="Instituição (opcional)"
              htmlFor="institution"
              error={fieldErrors.institution}
            >
              <Input
                id="institution"
                name="institution"
                maxLength={120}
                defaultValue={investment?.institution}
                placeholder="Ex.: Nubank, XP, Rico"
              />
            </Field>
            {listed && (
              <Field
                label={quoted ? 'Código' : 'Código (opcional)'}
                htmlFor="code"
                error={fieldErrors.code}
              >
                <Input
                  id="code"
                  name="code"
                  maxLength={40}
                  defaultValue={investment?.code}
                  placeholder={crypto ? 'Ex.: BTC' : 'Ex.: PETR4'}
                />
              </Field>
            )}
            {crypto && (
              <Field
                label="Quantidade (opcional)"
                htmlFor="quantity"
                error={fieldErrors.quantity}
                hint="Com ela, o Nummia atualiza o valor pela cotação."
              >
                <Input
                  id="quantity"
                  inputMode="decimal"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder="Ex.: 0,0015"
                />
              </Field>
            )}
            <Field
              label={quoted ? 'Saldo atual (R$, opcional)' : 'Saldo atual (R$)'}
              htmlFor="balance"
              error={fieldErrors.balance}
              hint={
                quoted ? 'Só é usado se a cotação não responder.' : undefined
              }
            >
              <Input
                key={quoted ? 'quoted' : 'typed'}
                id="balance"
                name="balance"
                inputMode="decimal"
                required={!quoted}
                placeholder={quoted ? 'Calculado pela cotação' : undefined}
                defaultValue={quoted ? '' : amountToInput(investment?.balance)}
              />
            </Field>
            <Field
              label="Valor aplicado (R$, opcional)"
              htmlFor="investedAmount"
              error={fieldErrors.investedAmount}
            >
              <Input
                id="investedAmount"
                name="investedAmount"
                inputMode="decimal"
                defaultValue={amountToInput(investment?.investedAmount)}
              />
            </Field>
            {fixedIncome && (
              <>
                <Field
                  label="Rentabilidade"
                  htmlFor="rateType"
                  error={fieldErrors.rateType}
                >
                  <NativeSelect
                    id="rateType"
                    name="rateType"
                    defaultValue={investment?.rateType ?? 'CDI'}
                  >
                    {RATE_TYPES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field
                  label="Taxa (opcional)"
                  htmlFor="annualRate"
                  error={fieldErrors.annualRate}
                >
                  <Input
                    id="annualRate"
                    name="annualRate"
                    inputMode="decimal"
                    defaultValue={amountToInput(investment?.annualRate)}
                    placeholder="Ex.: 110"
                  />
                </Field>
                <Field
                  label="Vencimento (opcional)"
                  htmlFor="dueDate"
                  error={fieldErrors.dueDate}
                >
                  <Input
                    id="dueDate"
                    name="dueDate"
                    type="date"
                    defaultValue={investment?.dueDate}
                  />
                </Field>
              </>
            )}
          </div>
          <FormError message={error} />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit">{investment ? 'Salvar' : 'Lançar'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ---------- Importar da B3 ----------

function B3ImportDialog({
  open,
  onOpenChange,
  onImported,
  b3Count,
  hasMovements,
  onCleared,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onImported: (result: { imported: number; movements?: number }) => void
  /** Quantos investimentos vieram da última planilha da B3. */
  b3Count: number
  /** A Movimentação (proventos) já foi importada. */
  hasMovements: boolean
  onCleared: () => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)

  useEffect(() => {
    if (!open) return
    setFile(null)
    setError(null)
    setConfirmClear(false)
  }, [open])

  async function clear() {
    setBusy(true)
    setError(null)
    try {
      await investmentApi.clearB3()
      onOpenChange(false)
      onCleared()
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file) return setError('Escolha a planilha baixada da B3.')
    setBusy(true)
    setError(null)
    try {
      const result = await investmentApi.importB3(file)
      onOpenChange(false)
      onImported(result)
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Importar investimentos da B3</DialogTitle>
          <DialogDescription>
            A B3 junta numa planilha os investimentos de todas as corretoras e
            bancos do seu CPF: XP, Rico, Clear, Nu, Inter, BTG e outros. É
            grátis.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
            <li>
              Entre na{' '}
              <a
                href="https://www.investidor.b3.com.br"
                target="_blank"
                rel="noreferrer"
                className="text-primary underline"
              >
                Área do Investidor da B3
              </a>{' '}
              com o login do gov.br ou da B3.
            </li>
            <li>
              Em <strong>Extratos</strong>, baixe em Excel (.xlsx) a{' '}
              <strong>Posição</strong>, que mostra quanto você tem hoje.
            </li>
            <li>
              Baixe também a <strong>Movimentação</strong>, desde a sua primeira
              compra, para ver proventos e preço médio.
            </li>
            <li>Envie aqui um arquivo de cada vez, em qualquer ordem.</li>
          </ol>
          <Field label="Planilha da B3 (.xlsx)" htmlFor="b3file">
            <Input
              id="b3file"
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </Field>
          <p className="text-xs text-muted-foreground">
            Ações, FIIs, ETFs, BDRs, fundos, Tesouro Direto e renda fixa
            registrada na B3 (CDB, LCI, LCA). Cada Posição substitui a anterior,
            e a Movimentação não entra no saldo. Previdência e caixinhas de
            banco não aparecem na B3: lance à mão ou importe o extrato da conta.
          </p>
          {(b3Count > 0 || hasMovements) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed p-3 text-sm">
              <span className="text-muted-foreground">
                {confirmClear
                  ? 'Remover os investimentos e proventos da B3? O que você lançou à mão fica.'
                  : [
                      b3Count > 0 &&
                        `${b3Count} ${b3Count === 1 ? 'investimento' : 'investimentos'}`,
                      hasMovements && 'proventos',
                    ]
                      .filter(Boolean)
                      .join(' e ') + ' da B3 importados.'}
              </span>
              <Button
                type="button"
                size="sm"
                variant={confirmClear ? 'destructive' : 'outline'}
                disabled={busy}
                onClick={() =>
                  confirmClear ? void clear() : setConfirmClear(true)
                }
              >
                <Trash2 />
                {confirmClear ? 'Sim, remover' : 'Remover dados da B3'}
              </Button>
            </div>
          )}
          <FormError message={error} />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? <RefreshCw className="animate-spin" /> : <FileUp />}
              Importar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ---------- Página ----------

/** Investimento criado pela importação de extrato ("RDB Nubank", "Caixinha Nu"). */
const isFromStatement = (i: Investment) =>
  i.source === 'MANUAL' &&
  i.note === 'Criado pela importação de extrato' &&
  /^(RDB|CDB|LCI|LCA|Caixinha) /.test(i.name)

function sameBank(manual: Investment, connected: Investment) {
  const a = manual.institution?.toLowerCase()
  const b = connected.institution?.toLowerCase()
  return (
    connected.type === 'FIXED_INCOME' &&
    !!a &&
    !!b &&
    (a.includes(b) || b.includes(a))
  )
}

function InvestmentsPage() {
  const { data, error, isLoading, reload } = useAsync(
    loadPage,
    [],
    'investimentos',
  )
  const [filter, setFilter] = useState<InvestmentKind | 'ALL'>('ALL')
  const [form, setForm] = useState<{ open: boolean; investment?: Investment }>({
    open: false,
  })
  const [meuPluggy, setMeuPluggy] = useState<{
    open: boolean
    connection?: OpenFinanceConnection
  }>({ open: false })
  const [busy, setBusy] = useState<string | null>(null)
  const { importar, aba } = Route.useSearch()
  const navigate = Route.useNavigate()
  const [b3Open, setB3Open] = useState(false)
  // Tira o parâmetro do endereço: outro toque no lembrete abre a janela de novo.
  useEffect(() => {
    if (!importar) return
    setB3Open(true)
    void navigate({ search: {}, replace: true })
  }, [importar])
  const [report, setReport] = useState({ open: false, resume: false })
  // Continua o download interrompido por uma versão nova do site.
  useEffect(() => {
    if (data?.investments.length && takePendingPdf(PORTFOLIO_PDF))
      setReport({ open: true, resume: true })
  }, [data])
  const [message, setMessage] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const kinds = useMemo(() => allocation(data?.investments ?? []), [data])
  const visible = useMemo(
    () =>
      (data?.investments ?? []).filter(
        (i) => filter === 'ALL' || investmentKind(i) === filter,
      ),
    [data, filter],
  )

  async function run(key: string, action: () => Promise<unknown>) {
    setMessage(null)
    setNotice(null)
    setBusy(key)
    try {
      await action()
      await reload()
    } catch (err) {
      if (!isPlanLimitError(err)) setMessage(apiErrorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  function connected(saved: OpenFinanceConnection) {
    setNotice(
      saved.status === 'UPDATING'
        ? `Conexão com ${saved.institution} feita. A instituição ainda está enviando os dados: use "Atualizar agora" em alguns minutos.`
        : `Conexão com ${saved.institution} feita: ${saved.investments} ${saved.investments === 1 ? 'investimento trazido' : 'investimentos trazidos'}.`,
    )
  }

  function connect(connection?: OpenFinanceConnection) {
    if (availability?.personal) {
      setMeuPluggy({ open: true, connection })
      return
    }
    void run(connection?.id ?? 'new', async () => {
      const token = await openFinanceApi.connectToken(connection?.id)
      const itemId = await openPluggyConnect(token)
      if (!itemId) return
      const saved = connection
        ? await openFinanceApi.sync(connection.id)
        : await openFinanceApi.register(itemId)
      connected(saved)
    })
  }

  const availability = data?.availability
  const canConnect = availability?.enabled && availability.canConnect
  // A Posição da B3 e o RDB criado pelo extrato repetem o que a conexão já traz.
  const synced =
    (availability?.personal &&
      data?.investments.filter((i) => i.source === 'OPEN_FINANCE')) ||
    []
  const hasB3 = !!data?.investments.some((i) => i.source === 'B3')
  const fromStatement = (data?.investments ?? []).filter(
    (i) => isFromStatement(i) && synced.some((c) => sameBank(i, c)),
  )
  const duplicated = synced.length > 0 && (hasB3 || fromStatement.length > 0)

  return (
    <>
      <PageHeader
        title="Investimentos"
        description={
          aba === 'noticias'
            ? 'As manchetes sobre FIIs, Tesouro Direto, renda fixa e ações, do InfoMoney e da Agência Brasil.'
            : availability?.enabled
              ? 'Sua carteira em um só lugar: importe da B3, conecte pelo Open Finance ou lance à mão.'
              : 'Sua carteira em um só lugar: importe da B3 ou lance à mão.'
        }
        actions={
          aba ? undefined : (
            <>
              <Button variant="outline" onClick={() => setForm({ open: true })}>
                <Plus /> Lançar investimento
              </Button>
              <Button variant="outline" onClick={() => setB3Open(true)}>
                <FileUp /> Importar da B3
              </Button>
              {!!data?.investments.length && (
                <Button
                  variant="outline"
                  onClick={() => setReport({ open: true, resume: false })}
                >
                  <Printer /> Imprimir relatório
                </Button>
              )}
              {availability?.enabled && (
                <Button onClick={() => connect()} disabled={busy !== null}>
                  {busy === 'new' ? (
                    <RefreshCw className="animate-spin" />
                  ) : (
                    <Building2 />
                  )}
                  {availability.personal
                    ? 'Conectar MeuPluggy'
                    : 'Conectar banco ou corretora'}
                </Button>
              )}
            </>
          )
        }
      />
      <Tabs
        value={aba ?? 'carteira'}
        onValueChange={(v) =>
          void navigate({
            search: v === 'noticias' ? { aba: v } : {},
            replace: true,
          })
        }
      >
        <TabsList className="max-w-full">
          <TabsTrigger value="carteira">
            <Wallet className="size-4 max-sm:hidden" /> Minha carteira
          </TabsTrigger>
          <TabsTrigger value="noticias">
            <Newspaper className="size-4 max-sm:hidden" /> Notícias
          </TabsTrigger>
        </TabsList>
      </Tabs>
      {!aba && <FormError message={message} />}
      {!aba && notice && (
        <p
          role="status"
          className="rounded-lg border border-income/30 bg-income/10 p-3 text-sm"
        >
          {notice}
        </p>
      )}
      {aba === 'noticias' ? (
        <NewsTab />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : isLoading && !data ? (
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-28 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-64 rounded-xl" />
        </div>
      ) : data ? (
        <>
          {duplicated && (
            <div
              role="alert"
              className="flex flex-col items-start gap-3 rounded-lg border border-expense/30 bg-expense/10 p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="space-y-1">
                <p>
                  O MeuPluggy já traz parte do que está na sua carteira, e isso
                  conta em dobro. Conecte todas as suas corretoras antes de
                  remover.
                </p>
                {hasB3 && (
                  <p>
                    Sai a Posição da B3. Os proventos e o preço médio ficam.
                  </p>
                )}
                {fromStatement.length > 0 && (
                  <p>
                    Sai o que o extrato criou:{' '}
                    {fromStatement.map((i) => i.name).join(', ')}.
                  </p>
                )}
              </div>
              <Button
                size="sm"
                variant="outline"
                className="shrink-0"
                disabled={busy !== null}
                onClick={() =>
                  void run('duplicates', async () => {
                    if (hasB3) await investmentApi.clearB3Positions()
                    for (const i of fromStatement)
                      await investmentApi.remove(i.id)
                  })
                }
              >
                <Trash2 /> Ficar só com o MeuPluggy
              </Button>
            </div>
          )}
          <SummaryCards summary={data.summary} />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <AllocationCard investments={data.investments} />
            <ConnectionsCard
              availability={data.availability}
              connections={data.connections}
              busy={busy}
              onImport={() => setB3Open(true)}
              onConnect={() => connect()}
              onReconnect={(c) => connect(c)}
              onSync={(c) => void run(c.id, () => openFinanceApi.sync(c.id))}
              onRemove={(c) => {
                if (
                  window.confirm(
                    data.availability.personal
                      ? `Desconectar ${c.institution}? Os investimentos trazidos por essa conexão saem da carteira e o extrato automático dela para (os lançamentos ficam). A autorização continua no MeuPluggy, onde você pode apagá-la.`
                      : `Desconectar ${c.institution}? O acesso pelo Open Finance é revogado e os investimentos trazidos dessa instituição saem da carteira.`,
                  )
                )
                  void run(c.id, () => openFinanceApi.remove(c.id))
              }}
            />
          </div>
          {data.income?.history && (
            <HistoryCard history={data.income.history} />
          )}
          {data.income && (
            <IncomeCard income={data.income} onImport={() => setB3Open(true)} />
          )}
          {data.investments.length === 0 ? (
            <EmptyState
              title="Nenhum investimento ainda"
              description={
                canConnect
                  ? 'Conecte seu banco ou corretora pelo Open Finance, ou lance um investimento à mão.'
                  : 'Importe a planilha da B3 para trazer XP, Rico, Nu e outras corretoras de uma vez, ou lance seus investimentos à mão.'
              }
              action={
                <Button onClick={() => setForm({ open: true })}>
                  <Plus /> Lançar investimento
                </Button>
              }
            />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Seus investimentos</CardTitle>
                <CardDescription>
                  {data.availability.enabled && (
                    <>
                      Os marcados com <Link2 className="inline size-3.5" /> vêm
                      do Open Finance e se atualizam sozinhos.{' '}
                    </>
                  )}
                  Os marcados com B3 se atualizam quando você importa a planilha
                  de novo.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {kinds.length > 1 && (
                  <Tabs
                    value={filter}
                    onValueChange={(v) =>
                      setFilter(v as InvestmentKind | 'ALL')
                    }
                  >
                    <TabsList className="h-auto max-w-full flex-wrap justify-start">
                      <TabsTrigger value="ALL">Todos</TabsTrigger>
                      {kinds.map((k) => (
                        <TabsTrigger key={k.kind} value={k.kind}>
                          {k.kind === 'FII' ? 'FIIs' : k.label}
                        </TabsTrigger>
                      ))}
                    </TabsList>
                  </Tabs>
                )}
                <ul className="divide-y">
                  {visible.map((i) => (
                    <InvestmentRow
                      key={i.id}
                      investment={i}
                      onEdit={() => setForm({ open: true, investment: i })}
                      onRemove={() => {
                        if (window.confirm(`Excluir "${i.name}"?`))
                          void run(i.id, () => investmentApi.remove(i.id))
                      }}
                    />
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </>
      ) : null}
      <B3ImportDialog
        open={b3Open}
        onOpenChange={setB3Open}
        onImported={({ imported, movements }) => {
          setMessage(null)
          setNotice(
            movements
              ? `Movimentação da B3 importada: ${movements} linhas. Veja os proventos e o preço médio abaixo.`
              : `${imported} ${imported === 1 ? 'investimento importado' : 'investimentos importados'} da B3.`,
          )
          void reload()
        }}
        b3Count={data?.investments.filter((i) => i.source === 'B3').length ?? 0}
        hasMovements={!!data?.income?.to}
        onCleared={() => {
          setMessage(null)
          setNotice('Dados da B3 removidos.')
          void reload()
        }}
      />
      <MeuPluggyDialog
        open={meuPluggy.open}
        connection={meuPluggy.connection}
        onOpenChange={(open) => setMeuPluggy((m) => ({ ...m, open }))}
        onConnected={(saved) => {
          setMessage(null)
          connected(saved)
          void reload()
        }}
      />
      {data && (
        <PortfolioReportDialog
          open={report.open}
          resume={report.resume}
          onOpenChange={(open) => setReport({ open, resume: false })}
          data={data}
        />
      )}
      <InvestmentFormDialog
        open={form.open}
        investment={form.investment}
        onOpenChange={(open) => setForm((f) => ({ ...f, open }))}
        onSaved={reload}
      />
    </>
  )
}
