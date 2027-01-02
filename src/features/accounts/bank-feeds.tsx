import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { CreditCard, Landmark, RefreshCw, Unplug } from 'lucide-react'
import { apiErrorMessage, bankFeedApi, isPlanLimitError } from '#/api/api'
import type { Account, BankFeed, BankFeedSyncResult } from '#/api/types'
import { FormError } from '#/components/form'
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
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { NativeSelect } from '#/components/ui/native-select'
import { Switch } from '#/components/ui/switch'
import { formatCurrency, todayISO } from '#/lib/utils'

const NEW_ACCOUNT = ''

/** "Nubank, cartão final 1234". */
function feedLabel(f: BankFeed) {
  const digits = f.number?.replace(/[^0-9]/g, '').slice(-4)
  const kind = f.kind === 'CREDIT' ? 'cartão' : 'conta'
  return `${f.institution}, ${kind}${digits ? ` final ${digits}` : ''}`
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`
}

export function syncSummary(r: BankFeedSyncResult) {
  const parts = [
    r.created === 0
      ? 'Nenhum lançamento novo.'
      : `${plural(r.created, 'lançamento novo', 'lançamentos novos')}.`,
  ]
  if (r.matched > 0)
    parts.push(
      `${plural(r.matched, 'já estava no Nummia e não foi repetido', 'já estavam no Nummia e não foram repetidos')}.`,
    )
  if (r.converted > 0)
    parts.push(
      `${plural(r.converted, 'pagamento de fatura virou transferência', 'pagamentos de fatura viraram transferência')} para o cartão.`,
    )
  return parts.join(' ')
}

interface Choice {
  enabled: boolean
  accountId: string
  startDate: string
}

function initialChoice(f: BankFeed): Choice {
  return {
    enabled: f.suggestion?.enable ?? false,
    accountId: f.suggestion?.accountId ?? NEW_ACCOUNT,
    startDate: f.suggestion?.startDate ?? '',
  }
}

function ActivateDialog({
  open,
  feeds,
  accounts,
  onOpenChange,
  onDone,
}: {
  open: boolean
  /** Só as desligadas. */
  feeds: Array<BankFeed>
  accounts: Array<Account>
  onOpenChange: (open: boolean) => void
  onDone: (result: BankFeedSyncResult) => void
}) {
  const [choices, setChoices] = useState<Partial<Record<string, Choice>>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setChoices(Object.fromEntries(feeds.map((f) => [f.id, initialChoice(f)])))
    setError(null)
  }, [open, feeds])

  const choiceOf = (f: BankFeed) => choices[f.id] ?? initialChoice(f)
  const enabled = feeds.filter((f) => choiceOf(f).enabled)

  function change(f: BankFeed, patch: Partial<Choice>) {
    setChoices((now) => ({
      ...now,
      [f.id]: { ...(now[f.id] ?? initialChoice(f)), ...patch },
    }))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const result = await bankFeedApi.activate(
        enabled.map((f) => ({
          feedId: f.id,
          accountId: choiceOf(f).accountId || undefined,
          startDate: choiceOf(f).startDate || undefined,
        })),
      )
      onOpenChange(false)
      onDone(result)
    } catch (err) {
      if (isPlanLimitError(err)) return onOpenChange(false)
      setError(apiErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ligar extratos automáticos</DialogTitle>
          <DialogDescription>
            Confira em que conta do Nummia cada extrato vai cair. O que já foi
            importado ou digitado não se repete.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
          <ul className="divide-y">
            {feeds.map((f) => {
              const c = choiceOf(f)
              const card = f.kind === 'CREDIT'
              const options = accounts.filter(
                (a) => !a.archived && (a.type === 'CREDIT_CARD') === card,
              )
              return (
                <li key={f.id} className="grid gap-3 py-4 first:pt-0">
                  <div className="flex items-start justify-between gap-3">
                    <Label
                      htmlFor={`feed-${f.id}`}
                      className="block min-w-0 leading-snug"
                    >
                      <span className="block break-words">{feedLabel(f)}</span>
                      {f.balance !== undefined && (
                        <span className="mt-0.5 block text-xs font-normal text-muted-foreground tabular-nums">
                          {card ? 'Limite usado' : 'Saldo no banco'}:{' '}
                          {formatCurrency(f.balance)}
                        </span>
                      )}
                    </Label>
                    <Switch
                      id={`feed-${f.id}`}
                      checked={c.enabled}
                      onCheckedChange={(on) => change(f, { enabled: on })}
                    />
                  </div>
                  {c.enabled && (
                    <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                      <div className="grid min-w-0 gap-1.5">
                        <Label
                          htmlFor={`feed-account-${f.id}`}
                          className="text-xs"
                        >
                          Lançar em
                        </Label>
                        <NativeSelect
                          id={`feed-account-${f.id}`}
                          value={c.accountId}
                          onChange={(e) =>
                            change(f, {
                              accountId: e.target.value,
                              // Em branco, a API continua de onde a conta parou.
                              startDate:
                                e.target.value ===
                                (f.suggestion?.accountId ?? NEW_ACCOUNT)
                                  ? (f.suggestion?.startDate ?? '')
                                  : '',
                            })
                          }
                        >
                          <option value={NEW_ACCOUNT}>
                            {card ? 'Criar cartão' : 'Criar conta'} “
                            {f.suggestion?.newName ?? f.institution}”
                          </option>
                          {options.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </NativeSelect>
                      </div>
                      <div className="grid gap-1.5">
                        <Label
                          htmlFor={`feed-start-${f.id}`}
                          className="text-xs"
                        >
                          Trazer desde
                        </Label>
                        <Input
                          id={`feed-start-${f.id}`}
                          type="date"
                          max={todayISO()}
                          value={c.startDate}
                          onChange={(e) =>
                            change(f, { startDate: e.target.value })
                          }
                        />
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          <FormError message={error} />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={busy || enabled.length === 0}>
              {busy ? 'Trazendo lançamentos…' : 'Ligar e trazer lançamentos'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function TurnOffDialog({
  feed,
  onOpenChange,
  onDone,
}: {
  feed: BankFeed | null
  onOpenChange: (open: boolean) => void
  onDone: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => setError(null), [feed])

  async function turnOff(removeTransactions: boolean) {
    if (!feed) return
    setBusy(true)
    setError(null)
    try {
      await bankFeedApi.turnOff(feed.id, removeTransactions)
      onOpenChange(false)
      onDone()
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={feed !== null} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Desligar extrato automático</DialogTitle>
          <DialogDescription>
            {feed && feedLabel(feed)}. Você pode manter os lançamentos que já
            vieram ou apagá-los. O que você importou ou digitou fica nos dois
            casos.
          </DialogDescription>
        </DialogHeader>
        <FormError message={error} />
        <DialogFooter>
          <Button
            variant="outline"
            className="text-expense"
            disabled={busy}
            onClick={() => void turnOff(true)}
          >
            Desligar e apagar
          </Button>
          <Button disabled={busy} onClick={() => void turnOff(false)}>
            Desligar e manter
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Extrato automático das contas conectadas pelo MeuPluggy. Não aparece para quem não tem conexão. */
export function BankFeedsCard({
  accounts,
  onChanged,
}: {
  accounts: Array<Account>
  onChanged: () => void
}) {
  const [feeds, setFeeds] = useState<Array<BankFeed>>([])
  const [version, setVersion] = useState(0)
  const [activating, setActivating] = useState(false)
  const [turningOff, setTurningOff] = useState<BankFeed | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let current = true
    bankFeedApi.list().then(
      (list) => current && setFeeds(list),
      // Recurso extra: se falhar, a tela de contas segue sem ele.
      () => undefined,
    )
    return () => {
      current = false
    }
  }, [version])

  if (feeds.length === 0) return null

  const on = feeds.filter((f) => f.accountId)
  const off = feeds.filter((f) => !f.accountId)

  function changed(text: string | null) {
    setMessage(text)
    setError(null)
    setVersion((v) => v + 1)
    onChanged()
  }

  async function run(action: () => Promise<string>) {
    setBusy(true)
    setMessage(null)
    setError(null)
    try {
      changed(await action())
    } catch (err) {
      setError(apiErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <RefreshCw className="size-4 shrink-0" /> Extratos automáticos
        </CardTitle>
        <CardDescription>
          {on.length === 0
            ? 'Seus bancos já estão conectados. Ligue para os lançamentos chegarem sem importar arquivo.'
            : 'Os lançamentos chegam sozinhos. O MeuPluggy consulta os bancos cerca de uma vez por dia.'}
        </CardDescription>
        {on.length > 0 && (
          <CardAction>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() =>
                void run(async () => syncSummary(await bankFeedApi.sync()))
              }
            >
              <RefreshCw className={busy ? 'animate-spin' : undefined} />
              {busy ? 'Atualizando…' : 'Atualizar'}
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {on.map(
          (f) =>
            f.duplicate && (
              <div
                key={f.id}
                className="grid gap-3 rounded-lg bg-destructive/10 p-4 text-sm"
              >
                <p className="break-words">
                  <strong className="font-medium">
                    {feedLabel(f)} está contando em dobro.
                  </strong>{' '}
                  Os mesmos lançamentos estão em {f.accountName} e em{' '}
                  {f.duplicate.accountName}. Juntar deixa tudo em{' '}
                  {f.duplicate.accountName} e apaga só a cópia que o extrato
                  automático criou.
                </p>
                <Button
                  className="justify-self-start"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await bankFeedApi.merge(f.id)
                      return `Pronto: o extrato agora está só em ${f.duplicate?.accountName}.`
                    })
                  }
                >
                  {busy ? 'Juntando…' : 'Juntar e tirar o que está em dobro'}
                </Button>
              </div>
            ),
        )}
        {on.length > 0 && (
          <ul className="divide-y">
            {on.map((f) => {
              const Icon = f.kind === 'CREDIT' ? CreditCard : Landmark
              return (
                <li key={f.id} className="flex items-center gap-3 py-2.5">
                  <Icon className="size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium break-words">
                      {feedLabel(f)}
                    </p>
                    <p className="text-xs break-words text-muted-foreground">
                      Cai em {f.accountName}
                      {f.balance !== undefined &&
                        f.kind === 'BANK' &&
                        `. Saldo no banco: ${formatCurrency(f.balance)}`}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Desligar ${feedLabel(f)}`}
                    disabled={busy}
                    onClick={() => setTurningOff(f)}
                  >
                    <Unplug />
                  </Button>
                </li>
              )
            })}
          </ul>
        )}
        {off.length > 0 && (
          <Button
            variant={on.length === 0 ? 'default' : 'outline'}
            disabled={busy}
            onClick={() => setActivating(true)}
          >
            {on.length === 0
              ? 'Escolher contas'
              : `Ligar outra conta (${off.length})`}
          </Button>
        )}
        {message && (
          <p role="status" className="text-sm">
            {message}
          </p>
        )}
        <FormError message={error} />
      </CardContent>
      <ActivateDialog
        open={activating}
        feeds={off}
        accounts={accounts}
        onOpenChange={setActivating}
        onDone={(r) => changed(syncSummary(r))}
      />
      <TurnOffDialog
        feed={turningOff}
        onOpenChange={(open) => !open && setTurningOff(null)}
        onDone={() => changed('Extrato automático desligado.')}
      />
    </Card>
  )
}
