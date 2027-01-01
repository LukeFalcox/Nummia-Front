import { useEffect, useMemo, useState } from 'react'
import type { Dispatch, FormEvent, SetStateAction } from 'react'
import {
  CalendarDays,
  CheckCircle2,
  List,
  MoreHorizontal,
  Pencil,
  Repeat,
  Trash2,
  Undo2,
} from 'lucide-react'
import {
  accountApi,
  apiErrorMessage,
  apiFieldErrors,
  billApi,
  categoryApi,
} from '#/api/api'
import type {
  Account,
  Bill,
  BillMatch,
  BillRequest,
  Category,
  PersonParam,
} from '#/api/types'
import { Field, FormError } from '#/components/form'
import { StatPanel } from '#/components/stat-panel'
import { EmptyState, ErrorState } from '#/components/layout/states'
import { Money } from '#/components/money'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Card } from '#/components/ui/card'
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
import { Label } from '#/components/ui/label'
import { NativeSelect } from '#/components/ui/native-select'
import { Skeleton } from '#/components/ui/skeleton'
import { Switch } from '#/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '#/components/ui/tabs'
import { personLabel, usePersonFilter } from '#/features/household/people'
import { PersonField, personFrom } from '#/features/household/person-field'
import { PersonFilter } from '#/features/household/person-filter'
import { useAsync } from '#/hooks/use-async'
import {
  amountToInput,
  cn,
  formatCurrency,
  formatDate,
  formatTinyAmount,
  parseAmount,
  parseISODate,
  todayISO,
  toYearMonth,
} from '#/lib/utils'

type BillType = Bill['type']

const statusInfo: Record<Bill['status'], { label: string; className: string }> =
  {
    PENDING: { label: 'Pendente', className: '' },
    OVERDUE: {
      label: 'Vencida',
      className: 'border-destructive/40 text-destructive',
    },
    PAID: { label: 'Paga', className: 'border-income/40 text-income' },
  }

function statusLabel(b: Bill) {
  if (b.status === 'PAID') return b.type === 'INCOME' ? 'Recebida' : 'Paga'
  return statusInfo[b.status].label
}

export interface BillDialogState {
  open: boolean
  bill?: Bill
}

export const billsKey = (month: string, person?: PersonParam) =>
  `contas-a-pagar|${month}|${person ?? ''}`

/** Subaba Contas a pagar. O mês e o botão de novo vencimento ficam no topo da tela. */
export function BillsTab({
  month,
  editing,
  setEditing,
}: {
  month: string
  editing: BillDialogState
  setEditing: Dispatch<SetStateAction<BillDialogState>>
}) {
  const [view, setView] = useState<'list' | 'calendar'>('list')
  const [paying, setPaying] = useState<Bill | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const { people, person } = usePersonFilter()
  const { data, error, isLoading, reload } = useAsync(
    () => billApi.list(month, person),
    [month, person],
    billsKey(month, person),
  )

  async function unpay(b: Bill) {
    setMessage(null)
    try {
      await billApi.unpay(b.id)
      void reload()
    } catch (err) {
      setMessage(apiErrorMessage(err))
    }
  }

  async function remove(b: Bill) {
    if (!window.confirm(`Excluir "${b.description}"?`)) return
    setMessage(null)
    try {
      await billApi.remove(b.id)
      void reload()
    } catch (err) {
      setMessage(apiErrorMessage(err))
    }
  }

  const summary = data?.summary
  const actions = {
    onPay: setPaying,
    onEdit: (bill: Bill) => setEditing({ open: true, bill }),
    onUnpay: (b: Bill) => void unpay(b),
    onRemove: (b: Bill) => void remove(b),
  }

  return (
    <>
      <PersonFilter />
      {message && <FormError message={message} />}
      <StatPanel
        stats={[
          {
            label: 'A pagar',
            value: summary && formatCurrency(summary.toPay),
            hint: summary && `${formatCurrency(summary.paid)} já pago`,
            className: 'text-expense',
          },
          {
            label: 'A receber',
            value: summary && formatCurrency(summary.toReceive),
            hint: summary && `${formatCurrency(summary.received)} já recebido`,
            className: 'text-income',
          },
          {
            label: 'Vencidas',
            value: summary && formatCurrency(summary.overdue),
            hint:
              summary &&
              (summary.overdueCount === 0
                ? 'Nada atrasado'
                : `${summary.overdueCount} ${summary.overdueCount === 1 ? 'conta' : 'contas'} em atraso`),
            className: summary?.overdueCount ? 'text-destructive' : undefined,
          },
        ]}
      />
      <Tabs
        value={view}
        onValueChange={(v) => setView(v as 'list' | 'calendar')}
      >
        <TabsList>
          <TabsTrigger value="list">
            <List className="size-4" /> Lista
          </TabsTrigger>
          <TabsTrigger value="calendar">
            <CalendarDays className="size-4" /> Calendário
          </TabsTrigger>
        </TabsList>
      </Tabs>
      {error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : isLoading && !data ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : view === 'calendar' ? (
        <BillsCalendar
          month={month}
          bills={data?.bills ?? []}
          onSelect={(b) =>
            b.status === 'PAID' ? actions.onEdit(b) : setPaying(b)
          }
        />
      ) : data?.bills.length === 0 ? (
        <EmptyState
          title="Nada a pagar ou receber neste mês"
          description="Cadastre boletos, aluguel, mensalidades ou valores a receber. O Nummia avisa perto do vencimento."
          action={
            <Button onClick={() => setEditing({ open: true })}>
              Cadastrar vencimento
            </Button>
          }
        />
      ) : (
        <Card className="gap-0 py-2">
          <ul className="divide-y">
            {data?.bills.map((b) => (
              <BillRow
                key={b.id}
                bill={b}
                owner={personLabel(people, b.personId)}
                {...actions}
              />
            ))}
          </ul>
        </Card>
      )}
      <BillFormDialog
        open={editing.open}
        bill={editing.bill}
        defaultDate={
          month === toYearMonth(new Date()) ? todayISO() : `${month}-10`
        }
        onOpenChange={(open) => setEditing((d) => ({ ...d, open }))}
        onSaved={reload}
      />
      <PayBillDialog
        bill={paying}
        onOpenChange={(open) => !open && setPaying(null)}
        onPaid={reload}
      />
    </>
  )
}

function BillRow({
  bill: b,
  owner,
  onPay,
  onEdit,
  onUnpay,
  onRemove,
}: {
  bill: Bill
  /** De quem é, na conta família. */
  owner?: string
  onPay: (b: Bill) => void
  onEdit: (b: Bill) => void
  onUnpay: (b: Bill) => void
  onRemove: (b: Bill) => void
}) {
  const paid = b.status === 'PAID'
  return (
    <li className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap sm:px-6">
      <div className="w-14 shrink-0 text-center">
        <p className="text-lg leading-none font-semibold tabular-nums">
          {b.dueDate.slice(8, 10)}
        </p>
        <p className="text-xs text-muted-foreground">
          {formatDate(b.dueDate, { month: 'short' }).replace('.', '')}
        </p>
      </div>
      <div className="min-w-0 flex-1 max-sm:basis-[calc(100%-8rem)]">
        <p
          className={cn(
            'flex items-center gap-1.5 text-sm font-medium',
            paid && 'text-muted-foreground line-through',
          )}
        >
          <span className="truncate">{b.description}</span>
          {b.monthly && (
            <Repeat
              className="size-3.5 shrink-0 text-muted-foreground"
              aria-label="Todo mês"
            />
          )}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {[
            owner,
            b.type === 'INCOME' ? 'A receber' : 'A pagar',
            b.category?.name,
            paid && b.paidAt
              ? `${b.type === 'INCOME' ? 'recebida' : 'paga'} em ${formatDate(b.paidAt)}${b.account ? ` (${b.account.name})` : ''}`
              : b.account?.name,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <Badge
        variant="outline"
        className={cn(statusInfo[b.status].className, 'max-sm:order-1')}
      >
        {statusLabel(b)}
      </Badge>
      <Money
        value={b.amount}
        type={b.type}
        className="text-right text-sm max-sm:order-1 max-sm:flex-1 sm:min-w-28"
      />
      {!paid ? (
        <Button
          size="sm"
          variant="outline"
          className="max-sm:order-1 max-sm:ml-auto sm:w-28"
          onClick={() => onPay(b)}
        >
          <CheckCircle2 /> {b.type === 'INCOME' ? 'Receber' : 'Pagar'}
        </Button>
      ) : (
        <span className="hidden w-28 sm:block" />
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Ações de ${b.description}`}
            className="text-muted-foreground"
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {paid ? (
            <DropdownMenuItem onSelect={() => onUnpay(b)}>
              <Undo2 /> Desfazer pagamento
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => onEdit(b)}>
              <Pencil /> Editar
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => onRemove(b)}>
            <Trash2 /> Excluir
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

/** Calendário do mês com as contas em cada dia de vencimento. */
function BillsCalendar({
  month,
  bills,
  onSelect,
}: {
  month: string
  bills: Array<Bill>
  onSelect: (b: Bill) => void
}) {
  const first = parseISODate(`${month}-01`)
  const daysInMonth = new Date(
    first.getFullYear(),
    first.getMonth() + 1,
    0,
  ).getDate()
  const byDay = useMemo(() => {
    const map = new Map<number, Array<Bill>>()
    for (const b of bills) {
      if (!b.dueDate.startsWith(month)) continue
      const day = Number(b.dueDate.slice(8, 10))
      map.set(day, [...(map.get(day) ?? []), b])
    }
    return map
  }, [bills, month])
  const today = todayISO()
  const overdueBefore = bills.filter((b) => !b.dueDate.startsWith(month))
  const cells = [
    ...Array.from({ length: first.getDay() }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]

  return (
    <Card className="gap-3 p-3 sm:p-4">
      {overdueBefore.length > 0 && (
        <p className="text-sm text-destructive">
          {overdueBefore.length === 1
            ? '1 conta vencida em meses anteriores'
            : `${overdueBefore.length} contas vencidas em meses anteriores`}{' '}
          ({formatCurrency(overdueBefore.reduce((s, b) => s + b.amount, 0))}).
          Veja na lista.
        </p>
      )}
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
        {WEEKDAYS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div
        className="grid grid-cols-7 gap-1"
        role="grid"
        aria-label="Vencimentos do mês"
      >
        {cells.map((day, i) => {
          if (day === null) return <span key={`e${i}`} />
          const iso = `${month}-${String(day).padStart(2, '0')}`
          const list = byDay.get(day) ?? []
          return (
            <div
              key={iso}
              role="gridcell"
              aria-label={`Dia ${day}`}
              className={cn(
                'min-h-20 rounded-md border p-1 text-left max-sm:p-0.5',
                iso === today && 'border-primary',
              )}
            >
              <p className="text-xs text-muted-foreground">{day}</p>
              <div className="mt-0.5 space-y-0.5">
                {list.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onSelect(b)}
                    title={`${b.description}: ${formatCurrency(b.amount)} (${statusLabel(b)})`}
                    className={cn(
                      'block w-full truncate rounded px-1 py-0.5 text-left text-[11px] leading-tight max-sm:px-0.5 max-sm:text-clip max-sm:text-[10px]',
                      b.status === 'PAID'
                        ? 'bg-muted text-muted-foreground line-through'
                        : b.status === 'OVERDUE'
                          ? 'bg-destructive/10 text-destructive'
                          : b.type === 'INCOME'
                            ? 'bg-income/10 text-income'
                            : 'bg-expense/10 text-expense',
                    )}
                  >
                    <span className="hidden sm:inline">{b.description} · </span>
                    <span className="sm:hidden">
                      {formatTinyAmount(b.amount)}
                    </span>
                    <span className="hidden sm:inline">
                      {Math.round(b.amount).toLocaleString('pt-BR')}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </Card>
  )
}

function BillFormDialog({
  open,
  bill,
  defaultDate,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  bill?: Bill
  defaultDate: string
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const [type, setType] = useState<BillType>(bill?.type ?? 'EXPENSE')
  const [monthly, setMonthly] = useState(bill?.monthly ?? false)
  const [accounts, setAccounts] = useState<Array<Account>>([])
  const [categories, setCategories] = useState<Array<Category> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open) return
    setType(bill?.type ?? 'EXPENSE')
    setMonthly(bill?.monthly ?? false)
    setError(null)
    setFieldErrors({})
    accountApi.list().then(setAccounts, () => setAccounts([]))
  }, [open, bill])

  useEffect(() => {
    if (!open) return
    setCategories(null)
    let current = true
    categoryApi.list(type).then(
      (list) => current && setCategories(list),
      (e: unknown) => current && setError(apiErrorMessage(e)),
    )
    return () => {
      current = false
    }
  }, [open, type])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const amount = parseAmount(form.get('amount'))
    if (!(amount > 0)) {
      setFieldErrors({ amount: 'Informe um valor maior que zero.' })
      return
    }
    const body: BillRequest = {
      type,
      description: String(form.get('description')).trim(),
      amount,
      dueDate: String(form.get('dueDate')),
      categoryId: String(form.get('categoryId')),
      accountId: String(form.get('accountId') ?? '') || undefined,
      notes: String(form.get('notes') ?? '').trim() || undefined,
      monthly,
      person: personFrom(form),
    }
    setSubmitting(true)
    setError(null)
    setFieldErrors({})
    try {
      if (bill) await billApi.update(bill.id, body)
      else await billApi.create(body)
      onOpenChange(false)
      onSaved()
    } catch (err) {
      const fields = apiFieldErrors(err)
      setFieldErrors(fields)
      if (Object.keys(fields).length === 0) setError(apiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {bill ? 'Editar vencimento' : 'Novo vencimento'}
          </DialogTitle>
          <DialogDescription>
            Boleto, mensalidade ou valor a receber. Quando pagar, vira uma
            movimentação.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
          <Tabs value={type} onValueChange={(v) => setType(v as BillType)}>
            <TabsList className="w-full">
              <TabsTrigger value="EXPENSE">A pagar</TabsTrigger>
              <TabsTrigger value="INCOME">A receber</TabsTrigger>
            </TabsList>
          </Tabs>
          <Field
            label="Descrição"
            htmlFor="bill-description"
            error={fieldErrors.description}
          >
            <Input
              id="bill-description"
              name="description"
              required
              maxLength={120}
              defaultValue={bill?.description}
              placeholder={
                type === 'INCOME' ? 'Ex.: Freela do site' : 'Ex.: Conta de luz'
              }
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Valor (R$)"
              htmlFor="bill-amount"
              error={fieldErrors.amount}
            >
              <Input
                id="bill-amount"
                name="amount"
                inputMode="decimal"
                required
                defaultValue={amountToInput(bill?.amount)}
                placeholder="0,00"
              />
            </Field>
            <Field
              label="Vencimento"
              htmlFor="bill-due"
              error={fieldErrors.dueDate}
            >
              <Input
                id="bill-due"
                name="dueDate"
                type="date"
                required
                defaultValue={bill?.dueDate ?? defaultDate}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Categoria"
              htmlFor="bill-category"
              error={fieldErrors.categoryId}
            >
              <NativeSelect
                id="bill-category"
                name="categoryId"
                required
                key={`cat-${type}-${categories?.length ?? 0}`}
                defaultValue={
                  bill?.type === type ? bill.category?.id : undefined
                }
              >
                {(categories ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Conta (opcional)" htmlFor="bill-account">
              <NativeSelect
                id="bill-account"
                name="accountId"
                key={`acc-${accounts.length}`}
                defaultValue={bill?.account?.id ?? ''}
              >
                <option value="">Escolher ao pagar</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <PersonField id="bill-person" item={bill} />
          <div className="flex items-center gap-3">
            <Switch
              id="bill-monthly"
              checked={monthly}
              onCheckedChange={setMonthly}
            />
            <Label
              htmlFor="bill-monthly"
              className="flex flex-col items-start gap-0.5 font-normal"
            >
              Repete todo mês
              <span className="text-xs text-muted-foreground">
                Ao pagar, a do próximo mês já fica agendada.
              </span>
            </Label>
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
            <Button type="submit" disabled={submitting || !categories?.length}>
              {submitting ? 'Salvando…' : 'Salvar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function PayBillDialog({
  bill,
  onOpenChange,
  onPaid,
}: {
  bill: Bill | null
  onOpenChange: (open: boolean) => void
  onPaid: () => void
}) {
  const [accounts, setAccounts] = useState<Array<Account> | null>(null)
  const [matches, setMatches] = useState<Array<BillMatch>>([])
  /** Movimentação que já é este pagamento; vazio = lançar uma nova; null = falta responder. */
  const [matchId, setMatchId] = useState<string | null>('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const income = bill?.type === 'INCOME'

  useEffect(() => {
    if (!bill) return
    setError(null)
    setAccounts(null)
    setMatches([])
    setMatchId('')
    let current = true
    Promise.all([
      accountApi.list(),
      // Sem a sugestão ainda dá para pagar.
      billApi.matches(bill.id).catch(() => []),
    ]).then(
      ([acc, found]) => {
        if (!current) return
        setMatches(found)
        // Só o valor igual pode ser coincidência: aí quem responde é a pessoa.
        setMatchId(
          found.length === 0 ? '' : (found.find((m) => m.likely)?.id ?? null),
        )
        setAccounts(acc)
      },
      (e: unknown) => current && setError(apiErrorMessage(e)),
    )
    return () => {
      current = false
    }
  }, [bill])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!bill) return
    const form = new FormData(event.currentTarget)
    const amount = parseAmount(form.get('amount'))
    const match = matches.find((m) => m.id === matchId)
    setSubmitting(true)
    setError(null)
    try {
      await billApi.pay(
        bill.id,
        match
          ? { accountId: match.account.id, transactionId: match.id }
          : {
              accountId: String(form.get('accountId')),
              date: String(form.get('date')),
              amount: amount > 0 ? amount : undefined,
            },
      )
      onOpenChange(false)
      onPaid()
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={!!bill} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {income ? 'Receber' : 'Pagar'} “{bill?.description}”
          </DialogTitle>
          <DialogDescription>
            Vence em{' '}
            {bill ? formatDate(bill.dueDate, { dateStyle: 'short' }) : ''}.{' '}
            {matchId
              ? 'O valor já está nas suas movimentações e não conta de novo.'
              : matchId === '' && 'O valor entra nas suas movimentações.'}
            {bill?.monthly && ' A do próximo mês já fica agendada.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
          {matches.length > 0 && (
            <fieldset className="grid gap-3">
              <legend className="mb-3 text-sm font-medium">
                {income
                  ? 'Este recebimento já está lançado?'
                  : 'Este pagamento já está lançado?'}
              </legend>
              {matches.map((m) => (
                <label key={m.id} className="flex items-start gap-2.5 text-sm">
                  <input
                    type="radio"
                    name="match"
                    className="mt-0.5 size-4 shrink-0 accent-primary"
                    checked={matchId === m.id}
                    onChange={() => setMatchId(m.id)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block wrap-anywhere">{m.description}</span>
                    <span className="block text-xs text-muted-foreground">
                      {formatDate(m.date)} · {m.account.name}
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {formatCurrency(m.amount)}
                  </span>
                </label>
              ))}
              <label className="flex items-start gap-2.5 text-sm">
                <input
                  type="radio"
                  name="match"
                  className="mt-0.5 size-4 shrink-0 accent-primary"
                  checked={matchId === ''}
                  onChange={() => setMatchId('')}
                />
                Não, lançar agora
              </label>
            </fieldset>
          )}
          {matchId === '' && (
            <>
              <Field
                label={income ? 'Receber em' : 'Pagar com'}
                htmlFor="pay-account"
              >
                <NativeSelect
                  id="pay-account"
                  name="accountId"
                  required
                  key={`pay-${accounts?.length ?? 0}`}
                  defaultValue={bill?.account?.id}
                >
                  {(accounts ?? []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Valor pago (R$)" htmlFor="pay-amount">
                  <Input
                    id="pay-amount"
                    name="amount"
                    inputMode="decimal"
                    defaultValue={amountToInput(bill?.amount)}
                  />
                </Field>
                <Field label="Data" htmlFor="pay-date">
                  <Input
                    id="pay-date"
                    name="date"
                    type="date"
                    required
                    defaultValue={todayISO()}
                  />
                </Field>
              </div>
            </>
          )}
          {accounts?.length === 0 && (
            <FormError message="Cadastre uma conta em “Contas e cartões” primeiro." />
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
            <Button
              type="submit"
              disabled={submitting || !accounts?.length || matchId === null}
            >
              {submitting
                ? 'Salvando…'
                : income
                  ? 'Confirmar recebimento'
                  : 'Confirmar pagamento'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
