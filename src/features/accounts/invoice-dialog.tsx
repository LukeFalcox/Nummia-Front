import { useEffect, useState } from 'react'
import { accountApi } from '#/api/api'
import type { Account, Invoice, Transaction, YearMonth } from '#/api/types'
import { ErrorState } from '#/components/layout/states'
import { FitValue, Money } from '#/components/money'
import { Badge } from '#/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Skeleton } from '#/components/ui/skeleton'
import { SHARED, personLabel, usePeople } from '#/features/household/people'
import { useAsync } from '#/hooks/use-async'
import { cn, formatCurrency, formatDate, formatMonth } from '#/lib/utils'

const statusLabel: Record<Invoice['status'], string> = {
  OPEN: 'Aberta',
  CLOSED: 'Fechada',
  FUTURE: 'Futura',
}

/** Quanto da fatura é de cada pessoa (ou da casa), do maior para o menor. */
function totalsByOwner(transactions: Array<Transaction>) {
  const totals = new Map<string, number>()
  for (const t of transactions) {
    if (t.type === 'TRANSFER') continue
    const key = t.personId ?? SHARED
    totals.set(
      key,
      (totals.get(key) ?? 0) + (t.type === 'EXPENSE' ? t.amount : -t.amount),
    )
  }
  return [...totals]
    .map(([key, total]) => ({ key, total }))
    .sort((a, b) => b.total - a.total)
}

/**
 * Faturas do cartão: a aberta e as próximas (com as parcelas futuras) numa linha do tempo,
 * e o detalhe da fatura escolhida com as compras do período.
 */
export function InvoiceDialog({
  account,
  open,
  onOpenChange,
}: {
  account: Account
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [month, setMonth] = useState<YearMonth | undefined>()
  const people = usePeople()
  /** Um cartão pode ter compras de mais de uma pessoa: mostra só as de uma delas. */
  const [person, setPerson] = useState<string>()
  useEffect(() => {
    if (open) setMonth(undefined)
  }, [open])

  const upcoming = useAsync(
    () =>
      open
        ? accountApi.invoices(account.id, 12, 1)
        : Promise.resolve(undefined),
    [open, account.id],
  )
  const detail = useAsync(
    () =>
      open ? accountApi.invoice(account.id, month) : Promise.resolve(undefined),
    [open, account.id, month],
  )

  // A última fechada só entra na linha do tempo se teve compras.
  const list = (upcoming.data ?? []).filter(
    (i) => i.status !== 'CLOSED' || i.total > 0,
  )
  const future = list
    .filter((i) => i.status === 'FUTURE')
    .reduce((s, i) => s + i.total, 0)
  const freeLimit = account.card?.availableLimit
  const max = Math.max(1, ...list.map((i) => i.total))
  const invoice = detail.data
  const owners =
    people.length > 0 && invoice?.transactions
      ? totalsByOwner(invoice.transactions)
      : []
  const purchases = invoice?.transactions?.filter(
    (t) =>
      !person ||
      !owners.some((o) => o.key === person) ||
      (t.type !== 'TRANSFER' && (t.personId ?? SHARED) === person),
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] grid-cols-1 overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Faturas de {account.name}</DialogTitle>
          <DialogDescription>
            {account.closingDay
              ? `Fecha todo dia ${account.closingDay}${account.dueDay ? ` e vence todo dia ${account.dueDay}` : ''}. Compras a partir do fechamento entram na fatura seguinte.`
              : 'Informe o dia do fechamento e do vencimento em “Editar” para separar as faturas como o banco. Até lá, cada fatura é um mês do calendário.'}
          </DialogDescription>
        </DialogHeader>

        {upcoming.error ? (
          <ErrorState error={upcoming.error} onRetry={upcoming.reload} />
        ) : !upcoming.data ? (
          <Skeleton className="h-28 rounded-lg" />
        ) : (
          <div className="space-y-2">
            <div
              className="flex gap-1.5 overflow-x-auto pb-1"
              role="tablist"
              aria-label="Faturas"
            >
              {list.map((i) => {
                const selected =
                  month === i.month || (!month && i.status === 'OPEN')
                return (
                  <button
                    key={i.month}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setMonth(i.month)}
                    className={cn(
                      'flex w-16 shrink-0 flex-col items-center gap-1 rounded-md border px-1 py-2 text-xs',
                      selected
                        ? 'border-primary bg-primary/5'
                        : 'border-transparent hover:bg-muted',
                    )}
                  >
                    <span className="flex h-12 w-3 items-end rounded-sm bg-muted">
                      <span
                        className="w-full rounded-sm bg-expense"
                        style={{ height: `${(i.total / max) * 100}%` }}
                      />
                    </span>
                    <span className="capitalize">
                      {formatMonth(i.month, 'short')}
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      {i.total >= 1_000_000
                        ? i.total.toLocaleString('pt-BR', {
                            notation: 'compact',
                            maximumFractionDigits: 1,
                          })
                        : Math.round(i.total).toLocaleString('pt-BR')}
                    </span>
                  </button>
                )
              })}
            </div>
            {future > 0 && (
              <p className="text-xs text-muted-foreground">
                Parcelas e compras já lançadas nas próximas faturas:{' '}
                <strong className="text-foreground">
                  {formatCurrency(future)}
                </strong>
                {freeLimit !== undefined
                  ? `. Limite livre considerando tudo: ${formatCurrency(freeLimit)}.`
                  : '.'}
              </p>
            )}
          </div>
        )}

        {detail.error ? (
          <ErrorState error={detail.error} onRetry={detail.reload} />
        ) : !invoice ? (
          <Skeleton className="h-40 rounded-lg" />
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2 rounded-lg bg-muted/50 p-3">
              <div>
                <p className="flex items-center gap-2 text-sm font-medium first-letter:uppercase">
                  Fatura de {formatMonth(invoice.month)}
                  <Badge variant="outline">{statusLabel[invoice.status]}</Badge>
                </p>
                <p className="text-xs text-muted-foreground">
                  Compras de {formatDate(invoice.periodStart)} a{' '}
                  {formatDate(invoice.periodEnd)}
                  {invoice.dueDate
                    ? ` · vence em ${formatDate(invoice.dueDate)}`
                    : ''}
                </p>
              </div>
              <FitValue className="flex-1 basis-40 sm:text-right">
                {formatCurrency(invoice.total)}
              </FitValue>
            </div>
            {owners.length > 1 && (
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label="Quanto é de cada um"
              >
                {owners.map((o) => (
                  <button
                    key={o.key}
                    type="button"
                    aria-pressed={person === o.key}
                    onClick={() =>
                      setPerson(person === o.key ? undefined : o.key)
                    }
                    className={cn(
                      'rounded-md border px-3 py-1.5 text-left text-sm',
                      person === o.key
                        ? 'border-primary bg-primary/5'
                        : 'hover:bg-muted',
                    )}
                  >
                    <span className="block text-xs text-muted-foreground">
                      {personLabel(
                        people,
                        o.key === SHARED ? undefined : o.key,
                      )}
                    </span>
                    <span className="font-medium tabular-nums">
                      {formatCurrency(o.total)}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {purchases?.length ? (
              <ul className="divide-y">
                {purchases.map((t) => {
                  const payment =
                    t.type === 'TRANSFER' &&
                    t.destinationAccount?.id === account.id
                  return (
                    <li
                      key={t.id}
                      className="flex items-center justify-between gap-3 py-2 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate">
                          {payment
                            ? `Pagamento: ${t.description}`
                            : t.description}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatDate(t.date)}
                          {t.category ? ` · ${t.category.name}` : ''}
                          {!payment && people.length > 0
                            ? ` · ${personLabel(people, t.personId)}`
                            : ''}
                        </p>
                      </div>
                      <Money
                        value={t.amount}
                        type={payment ? 'INCOME' : t.type}
                        className="shrink-0 text-sm"
                      />
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Nenhuma compra nesta fatura.
              </p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
