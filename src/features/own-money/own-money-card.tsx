import { useEffect, useMemo, useState } from 'react'
import { PiggyBank } from 'lucide-react'
import { apiErrorMessage, transactionApi } from '#/api/api'
import type { OwnMoneySuggestion } from '#/api/types'
import { FormError } from '#/components/form'
import { Money } from '#/components/money'
import { Button } from '#/components/ui/button'
import { Card, CardContent } from '#/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { formatCurrency, formatDate } from '#/lib/utils'

const sum = (
  items: Array<OwnMoneySuggestion>,
  type: OwnMoneySuggestion['type'],
) => items.filter((s) => s.type === type).reduce((t, s) => t + s.amount, 0)

function reasonLabel({ reason, type }: OwnMoneySuggestion) {
  if (reason === 'CARD_CREDIT') return 'Crédito do cartão, vem na fatura'
  if (reason === 'OWN_TRANSFER') return 'Transferência para você'
  return type === 'EXPENSE' ? 'Investimento' : 'Resgate'
}

/**
 * Aplicações, resgates, transferências para si e créditos do cartão que ainda contam como receita ou despesa.
 * Só muda alguma coisa depois que a pessoa confere e confirma.
 */
export function OwnMoneyCard({
  refreshKey,
  onChanged,
}: {
  /** Muda quando os lançamentos da tela mudam: hora de procurar de novo. */
  refreshKey?: unknown
  onChanged: () => void
}) {
  const [items, setItems] = useState<Array<OwnMoneySuggestion>>([])
  const [open, setOpen] = useState(false)
  const [unchecked, setUnchecked] = useState<ReadonlySet<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let current = true
    transactionApi.ownMoneySuggestions().then(
      (list) => current && setItems(list),
      // É só um aviso: se falhar, a tela segue sem ele.
      () => undefined,
    )
    return () => {
      current = false
    }
  }, [refreshKey])

  const checked = useMemo(
    () => items.filter((s) => !unchecked.has(s.id)),
    [items, unchecked],
  )

  function toggle(id: string) {
    setUnchecked((now) => {
      const next = new Set(now)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  async function confirm() {
    setBusy(true)
    setError(null)
    try {
      const refused = items.filter((s) => unchecked.has(s.id))
      if (checked.length > 0)
        await transactionApi.markOwnMoney(
          checked.map((s) => s.id),
          true,
        )
      if (refused.length > 0)
        await transactionApi.markOwnMoney(
          refused.map((s) => s.id),
          false,
        )
      setOpen(false)
      setItems([])
      onChanged()
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (items.length === 0) return null
  const [out, back] = [sum(items, 'EXPENSE'), sum(items, 'INCOME')]
  const totals = [
    out > 0 && `${formatCurrency(out)} nas despesas`,
    back > 0 && `${formatCurrency(back)} nas receitas`,
  ].filter(Boolean)

  return (
    <>
      <Card className="py-4">
        <CardContent className="flex flex-wrap items-center gap-3 px-4">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/12 text-primary">
            <PiggyBank className="size-4.5" />
          </span>
          <div className="min-w-0 flex-1 basis-56">
            <p className="text-sm font-medium">
              Tem lançamento contando como gasto ou receita sem ser?
            </p>
            <p className="text-xs text-muted-foreground">
              {items.length === 1
                ? 'Um lançamento parece'
                : `${items.length} lançamentos parecem`}{' '}
              investimento, transferência para você ou crédito do cartão:{' '}
              {totals.join(' e ')}, somando todos os meses.
            </p>
          </div>
          <Button
            size="sm"
            onClick={() => {
              setUnchecked(new Set())
              setError(null)
              setOpen(true)
            }}
          >
            Conferir
          </Button>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>O que não é gasto nem receita</DialogTitle>
            <DialogDescription>
              Os marcados saem das receitas e despesas de todos os meses. O
              saldo das contas não muda. Os desmarcados continuam contando e não
              aparecem aqui de novo.
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-[50vh] divide-y overflow-y-auto rounded-lg border">
            {items.map((s) => (
              <li key={s.id}>
                <label className="flex items-start gap-3 p-3">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 shrink-0 accent-primary"
                    aria-label={s.description}
                    checked={!unchecked.has(s.id)}
                    onChange={() => toggle(s.id)}
                  />
                  <span className="flex min-w-0 flex-1 flex-wrap items-start gap-x-3">
                    <span className="min-w-0 flex-1 basis-40">
                      <span className="block text-sm wrap-anywhere">
                        {s.description}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {formatDate(s.date)} · {s.accountName} ·{' '}
                        {reasonLabel(s)}
                      </span>
                    </span>
                    <Money
                      value={s.amount}
                      type={s.type}
                      className="ml-auto text-sm"
                    />
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <FormError message={error} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Agora não
            </Button>
            <Button onClick={() => void confirm()} disabled={busy}>
              {busy
                ? 'Salvando…'
                : checked.length === 0
                  ? 'Manter todos nos totais'
                  : `Tirar ${checked.length} dos totais`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
